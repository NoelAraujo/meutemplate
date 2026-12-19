// Uma instalação por checkout. O browser usa apenas arquivos da própria origem.
import { createHash } from 'node:crypto';
import { readFile, mkdir, mkdtemp, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const base = fileURLToPath(new URL('.', import.meta.url));
const destino = join(base, 'public/busytex');
// A fonte completa do texlive-extra só é usada para derivar o mini. Guardamos fora
// de public/ para o Vite não copiar centenas de MB que ninguém carrega em runtime.
const cache = join(base, '.busytex-cache');
const hashes = JSON.parse(await readFile(join(base, 'busytex-assets.json'), 'utf8'));
const somenteBuild = new Set(['texlive-extra.js', 'texlive-extra.data']);
async function valido(dir, nome) {
  try {
    const bytes = await readFile(join(dir, nome));
    return createHash('sha256').update(bytes).digest('hex') === hashes[nome];
  } catch { return false; }
}
await mkdir(destino, {recursive:true});
await mkdir(cache, {recursive:true});
for (const nome of Object.keys(hashes)) {
  if (await valido(destino, nome)) continue;
  if (await valido(cache, nome)) {
    await copyFile(join(cache, nome), join(destino, nome));
    continue;
  }
  const temp = await mkdtemp(join(tmpdir(), 'meutemplate-busytex-'));
  try {
    execFileSync('npm', ['exec', '--yes', '--package=texlyre-busytex@1.4.1', '--', 'texlyre-busytex', 'download-assets', temp], {stdio:'inherit'});
    const origem = join(temp, 'busytex');
    for (const arquivo of Object.keys(hashes)) {
      if (!await valido(origem, arquivo)) throw Error('BusyTeX inválido: ' + arquivo);
      await copyFile(join(origem, arquivo), join(destino, arquivo));
      if (somenteBuild.has(arquivo)) await copyFile(join(origem, arquivo), join(cache, arquivo));
    }
  } finally {
    await rm(temp, {recursive:true,force:true});
  }
  break;
}

// A distribuição reduzida é derivada apenas dos arquivos já verificados acima.
const { writeFile, readdir, stat } = await import('node:fs/promises');
const { brotliCompressSync, constants } = await import('node:zlib');
const digest = createHash('sha256').update(JSON.stringify(hashes));
for (const nome of ['build-busytex-mini.py','busytex-mini-seed.txt']) {
  digest.update(await readFile(join(base,'scripts',nome)));
}
const mini = join(destino, 'mini');
const chave = digest.copy().digest('hex');
const pronto = join(mini, '.build');
if (await readFile(pronto,'utf8').catch(()=>null) !== chave ||
    (await readdir(join(mini,'file')).catch(()=>[])).length !== 23883) {
  execFileSync('python3',[join(base,'scripts/build-busytex-mini.py')],{stdio:'inherit'});
  await writeFile(pronto,chave);
}
// Terminada a derivação, a fonte grande volta para o cache e não entra no dist.
for (const nome of somenteBuild) {
  if (await valido(destino, nome)) await copyFile(join(destino, nome), join(cache, nome));
  await rm(join(destino, nome), {force:true});
}
for (const nome of ['mini/busytex.js','mini/busytex.wasm','mini/texlive-mini.js','mini/texlive-mini.data','biber.wasm','biber.js','biber.data']) {
  const path = join(destino,nome);
  if ((await stat(path+'.br').catch(()=>null))?.mtimeMs >= (await stat(path)).mtimeMs) continue;
  await writeFile(path+'.br',brotliCompressSync(await readFile(path),{params:{[constants.BROTLI_PARAM_QUALITY]:5}}));
}
for (const nome of ['compilar.js','suplementos.js','captura.tex','capture.lua','medidas.tex','ornamentos.lua']) {
  digest.update(await readFile(join(destino,nome)));
}
const suplementos = join(base,'public/tex-suplementos');
for (const nome of (await readdir(suplementos,{recursive:true})).sort()) {
  if ((await stat(join(suplementos,nome))).isFile()) digest.update(nome).update(await readFile(join(suplementos,nome)));
}
const sw = await readFile(join(base,'scripts/tex-cache.js'),'utf8');
const cacheSw = join(base,'public/tex-cache.js');
const gerado = sw.replace('VERSAO_BUILD',digest.update(sw).digest('hex'));
if (await readFile(cacheSw,'utf8').catch(()=>null) !== gerado) await writeFile(cacheSw,gerado);