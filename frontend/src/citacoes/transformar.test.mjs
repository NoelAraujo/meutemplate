import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alternarEstiloCitacao, alternarEstiloNoTexto, lerCitacoes,
  acharCitacoesAdjacentes, mesclarCitacoesAdjacentes,
} from './transformar.mts';

test('alterna cite <-> citeonline', () => {
  assert.equal(alternarEstiloCitacao('\\cite{a}'), '\\citeonline{a}');
  assert.equal(alternarEstiloCitacao('\\citeonline{a}'), '\\cite{a}');
});
test('preserva opcionais e várias chaves', () => {
  assert.equal(alternarEstiloCitacao('\\cite[p.~3]{a, b}'), '\\citeonline[p.~3]{a, b}');
  assert.equal(alternarEstiloCitacao('\\cite[cf.][p.~3]{a,b}'), '\\citeonline[cf.][p.~3]{a,b}');
});
test('entrada que não é uma citação inteira fica igual', () => {
  assert.equal(alternarEstiloCitacao('texto \\cite{a}'), 'texto \\cite{a}');
  assert.equal(alternarEstiloCitacao('\\ref{a}'), '\\ref{a}');
});
test('alternarEstiloNoTexto mexe só na citação da posição', () => {
  const t = 'Ver \\cite{a} e \\cite{b}.';
  assert.equal(alternarEstiloNoTexto(t, t.indexOf('\\cite{b}')), 'Ver \\cite{a} e \\citeonline{b}.');
  assert.equal(alternarEstiloNoTexto(t, 0), t);
});
test('lerCitacoes dá posições', () => {
  const [c] = lerCitacoes('x \\cite[p.~3]{a,b}');
  assert.deepEqual([c.comando, c.opcionais, c.chaves, c.inicio, c.fim], ['cite', '[p.~3]', ['a', 'b'], 2, 18]);
});
test('mescla com espaço, ~ e quebra', () => {
  for (const sep of [' ', '~', '  ', '\n', ' \n ', ' ~ ', '']) {
    assert.equal(mesclarCitacoesAdjacentes(`\\cite{a}${sep}\\cite{b}`), '\\cite{a,b}', JSON.stringify(sep));
  }
});
test('sugestão traz posição e resultado', () => {
  const t = 'Veja \\cite{a} \\cite{b}, fim';
  const [s] = acharCitacoesAdjacentes(t);
  assert.deepEqual([s.inicio, s.fim, s.original, s.resultado], [5, 22, '\\cite{a} \\cite{b}', '\\cite{a,b}']);
  assert.equal(mesclarCitacoesAdjacentes(t), 'Veja \\cite{a,b}, fim');
});
test('mescla três e não duplica chaves', () => {
  assert.equal(mesclarCitacoesAdjacentes('\\cite{a,b} \\cite{b,c} \\cite{a}'), '\\cite{a,b,c}');
});
test('não mescla cite com citeonline', () => {
  assert.deepEqual(acharCitacoesAdjacentes('\\cite{a} \\citeonline{b}'), []);
});
test('não mescla opcionais divergentes; mescla idênticos', () => {
  assert.deepEqual(acharCitacoesAdjacentes('\\cite[p.~3]{a} \\cite{b}'), []);
  assert.deepEqual(acharCitacoesAdjacentes('\\cite[p.~3]{a} \\cite[p.~4]{b}'), []);
  assert.equal(mesclarCitacoesAdjacentes('\\cite[p.~3]{a} \\cite[p.~3]{b}'), '\\cite[p.~3]{a,b}');
});
test('texto no meio, vírgula ou parágrafo novo impedem a mescla', () => {
  assert.deepEqual(acharCitacoesAdjacentes('\\cite{a} e \\cite{b}'), []);
  assert.deepEqual(acharCitacoesAdjacentes('\\cite{a}, \\cite{b}'), []);
  assert.deepEqual(acharCitacoesAdjacentes('\\cite{a}\n\n\\cite{b}'), []);
});
test('várias sugestões independentes, aplicadas sem deslocar posições', () => {
  const t = '\\cite{a} \\cite{b} meio \\citeonline{c}~\\citeonline{d}';
  assert.equal(acharCitacoesAdjacentes(t).length, 2);
  assert.equal(mesclarCitacoesAdjacentes(t), '\\cite{a,b} meio \\citeonline{c,d}');
});
test('sem citações: nada muda', () => {
  assert.equal(mesclarCitacoesAdjacentes('só texto'), 'só texto');
  assert.deepEqual(acharCitacoesAdjacentes(''), []);
});
