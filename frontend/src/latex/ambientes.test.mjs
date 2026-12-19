import test from 'node:test';
import assert from 'node:assert/strict';
import { expandirCorpo } from './ambientes.mts';
import { parseLatex } from './parser.mts';

const aviso = String.raw`\newenvironment{aviso}[2][Nota]{\section{#1: #2}}{\par}`;

test('ambiente com argumento opcional e obrigatório do pacote vira blocos com origem', () => {
  const corpo = '\\begin{aviso}{A}Texto\\end{aviso}\n\\begin{aviso}[Teste]{B}Outro\\end{aviso}';
  const { blocos } = parseLatex(corpo, aviso);
  assert.deepEqual(blocos.map(b => b.titulo ?? b.texto), ['Nota: A', 'Texto', 'Teste: B', 'Outro']);
  assert.equal(blocos[1].origem, corpo.indexOf('Texto'));
  assert.equal(blocos[3].origem, corpo.indexOf('Outro'));
});

test('ambiente xparse aninhado, redefinição e macros no corpo', () => {
  const defs = '\\newenvironment{box}{}{}\\RenewDocumentEnvironment{box}{O{padrao} m}{[#1 #2]}{!}\\newcommand{\\msg}{oi}';
  const corpo = '\\begin{box}{A}\\begin{box}[x]{B}\\msg\\end{box}\\end{box}';
  const { texto, mapa } = expandirCorpo(corpo, defs);
  assert.equal(texto, '[padrao A][x B]oi!!');
  assert.equal(mapa[texto.indexOf('oi')], corpo.indexOf('\\msg'));
});

test('definições locais, verbatim, argumentos ausentes e primitivas', () => {
  const exemplo = '\\verb|\\begin{aviso}{A}X\\end{aviso}|';
  const incompleto = '\\begin{aviso}X\\end{aviso}';
  assert.equal(expandirCorpo(aviso + exemplo + incompleto, '').texto, exemplo + incompleto);
  const codigo = '\\begin{verbatim}\n\\begin{aviso}{A}X\\end{aviso}\n\\end{verbatim}';
  assert.equal(expandirCorpo(codigo, aviso).texto, codigo);
  assert.equal(expandirCorpo(incompleto, '\\newenvironment{aviso}{\\input{a}}{}').texto, incompleto);
});
