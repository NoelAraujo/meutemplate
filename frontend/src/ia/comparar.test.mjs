import test from 'node:test';
import assert from 'node:assert/strict';
import { comparar } from './comparar.mts';

const bloco = (id, dados = { texto: 'igual' }) => ({ id, tipo: 'paragrafo', dados });

test('trecho igual classifica todos os blocos como iguais', () => {
  const original = [bloco('a'), bloco('b')];
  assert.deepEqual(comparar(original, structuredClone(original)), {
    iguais: ['a', 'b'], alterados: [], adicionados: [], removidos: [], movidos: [],
    remocaoEmMassa: false, apagamentoTotal: false, confirmacaoObrigatoria: false,
  });
});

test('bloco adicionado no meio não altera os vizinhos existentes', () => {
  const resultado = comparar([bloco('a'), bloco('b')], [bloco('a'), bloco('novo'), bloco('b')]);
  assert.deepEqual(resultado.iguais, ['a', 'b']);
  assert.deepEqual(resultado.adicionados, ['novo']);
  assert.deepEqual(resultado.removidos, []);
});

test('identifica campos alterados e resume os valores exibidos', () => {
  const antes = [bloco('a', { texto: 'texto antigo', tabela: { linhas: [['A'], ['1']] } })];
  const depois = [bloco('a', { texto: 'texto novo', tabela: { linhas: [['A'], ['2']] } })];
  const resultado = comparar(antes, depois);
  assert.deepEqual(resultado.iguais, []);
  assert.deepEqual(resultado.alterados, [{ id: 'a', campos: [
    { campo: 'dados.tabela', antes: '{"linhas":[["A"],["1"]]}', depois: '{"linhas":[["A"],["2"]]}' },
    { campo: 'dados.texto', antes: 'texto antigo', depois: 'texto novo' },
  ] }]);
  assert.equal(resultado.alterados[0].campos[1].antes.endsWith('…'), false);
});

test('mudanças estruturais ficam separadas das alterações de conteúdo', () => {
  const original = [bloco('a'), bloco('b'), bloco('c')];
  const resposta = [bloco('b'), bloco('a', { texto: 'editado' }), bloco('novo')];
  const resultado = comparar(original, resposta);
  assert.deepEqual(resultado.adicionados, ['novo']);
  assert.deepEqual(resultado.removidos, ['c']);
  assert.deepEqual(resultado.movidos, ['b', 'a']);
  assert.deepEqual(resultado.alterados.map(({ id }) => id), ['a']);
  assert.equal(resultado.remocaoEmMassa, false);
});

test('detecta cada id envolvido em mudança da ordem relativa, ignorando ids novos e removidos', () => {
  const original = ['a', 'b', 'c', 'd'].map((id) => bloco(id));
  const resposta = ['c', 'a', 'novo', 'b'].map((id) => bloco(id));
  assert.deepEqual(comparar(original, resposta).movidos, ['c', 'a', 'b']);
});

test('trocar dois blocos marca movimento sem marcar alteração de conteúdo', () => {
  const resultado = comparar([bloco('a'), bloco('b')], [bloco('b'), bloco('a')]);
  assert.deepEqual(resultado.movidos, ['b', 'a']);
  assert.deepEqual(resultado.iguais, ['b', 'a']);
  assert.deepEqual(resultado.alterados, []);
});

test('objetos e tabelas iguais por valor não são marcados como alterados', () => {
  const antes = [bloco('a', { tabela: { linhas: [['A', 'B'], ['1', '2']] } })];
  const depois = structuredClone(antes);
  assert.deepEqual(comparar(antes, depois).iguais, ['a']);
});

test('remoção em massa e apagamento total exigem confirmação', () => {
  const seis = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => bloco(id));
  const emMassa = comparar(seis, [bloco('a'), bloco('b')]);
  assert.equal(emMassa.remocaoEmMassa, true);
  assert.equal(emMassa.confirmacaoObrigatoria, true);
  assert.equal(comparar([bloco('a'), bloco('b')], [bloco('a')]).remocaoEmMassa, false);

  const apagamento = comparar([bloco('a')], []);
  assert.equal(apagamento.apagamentoTotal, true);
  assert.equal(apagamento.confirmacaoObrigatoria, true);
  const trechoVazio = comparar([], []);
  assert.equal(trechoVazio.apagamentoTotal, false);
  assert.equal(trechoVazio.confirmacaoObrigatoria, false);
});

test('resumos longos cortam na palavra e não alteram os dados comparados', () => {
  const textoAntes = `${'palavra '.repeat(30)}fim`;
  const resultado = comparar([bloco('a', { texto: textoAntes })], [bloco('a', { texto: 'curto' })]);
  const resumo = resultado.alterados[0].campos[0].antes;
  assert.ok(resumo.length <= 160);
  assert.ok(resumo.endsWith('…'));
  assert.ok(!resumo.endsWith('palavr…'));
  assert.equal(textoAntes.endsWith('fim'), true);
});
