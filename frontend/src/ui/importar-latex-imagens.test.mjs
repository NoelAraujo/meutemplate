import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { guardarImagensImportadas } from './importar-latex-imagens.mts';

test('PDF ilegível usa o PNG vizinho apenas para a primeira página e mantém os originais', async (t) => {
  const aviso = t.mock.method(console, 'warn', () => {});
  const dados = await readFile(new URL('../latex/fixtures/artigo/figuras/grafico.pdf', import.meta.url));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  const entradas = new Map([['fig/grafico.pdf', dados], ['fig/grafico.png', png]]);
  const imagem = { mime: 'application/pdf', dados };
  const resultado = await guardarImagensImportadas({
    'fig/grafico.pdf': imagem,
    'fig/grafico.pdf#page=2': { ...imagem, paginaPdf: 2 },
    'outro/grafico.pdf': imagem,
  }, { modoLocal: true, entradas });

  assert.deepEqual(resultado.falhas, ['fig/grafico.pdf#page=2', 'outro/grafico.pdf']);
  assert.equal(resultado.urls.size, 1);
  const nome = resultado.urls.get('fig/grafico.pdf').slice('imagens/'.length);
  assert.deepEqual(Buffer.from(await resultado.blobsPorNome.get(nome).arrayBuffer()), png);
  assert.equal(entradas.get('fig/grafico.pdf'), dados);
  assert.ok(aviso.mock.calls.some(({ arguments: args }) => args[1] === 'fig/grafico.pdf'));
});
