import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { extrair } from './extrair.mts';
import { normalizar } from './normalizar.mts';

const pasta = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const fixtureNames = (await readdir(pasta)).filter((nome) => nome.endsWith('.txt')).sort();

for (const nome of fixtureNames) {
  test(`fixture ${nome} corresponde ao resultado esperado`, async () => {
    const [texto, esperado] = await Promise.all([
      readFile(join(pasta, nome), 'utf8'),
      readFile(join(pasta, nome.replace(/\.txt$/u, '.esperado.json')), 'utf8').then(JSON.parse),
    ]);
    const extraido = extrair(texto);
    let sequencia = 0;
    const normalizado = normalizar(extraido, {
      perfil: 'artbook',
      novoId: () => `b${String(++sequencia).padStart(8, '0')}`,
      imagensDoProjeto: ['imagens/projeto.png'],
      chavesDeReferencia: [],
    });
    assert.deepEqual({
      extracao: extraido.problemas.map(({ codigo }) => codigo),
      tipos: normalizado.blocos.map(({ tipo }) => tipo),
      reparos: normalizado.reparos.map(({ codigo }) => codigo),
      erros: normalizado.erros.map(({ codigo }) => codigo),
      avisos: normalizado.avisos.map(({ codigo }) => codigo),
    }, esperado);
  });
}
