// filepath: web/src/cola/estrutura.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarDoc, idsNaOrdem, inicializarMeta, inserirBloco, lerBlocks } from './doc.ts';
import { publicarEstrutura } from './estrutura.ts';

const paragrafo = (id: string, texto = id) => ({ id, tipo: 'paragrafo', dados: { texto } });

test('publicarEstrutura reflete inserção, movimento e remoção da lista local', () => {
  const doc = criarDoc();
  inicializarMeta(doc, { projetoId: 'bridge-test' });
  inserirBloco(doc, paragrafo('a'));
  inserirBloco(doc, paragrafo('b'));

  publicarEstrutura(doc, [paragrafo('b'), paragrafo('novo', 'bloco novo'), paragrafo('a')]);

  assert.deepEqual(idsNaOrdem(doc), ['b', 'novo', 'a']);
  assert.deepEqual(lerBlocks(doc).map((bloco) => bloco.dados.texto), ['b', 'bloco novo', 'a']);
});

test('publicarEstrutura repetida não duplica blocos nem altera a ordem', () => {
  const doc = criarDoc();
  const blocos = [paragrafo('a'), paragrafo('b')];
  publicarEstrutura(doc, blocos);
  publicarEstrutura(doc, blocos);
  assert.deepEqual(idsNaOrdem(doc), ['a', 'b']);
  assert.equal(idsNaOrdem(doc).length, new Set(idsNaOrdem(doc)).size);
});
