// Os sinais convencionais do IBGE 1993 §4.8 — o que a tabela acadêmica pode
// escrever numa célula sem dado, e o que a nota geral (§4.8.2) precisa explicar.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SINAIS_IBGE, sinalDaCelula, sinaisUsados, celulasVazias, sinaisNaoExplicados,
} from './tabela-ibge.mts';

test('o catálogo tem os SEIS casos do §4.8.1, com a seção de cada um', () => {
  assert.equal(SINAIS_IBGE.length, 6);
  assert.deepEqual(SINAIS_IBGE.map((s) => s.secao),
    ['4.8.1 a)', '4.8.1 b)', '4.8.1 c)', '4.8.1 d)', '4.8.1 e)', '4.8.1 f)']);
  assert.deepEqual(SINAIS_IBGE.map((s) => s.sinal), ['–', '...', '..', 'X', '0', '-0']);
  // Não há `/` na lista: era o que o §3.2 do checklist dizia, por engano.
  assert.equal(SINAIS_IBGE.some((s) => s.sinal === '/'), false);
});

test('o sinal é reconhecido do jeito que o IBGE o escreve', () => {
  for (const sinal of ['–', '-', '...', '..', 'X', '0', '0,0', '-0', '-0,0']) {
    assert.equal(sinalDaCelula(sinal), sinal, `${sinal} devia ser sinal`);
  }
  for (const texto of ['', '  ', '12,5', '12,5 kg', 'x', '.. .', '0,00']) {
    assert.equal(sinalDaCelula(texto), null, `${JSON.stringify(texto)} não é sinal`);
  }
});

test('os sinais usados saem na ordem em que aparecem, sem o cabeçalho', () => {
  const linhas = [
    ['Fruto', 'Energia', 'Obs.'],
    ['Coco', '..', ''],
    ['Açaí', '–', 'X'],
    ['Cupuaçu', '..', ''],
  ];
  assert.deepEqual(sinaisUsados(linhas), ['..', '–', 'X']);
});

test('célula de dado em branco é apontada, com a linha e a coluna', () => {
  const linhas = [['A', 'B'], ['1', ''], ['', '2']];
  assert.deepEqual(celulasVazias(linhas), [{ linha: 1, coluna: 1 }, { linha: 2, coluna: 0 }]);
  // Cabeçalho em branco não conta (a linha 0 fica fora).
  assert.deepEqual(celulasVazias([['', 'B'], ['1', '2']]), []);
});

test('o §4.8.2: sinal usado sem nota geral que o explique é sinal não explicado', () => {
  const linhas = [['A'], ['..'], ['X']];
  assert.deepEqual(sinaisNaoExplicados(linhas, ''), ['..', 'X']);
  assert.deepEqual(sinaisNaoExplicados(linhas, 'Nota: .. dado não disponível.'), ['X']);
  assert.deepEqual(sinaisNaoExplicados(linhas, 'Nota: .. não disponível; X omitido.'), []);
  // Sem sinal nenhum, não há o que explicar.
  assert.deepEqual(sinaisNaoExplicados([['A'], ['1']], ''), []);
});
