import test from 'node:test';
import assert from 'node:assert/strict';
import { aplicar, assinaturaDoTrecho, trechoMudou } from './aplicar.mts';

const bloco = (id, texto = id) => ({ id, tipo: 'paragrafo', dados: { texto } });

test('substitui um trecho no meio e mantém os objetos externos e sua ordem', () => {
  const antes = [bloco('fora-1'), bloco('trecho-1'), bloco('trecho-2'), bloco('fora-2')];
  const depois = aplicar(antes, ['trecho-1', 'trecho-2'], [bloco('novo')]);
  assert.equal(depois[0], antes[0]);
  assert.equal(depois[2], antes[3]);
  assert.deepEqual(depois.map(({ id }) => id), ['fora-1', 'novo', 'fora-2']);
});

test('substitui trechos no início, no fim e o documento inteiro', () => {
  const antes = [bloco('a'), bloco('b'), bloco('c')];
  assert.deepEqual(aplicar(antes, ['a'], [bloco('x')]).map(({ id }) => id), ['x', 'b', 'c']);
  assert.deepEqual(aplicar(antes, ['c'], [bloco('x')]).map(({ id }) => id), ['a', 'b', 'x']);
  assert.deepEqual(aplicar(antes, ['a', 'b', 'c'], [bloco('x')]).map(({ id }) => id), ['x']);
});

test('resposta vazia remove o trecho, mas não os blocos externos', () => {
  const antes = [bloco('a'), bloco('b'), bloco('c')];
  assert.deepEqual(aplicar(antes, ['b'], []).map(({ id }) => id), ['a', 'c']);
});

test('valida o documento composto e recusa a substituição se houver erro', () => {
  const antes = [bloco('a'), bloco('b')];
  const resultado = aplicar(antes, ['b'], [bloco('novo')], {
    validar: (blocos) => ({ ok: blocos.every((item) => item.dados.texto !== 'inválido') }),
  });
  assert.deepEqual(resultado.map(({ id }) => id), ['a', 'novo']);
  assert.throws(() => aplicar(antes, ['b'], [bloco('novo', 'inválido')], {
    validar: () => ({ ok: false, erros: ['campo inválido'] }),
  }), /campo inválido/);
  assert.deepEqual(antes.map(({ id }) => id), ['a', 'b']);
});

test('valida por padrão contra o catálogo do projeto', () => {
  const antes = [bloco('a')];
  assert.throws(() => aplicar(antes, ['a'], [
    { id: 'novo', tipo: 'tipo-inventado', dados: {} },
  ]), /tipo desconhecido/);
});

test('rejeita ids ausentes, não contíguos, repetidos e colisões com blocos externos', () => {
  const antes = [bloco('a'), bloco('b'), bloco('c')];
  assert.throws(() => aplicar(antes, ['apagado'], []), /já não existe/);
  assert.throws(() => aplicar(antes, ['a', 'c'], []), /contíguos/);
  assert.throws(() => aplicar(antes, ['a', 'a'], []), /ids repetidos/);
  assert.throws(() => aplicar(antes, ['b'], [bloco('a')]), /fora do trecho/);
  assert.throws(() => aplicar(antes, ['b'], [bloco('x'), bloco('x')]), /repetido/);
});

test('trechoMudou compara a assinatura do trecho, sem considerar edições externas', async () => {
  const documento = [bloco('fora', 'antes'), bloco('a', 'texto')];
  const pendente = { ids: ['a'], assinatura: await assinaturaDoTrecho([documento[1]]) };
  assert.equal(await trechoMudou(documento, pendente), false);
  documento[0].dados.texto = 'mudou fora';
  assert.equal(await trechoMudou(documento, pendente), false);
  documento[1].dados.texto = 'texto alterado';
  assert.equal(await trechoMudou(documento, pendente), true);
});

test('trechoMudou detecta seleção apagada e assinatura independente da ordem das chaves', async () => {
  const blocoA = { id: 'a', tipo: 'paragrafo', dados: { texto: 'igual', legenda: 'x' } };
  const blocoComOrdemDiferente = { dados: { legenda: 'x', texto: 'igual' }, tipo: 'paragrafo', id: 'a' };
  const assinatura = await assinaturaDoTrecho([blocoA]);
  assert.equal(await assinaturaDoTrecho([blocoComOrdemDiferente]), assinatura);
  assert.equal(await trechoMudou([], { ids: ['a'], assinatura }), true);
});
