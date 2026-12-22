import test from 'node:test';
import assert from 'node:assert/strict';
import { montarFiguraDeImagem, sugerirEtiquetaFigura, slugDeEtiqueta, blobDeDataUrl } from './imagem.mts';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

test('slug sem acentos e limitado', () => {
  assert.equal(slugDeEtiqueta('Distribuição de Frequência: Região Sul!'), 'distribuicao-de-frequencia-regiao-sul');
  assert.ok(slugDeEtiqueta('palavra '.repeat(20)).length <= 40);
});

test('etiqueta: legenda > nome > fig-N; duplicada ganha sufixo', () => {
  assert.equal(sugerirEtiquetaFigura({ legenda: 'Curva ROC' }), 'fig:curva-roc');
  assert.equal(sugerirEtiquetaFigura({ legenda: 'Curva ROC' }, ['fig:curva-roc']), 'fig:curva-roc-2');
  assert.equal(sugerirEtiquetaFigura({ legenda: 'Curva ROC' }, ['FIG:Curva-ROC', 'fig:curva-roc-2']), 'fig:curva-roc-3');
  assert.equal(sugerirEtiquetaFigura({ nome: 'fluxograma final.png' }), 'fig:fluxograma-final');
  assert.equal(sugerirEtiquetaFigura({ nome: 'image.png' }), 'fig:fig-1');
  assert.equal(sugerirEtiquetaFigura({ nome: 'image.png', legenda: 'O que o desenho mostra.' }, ['fig:a', 'fig:fig-2', 'tab:x']), 'fig:fig-3');
});

test('monta dados da figura com compressão e armazenamento injetados', async () => {
  const chamadas = [];
  const r = await montarFiguraDeImagem({ dataUrl: PNG, nome: 'image.png', largura: 10, altura: 5 }, {
    legenda: 'Arquitetura', etiquetasExistentes: ['fig:arquitetura'], ano: 2026,
    comprimir: async (b) => { chamadas.push('c'); return { arquivo: new Blob([b, 'x'], { type: 'image/webp' }) }; },
    guardar: async (b) => { chamadas.push(b.type); return 'imagens/abc.webp'; },
  });
  assert.deepEqual(chamadas, ['c', 'image/webp']);
  assert.equal(r.etiqueta, 'fig:arquitetura-2');
  assert.deepEqual(r.dados, { imagem: 'imagens/abc.webp', figuraLargura: '', legenda: 'Arquitetura', credito: '',
    anoFonte: '2026', etiqueta: 'fig:arquitetura-2' });
});

test('sem guardar usa o dataURL; rejeita não-imagem', async () => {
  const r = await montarFiguraDeImagem({ dataUrl: PNG });
  assert.equal(r.dados.imagem, PNG);
  assert.equal(r.dados.legenda, 'O que o desenho mostra.');
  assert.equal(r.etiqueta, 'fig:fig-1');
  assert.equal(blobDeDataUrl(PNG).type, 'image/png');
  await assert.rejects(montarFiguraDeImagem({ blob: new Blob(['x'], { type: 'text/plain' }) }), TypeError);
  await assert.rejects(montarFiguraDeImagem({}), TypeError);
});
