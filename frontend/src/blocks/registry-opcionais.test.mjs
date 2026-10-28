// filepath: web/src/blocks/registry-opcionais.test.mjs
// O registry guarda um STUB para os tipos que carregam chunk próprio. Até o
// pacote chegar, `fatias` falha com mensagem nomeada (nada de `TypeError`
// opaco) e `toTeX` sai como comentário — uma exportação sem o pacote não pode
// gerar LaTeX inválido. Depois de registrar, o renderer de verdade assume.
//
// Roda num processo só: o primeiro teste exige o registry AINDA sem o renderer.

import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();
const { blocks, PACOTE_CUDA_PENDENTE } = await import('./registry.ts');
const { registrarRenderizadoresOpcionais } = await import('../test-registry.mts');

test('sem o pacote, o stub avisa por nome e o .tex sai comentado', () => {
  const def = blocks['diagrama-cuda'];
  assert.throws(() => def.fatias({ id: 'x', dados: {} }, {}), new RegExp(PACOTE_CUDA_PENDENTE, 'u'));
  assert.match(String(def.toTeX?.({ id: 'x', dados: {} }, {})), /não foi carregado/u);
  assert.equal(def.label, 'Diagrama CUDA');
  assert.equal(typeof def.defaults, 'object');
});

test('depois de registrar, o renderer de verdade desenha e exporta', () => {
  registrarRenderizadoresOpcionais();
  const def = blocks['diagrama-cuda'];
  const dados = { ...def.defaults, gridX: '2', blocoX: '2' };
  const fatias = def.fatias({ id: 'x', dados }, { numeros: new Map([['x', 'Diagrama 1']]) });
  assert.match(fatias[0].html, /<svg class="cuda-svg"/u);
  assert.match(String(def.toTeX({ id: 'x', dados }, { perfil: 'artbook' })), /\\begin\{tikzpicture\}/u);
});
