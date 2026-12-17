import test from 'node:test';
import assert from 'node:assert/strict';
import { impressaoDoTexto, retratoServe } from './retrato.mts';

const texto = JSON.stringify({ blocks: [{ id: 'a', tipo: 'paragrafo', dados: { texto: 'oi' } }] });
const retrato = { versao: 1, documento: impressaoDoTexto(texto), largura: 1600, raiz: {}, css: [], estilo: {}, html: '<section></section>' };

test('retrato serve só para o mesmo documento, na mesma largura', () => {
  assert.equal(retratoServe(retrato, texto, 1600), true);
  assert.equal(retratoServe(retrato, texto, 1599), false);
  assert.equal(retratoServe(retrato, null, 1600), false);
  assert.equal(retratoServe(null, texto, 1600), false);
  assert.equal(retratoServe({ ...retrato, versao: 0 }, texto, 1600), false);
});

test('uma letra trocada, com o mesmo tamanho, já invalida o retrato', () => {
  const outro = texto.replace('oi', 'ui');
  assert.equal(outro.length, texto.length);
  assert.equal(retratoServe(retrato, outro, 1600), false);
});
