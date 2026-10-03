// Investigation of structural list semantics across two disconnected Y.Docs.
// Run with: node testes/cola/ordem-investigacao.mjs
import assert from 'node:assert/strict';
import { Y } from '../../vendor/cola/cola.mjs';
import { criarDoc, inicializarMeta, inserirBloco, moverBloco, idsNaOrdem, sincronizar } from '../../src/cola/doc.js';

const peers = () => {
  const a = criarDoc(), b = criarDoc();
  inicializarMeta(a, { projetoId: 'estrutural' });
  sincronizar(a, b);
  for (const id of ['x', 'y', 'z']) inserirBloco(a, { id, tipo: 'paragrafo', dados: { texto: id } });
  sincronizar(a, b);
  return { a, b };
};
const updatesFrom = (doc) => {
  const updates = [];
  doc.on('update', (update) => updates.push(update));
  return updates;
};
const exchange = (a, b, ua, ub) => {
  for (const update of ub) Y.applyUpdate(a, update);
  for (const update of ua) Y.applyUpdate(b, update);
};

{
  const { a, b } = peers();
  const ua = updatesFrom(a), ub = updatesFrom(b);
  inserirBloco(a, { id: 'new-a', tipo: 'paragrafo', dados: { texto: 'A' } }, 1);
  inserirBloco(b, { id: 'new-b', tipo: 'paragrafo', dados: { texto: 'B' } }, 1);
  exchange(a, b, ua, ub);
  assert.deepEqual(idsNaOrdem(a), idsNaOrdem(b), 'concurrent inserts converge');
  assert.equal(new Set(idsNaOrdem(a)).size, 5, 'distinct concurrent inserts do not duplicate IDs');
  console.log('PASS: concurrent inserts at one index converge without duplicate IDs', idsNaOrdem(a));
}

{
  const { a, b } = peers();
  const ua = updatesFrom(a), ub = updatesFrom(b);
  moverBloco(a, 'x', 2);
  moverBloco(b, 'z', 0);
  exchange(a, b, ua, ub);
  assert.deepEqual(idsNaOrdem(a), idsNaOrdem(b), 'different concurrent moves converge');
  assert.equal(new Set(idsNaOrdem(a)).size, idsNaOrdem(a).length, 'distinct moved IDs remain unique');
  console.log('PASS: concurrent moves of different IDs converge without duplicates', idsNaOrdem(a));
}

{
  const { a, b } = peers();
  const ua = updatesFrom(a), ub = updatesFrom(b);
  moverBloco(a, 'y', 0);
  moverBloco(b, 'y', 2);
  exchange(a, b, ua, ub);
  assert.deepEqual(idsNaOrdem(a), idsNaOrdem(b), 'same-ID moves still converge');
  try {
    assert.equal(new Set(idsNaOrdem(a)).size, idsNaOrdem(a).length,
      'same moved ID must appear only once');
    console.log('PASS: concurrent moves of the same ID remain unique', idsNaOrdem(a));
  } catch (error) {
    console.error('FAIL: concurrent moves of the same ID converge with a duplicate', idsNaOrdem(a));
    console.error(`      ${error.message}`);
    process.exitCode = 1;
  }
}

{
  const { a, b } = peers();
  const ua = updatesFrom(a), ub = updatesFrom(b);
  inserirBloco(a, { id: 'offline-a', tipo: 'paragrafo', dados: { texto: 'A' } }, 1);
  moverBloco(b, 'z', 0);
  // First reconnect exchange, then replay both updates as if the transport
  // delivered a duplicate packet after reconnect.
  exchange(a, b, ua, ub);
  for (const update of ua) Y.applyUpdate(b, update);
  for (const update of ub) Y.applyUpdate(a, update);
  assert.deepEqual(idsNaOrdem(a), idsNaOrdem(b), 'replayed updates converge');
  assert.equal(new Set(idsNaOrdem(a)).size, idsNaOrdem(a).length, 'reconnect does not duplicate IDs');
  console.log('PASS: reconnect and duplicate update replay preserve unique IDs', idsNaOrdem(a));
}
