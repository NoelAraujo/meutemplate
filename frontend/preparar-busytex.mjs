// Uma instalação por checkout. O browser usa apenas arquivos da própria origem.
import { createHash } from 'node:crypto';
import { readFile, mkdir, mkdtemp, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const base = fileURLToPath(new URL('.', import.meta.url));
const destino = join(base, 'public/busytex');
const hashes = JSON.parse(await readFile(join(base, 'busytex-assets.json'), 'utf8'));
async function valido(dir, nome) {
  try {
    const bytes = await readFile(join(dir, nome));
    return createHash('sha256').update(bytes).digest('hex') === hashes[nome];
  } catch { return false; }
}
await mkdir(destino, {recursive:true});
for (const nome of Object.keys(hashes)) {
  if (await valido(destino, nome)) continue;
  const temp = await mkdtemp(join(tmpdir(), 'meutemplate-busytex-'));
  try {
    execFileSync('npm', ['exec', '--yes', '--package=texlyre-busytex@1.4.1', '--', 'texlyre-busytex', 'download-assets', temp], {stdio:'inherit'});
    const origem = join(temp, 'busytex');
    for (const arquivo of Object.keys(hashes)) {
      if (!await valido(origem, arquivo)) throw Error('BusyTeX inválido: ' + arquivo);
      await copyFile(join(origem, arquivo), join(destino, arquivo));
    }
  } finally {
    await rm(temp, {recursive:true,force:true});
  }
  break;
}
