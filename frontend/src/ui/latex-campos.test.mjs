import test from 'node:test';
import assert from 'node:assert/strict';
import { trechoDoCampo } from './latex-campos.mts';

test('seleção no resumo ignora a mesma palavra no título e distingue repetições', () => {
  const resumo = 'Um padrão e outro padrão';
  const tex = '\\title{O padrão}\n' + resumo;
  const de = resumo.lastIndexOf('padrão');
  assert.deepEqual(trechoDoCampo(tex, resumo, de, de + 6), { de: tex.length - 6, ate: tex.length });
});

test('cursor no campo considera os escapes do LaTeX', () => {
  const tex = '\\title{A \\& B com 50\\%}';
  const valor = 'A & B com 50%';
  const alvo = trechoDoCampo(tex, valor, 5, 5);
  assert.equal(tex.slice(alvo.de, alvo.ate), 'B');
  const parte = trechoDoCampo(tex, valor, 10, 13);
  assert.equal(tex.slice(parte.de, parte.ate), '50\\%');
});

test('autor dividido em dois argumentos e curso com prefixo removido', () => {
  const tex = '\\author{Ana Clara}{Oliveira}\n\\course{Engenharia}';
  const autor = trechoDoCampo(tex, 'Ana Clara Oliveira', 0, 18);
  assert.equal(tex.slice(autor.de, autor.ate), 'Ana Clara}{Oliveira');
  const curso = trechoDoCampo(tex, 'Curso de Engenharia', 9, 19);
  assert.equal(tex.slice(curso.de, curso.ate), 'Engenharia');
});
