// filepath: web/src/formatar.test.mjs
// Testes da decisão de ONDE a barra de formato aparece. O módulo é importável
// no Node (nada de DOM no topo), então a regra pura é testada aqui — o
// `criarBarraDeFormato` em si depende de seleção e de `getBoundingClientRect`.
//
//   node --test web/src/formatar.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { campoAceitaFormato } from './formatar.ts';
import { ehCampoTextoCru, nomeDoCampo } from './constants.ts';

test('prosa aceita formato inline', () => {
  for (const campo of ['texto', 'titulo', 'corpo', 'legenda', 'credito', 'itens', 'tabela']) {
    assert.equal(campoAceitaFormato(campo), true, campo);
  }
});

test('campo de código NÃO aceita formato', () => {
  assert.equal(campoAceitaFormato('codigo'), false);
});

test('listagem da prancha é um caminho: o último segmento decide', () => {
  const listagem = 'linhas.L3.codigo.codigo';
  assert.equal(nomeDoCampo(listagem), 'codigo');
  assert.equal(ehCampoTextoCru(listagem), true);
  assert.equal(campoAceitaFormato(listagem), false);
});

test('crédito do programa continua sendo prosa (aceita \\citeonline e negrito)', () => {
  assert.equal(campoAceitaFormato('creditoPrograma'), true);
  assert.equal(campoAceitaFormato('linhas.L3.codigo.creditoPrograma'), true);
});

test('campo vazio ou ausente não quebra a decisão', () => {
  assert.equal(campoAceitaFormato(''), true);
  assert.equal(campoAceitaFormato(undefined!), true);
});
