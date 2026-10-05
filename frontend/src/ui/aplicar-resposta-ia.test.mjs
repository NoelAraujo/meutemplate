import test from 'node:test';
import assert from 'node:assert/strict';
import * as state from '../state.ts';
import { aplicarRespostaIA } from './aplicar-resposta-ia.mts';

test('uma resposta da IA é instalada com um checkpoint e um undo reverte tudo', () => {
  const antes = [
    { id: 'fora-1', tipo: 'paragrafo', dados: { texto: 'antes' } },
    { id: 'trecho', tipo: 'paragrafo', dados: { texto: 'original' } },
    { id: 'fora-2', tipo: 'paragrafo', dados: { texto: 'depois' } },
  ];
  state.carregarDocumento({ blocks: structuredClone(antes) });
  aplicarRespostaIA(['trecho'], [
    { id: 'novo-1', tipo: 'paragrafo', dados: { texto: 'novo 1' } },
    { id: 'novo-2', tipo: 'paragrafo', dados: { texto: 'novo 2' } },
  ]);
  assert.deepEqual(state.doc.blocks.map(({ id }) => id), ['fora-1', 'novo-1', 'novo-2', 'fora-2']);
  assert.equal(state.undo(), true);
  assert.deepEqual(state.doc.blocks, antes);
  assert.equal(state.undo(), false);
});
