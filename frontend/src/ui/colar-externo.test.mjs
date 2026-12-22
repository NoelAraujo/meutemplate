import test from 'node:test';
import assert from 'node:assert/strict';
import { pareceTabelaDeTexto, reconhecerColagem, indiceDeInsercao } from './colar-externo.mts';

test('texto comum e linha única não são tabela', () => {
  assert.equal(pareceTabelaDeTexto('Olá, mundo. Isto é um parágrafo, com vírgulas.'), false);
  assert.equal(pareceTabelaDeTexto('uma linha só'), false);
  assert.equal(pareceTabelaDeTexto('primeira frase, ok\nsegunda frase sem nada, mais, vírgulas'), false);
});
test('TSV e CSV consistente são tabela', () => {
  assert.equal(pareceTabelaDeTexto('a\tb\n1\t2\n'), true);
  assert.equal(pareceTabelaDeTexto('a;b;c\n1;2;3'), true);
  assert.equal(pareceTabelaDeTexto('a,b\n1,2\n3,4'), true);
});
test('reconhecer: html table > tsv > imagem > nada', () => {
  assert.equal(reconhecerColagem('', '<table><tr><td>1</td></tr></table>', []).tipo, 'tabela');
  const img = { type: 'image/png' };
  assert.equal(reconhecerColagem('', '', [img]).tipo, 'imagem');
  assert.equal(reconhecerColagem('texto', '', []), null);
  assert.equal(reconhecerColagem('a\tb', '', [img]).tipo, 'tabela');
});
test('índice de inserção', () => {
  const b = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.equal(indiceDeInsercao(b, 'b', null), 2);
  assert.equal(indiceDeInsercao(b, null, 'a'), 1);
  assert.equal(indiceDeInsercao(b, 'x', null), 3);
});
