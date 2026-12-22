import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMIAR_BUSCA, dobrar, filtrarOpcoes, opcoesDoSelect } from './seletor-com-busca-filtro.mts';

const op = (rotulo, grupo = '') => ({ valor: rotulo, rotulo, grupo, desabilitada: false });

test('dobrar tira acento e caixa sem mudar o comprimento', () => {
  assert.equal(dobrar('Engenharia Eletrônica'), 'engenharia eletronica');
  assert.equal(dobrar('ÇÃO').length, 3);
});

test('sem busca devolve tudo, sem trecho marcado', () => {
  const r = filtrarOpcoes([op('Prof. Dr.'), op('Prof. Dra.')], '  ');
  assert.equal(r.length, 2);
  assert.deepEqual([r[0].antes, r[0].meio, r[0].depois], ['Prof. Dr.', '', '']);
});

test('busca ignora acento e marca o trecho no texto original', () => {
  const r = filtrarOpcoes([op('Engenharia Eletrônica'), op('Física'), op('Ciência da Computação')], 'eletronica');
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].antes, r[0].meio, r[0].depois], ['Engenharia ', 'Eletrônica', '']);
  assert.equal(filtrarOpcoes([op('Física')], 'FIS')[0].meio, 'Fís');
});

test('opções guardam o grupo do optgroup', () => {
  const grupo = { tagName: 'OPTGROUP', label: 'Orientadora' };
  const sel = { options: [
    { value: 'a', text: 'Nenhum', disabled: false, parentElement: { tagName: 'SELECT' } },
    { value: 'b|f', text: 'Prof. Dra.', disabled: true, parentElement: grupo },
  ] };
  assert.deepEqual(opcoesDoSelect(sel), [
    { valor: 'a', rotulo: 'Nenhum', grupo: '', desabilitada: false },
    { valor: 'b|f', rotulo: 'Prof. Dra.', grupo: 'Orientadora', desabilitada: true },
  ]);
  assert.equal(LIMIAR_BUSCA, 10);
});
