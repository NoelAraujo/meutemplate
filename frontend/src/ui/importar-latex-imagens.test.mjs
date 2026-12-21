import { ConversorPdf } from "../rasterizar-pdf.mts";
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { guardarImagensImportadas, planejarParalelismoImagens } from './importar-latex-imagens.mts';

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

test('PDFs locais sem TikZ usam até quatro conversores sem mudar a ordem das imagens', async (t) => {
  t.mock.getter(navigator, 'hardwareConcurrency', () => 12);
  let ativos = 0;
  let pico = 0;
  const encerrados = t.mock.method(ConversorPdf.prototype, 'encerrar', () => {});
  t.mock.method(ConversorPdf.prototype, 'converter', async (blob) => {
    pico = Math.max(pico, ++ativos);
    await new Promise(resolve => setTimeout(resolve, blob.size === 1 ? 15 : 3));
    ativos--;
    return new Blob([blob], { type: 'image/png' });
  });
  const assets = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [
    'figura-' + i, { mime: i === 3 ? 'image/png' : 'application/pdf', dados: new Uint8Array(i + 1) },
  ]));
  const progresso = [];
  const resultado = await guardarImagensImportadas(assets, {
    modoLocal: true,
    aoProgresso: (n) => progresso.push(n),
  });
  assert.equal(pico, 4);
  assert.equal(encerrados.mock.callCount(), 4);
  assert.deepEqual(progresso, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual([...resultado.urls.keys()], Object.keys(assets));
  assert.equal(resultado.blobsPorNome.size, 9);
});

test('planejarParalelismoImagens adapta PDF e TikZ ao hardware e ativa pipelining', () => {
  // Máquina forte (>8 GiB, >=8 núcleos) com projeto misto: 2 PDF + 4 TikZ + 1 fila pipeline
  assert.deepEqual(
    planejarParalelismoImagens({ qtdPdfs: 20, qtdTikz: 12, modoLocal: true, nucleos: 24, memoria: 16 }),
    { pdfWorkers: 2, tikzWorkers: 4, filasTikz: 5 },
  );
  // 8 GiB (ou deviceMemory ausente): 2 PDF + 3 TikZ + 1 fila pipeline
  assert.deepEqual(
    planejarParalelismoImagens({ qtdPdfs: 20, qtdTikz: 12, modoLocal: true, nucleos: 12, memoria: undefined }),
    { pdfWorkers: 2, tikzWorkers: 3, filasTikz: 4 },
  );
  // 4 GiB: 2 PDF + 2 TikZ + 1 fila pipeline
  assert.deepEqual(
    planejarParalelismoImagens({ qtdPdfs: 20, qtdTikz: 12, modoLocal: true, nucleos: 8, memoria: 4 }),
    { pdfWorkers: 2, tikzWorkers: 2, filasTikz: 3 },
  );
  // Máquina restrita (2 GiB ou 2 núcleos): 1 PDF + 1 TikZ sem pipeline
  assert.deepEqual(
    planejarParalelismoImagens({ qtdPdfs: 20, qtdTikz: 12, modoLocal: true, nucleos: 2, memoria: 8 }),
    { pdfWorkers: 1, tikzWorkers: 1, filasTikz: 1 },
  );
  // Projeto só com PDFs: escala até 4 workers (2 em <=4 GiB)
  assert.deepEqual(
    planejarParalelismoImagens({ qtdPdfs: 20, qtdTikz: 0, modoLocal: true, nucleos: 12, memoria: 16 }),
    { pdfWorkers: 4, tikzWorkers: 0, filasTikz: 0 },
  );
  assert.deepEqual(
    planejarParalelismoImagens({ qtdPdfs: 20, qtdTikz: 0, modoLocal: true, nucleos: 12, memoria: 4 }),
    { pdfWorkers: 2, tikzWorkers: 0, filasTikz: 0 },
  );
  // Apenas 1 TikZ não aloca pool extra nem pipeline
  assert.deepEqual(
    planejarParalelismoImagens({ qtdPdfs: 5, qtdTikz: 1, modoLocal: true, nucleos: 16, memoria: 16 }),
    { pdfWorkers: 2, tikzWorkers: 1, filasTikz: 1 },
  );
  // Modo servidor mantém envio sequencial
  assert.deepEqual(
    planejarParalelismoImagens({ qtdPdfs: 20, qtdTikz: 12, modoLocal: false, nucleos: 24, memoria: 16 }),
    { pdfWorkers: 1, tikzWorkers: 1, filasTikz: 1 },
  );
});
