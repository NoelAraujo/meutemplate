import test from 'node:test';
import assert from 'node:assert/strict';
import { reconhecerAtalho, separarColado } from './atalhos-bloco.mts';

test('atalhos do começo da linha', () => {
  const casos = [
    ['# ', 'secao'], ['## ', 'subsecao'], ['### ', 'subsubsecao'], ['- ', 'lista'], ['* ', 'lista'],
    ['1. ', 'lista'], ['> ', 'citacao'], ['```', 'codigo'], ['$$', 'equacao'],
  ];
  for (const [antes, tipo] of casos) assert.equal(reconhecerAtalho(antes, '')?.tipo, tipo, antes);
  assert.equal(reconhecerAtalho('1. ', '').marcada, 'nao');
  assert.equal(reconhecerAtalho('# ', 'Título').tipo, 'secao', 'espaço não separável do navegador');
});

test('o que não é atalho fica como texto', () => {
  for (const antes of ['#', '#### ', 'a - ', '2. ', ' # ', 'custa $$']) {
    assert.equal(reconhecerAtalho(antes, ''), null, antes);
  }
  assert.equal(reconhecerAtalho('$$', ' x'), null);
  assert.equal(reconhecerAtalho('```', 'abc'), null);
});

test('texto colado separa títulos, parágrafos, listas e citação', () => {
  const blocos = separarColado([
    '2 Metodologia', '', 'Texto com quebra', 'no meio da frase.', '', '2.1 Coleta de dados', '',
    '- questionário', '- entrevistas', '1. um', '2. dois', '', '$$ E = mc^2 $$', '> Escrever', '> é reescrever.',
    '```', '  a = 1', '```',
  ].join('\r\n'));
  assert.deepEqual(blocos.map((b) => [b.tipo, b.texto]), [
    ['secao', 'Metodologia'],
    ['paragrafo', 'Texto com quebra no meio da frase.'],
    ['subsecao', 'Coleta de dados'],
    ['lista', 'questionário\nentrevistas'],
    ['lista', 'um\ndois'],
    ['equacao', 'E = mc^2'],
    ['citacao', 'Escrever é reescrever.'],
    ['codigo', '  a = 1'],
  ]);
});

test('lista colada com recuo vira subitens', () => {
  assert.equal(separarColado('- um\n  - dois\n    - tres\n  - quatro\n- cinco')[0].texto,
    'um\n\tdois\n\t\ttres\n\tquatro\ncinco');
});

test('linha curta ou número no meio da prosa não vira título', () => {
  assert.deepEqual(separarColado('Resumo\n\nfim').map((b) => b.tipo), ['paragrafo', 'paragrafo']);
  assert.deepEqual(separarColado('Em\n2019 Houve a primeira coleta').map((b) => b.tipo), ['paragrafo']);
  assert.deepEqual(separarColado('texto\n3 Amostras foram usadas\nmais').map((b) => b.tipo), ['paragrafo']);
});
