import test from 'node:test';
import assert from 'node:assert/strict';
import { reconhecerFonte, buscarBibtex, resolverFonte, bibtexDoAtomArxiv } from './resolver-fonte.mts';

const resp = (status, corpo = '') => async () => ({ ok: status < 400, status, text: async () => corpo });
const BIB = '@article{Silva_2020,\n title={X},\n DOI={10.1145/3292500.3330701}\n}';
const ATOM = `<feed><entry><published>2017-06-12T00:00:00Z</published><title>Attention Is
 All You Need</title><author><name>Ashish Vaswani</name></author><author><name>Noam Shazeer</name></author>
<arxiv:primary_category term="cs.CL"/></entry></feed>`;

test('reconhece DOI, URL de DOI e arXiv', () => {
  assert.deepEqual(reconhecerFonte('10.1145/3292500.3330701'), { tipo: 'doi', id: '10.1145/3292500.3330701' });
  assert.deepEqual(reconhecerFonte('https://doi.org/10.1145/3292500.3330701'), { tipo: 'doi', id: '10.1145/3292500.3330701' });
  assert.deepEqual(reconhecerFonte('doi:10.1590/S0100-67622010000100001'), { tipo: 'doi', id: '10.1590/S0100-67622010000100001' });
  assert.deepEqual(reconhecerFonte('https://arxiv.org/abs/1706.03762v5'), { tipo: 'arxiv', id: '1706.03762' });
  assert.deepEqual(reconhecerFonte('https://arxiv.org/pdf/1706.03762.pdf'), { tipo: 'arxiv', id: '1706.03762' });
  assert.deepEqual(reconhecerFonte('arXiv:hep-th/9901001'), { tipo: 'arxiv', id: 'hep-th/9901001' });
});
test('DOI com pontuação final', () => {
  assert.equal(reconhecerFonte('10.1145/3292500.3330701.').id, '10.1145/3292500.3330701');
  assert.equal(reconhecerFonte('(10.1145/3292500.3330701),').id, '10.1145/3292500.3330701');
  assert.equal(reconhecerFonte('10.1016/S0021-9681(87)90171-8').id, '10.1016/S0021-9681(87)90171-8');
});
test('não reconhece texto comum', () => {
  for (const t of ['', 'olá mundo', 'https://example.com/a', '@article{a,}', 'a 10.1145/x y']) assert.equal(reconhecerFonte(t), null);
});
test('DOI: sucesso envia Accept bibtex', async () => {
  let visto;
  const r = await resolverFonte('https://doi.org/10.1145/3292500.3330701.', async (u, i) => { visto = [u, i]; return { ok: true, status: 200, text: async () => BIB }; });
  assert.equal(r, BIB);
  assert.equal(visto[0], 'https://doi.org/10.1145/3292500.3330701');
  assert.match(visto[1].headers.Accept, /x-bibtex/);
});
test('404 e rede caindo → null, sem lançar', async () => {
  assert.equal(await resolverFonte('10.1145/nao-existe', resp(404, 'Not found')), null);
  assert.equal(await resolverFonte('10.1145/x1', async () => { throw new TypeError('network'); }), null);
  assert.equal(await resolverFonte('10.1145/x1', resp(200, '<html>login</html>')), null);
});
test('arXiv: Atom vira @misc', async () => {
  const r = await buscarBibtex({ tipo: 'arxiv', id: '1706.03762' }, resp(200, ATOM));
  assert.match(r, /^@misc\{Vaswani2017,/);
  assert.match(r, /title = \{Attention Is All You Need\}/);
  assert.match(r, /author = \{Ashish Vaswani and Noam Shazeer\}/);
  assert.match(r, /eprint = \{1706\.03762\}/);
  assert.match(r, /primaryClass = \{cs\.CL\}/);
  assert.equal(await buscarBibtex({ tipo: 'arxiv', id: '1' }, resp(500)), null);
  assert.equal(bibtexDoAtomArxiv('<feed></feed>', '1'), null);
});
