import test from 'node:test';
import assert from 'node:assert/strict';
import { extrairBibliotecasTikz, extrairDefinicoesCores, sanitizarFonteTikz } from './sanitizar.mts';

test('sanitizarFonteTikz injeta cores do projeto em RGB e converte acentos/símbolos para TeX nativo', () => {
  const cores = extrairDefinicoesCores('\\definecolor{mar}{HTML}{006C65}\n\\definecolor{fundo}{HTML}{ECF5F3}\n\\definecolor{outra}{HTML}{112233}');
  const res = sanitizarFonteTikz('\\begin{tikzpicture}\n\\node[fill=fundo,draw=mar] {É corrente? • tensão, resistência, ação, índice — 4/8};\n\\draw[mar] (a) -- node[fill=white]{Não} (b);\n\\end{tikzpicture}', { cores });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.match(res.dados.fonte, /\\definecolor\{mar\}\{RGB\}\{0,108,101\}/);
  assert.match(res.dados.fonte, /\\definecolor\{fundo\}\{RGB\}\{236,245,243\}/);
  assert.match(res.dados.fonte, /\\definecolor\{white\}\{RGB\}\{255,255,255\}/);
  assert.doesNotMatch(res.dados.fonte, /\\definecolor\{outra\}/);
  assert.match(res.dados.fonte, /\{\\'\{E\}\} corrente\? \$\\bullet\$ tens\{\\~\{a\}\}o, resist\{\\\^\{e\}\}ncia, a\{\\c\{c\}\}\{\\~\{a\}\}o, \{\\'\{\\i\}\}ndice --- 4\/8/);
  assert.match(res.dados.fonte, /N\{\\~\{a\}\}o/);
});

test('sanitizarFonteTikz recusa primitivas TeX perigosas', () => {
  for (const perigoso of [
    '\\begin{tikzpicture}\\write18{id}\\end{tikzpicture}',
    '\\begin{tikzpicture}\\input{/etc/passwd}\\end{tikzpicture}',
    '\\begin{tikzpicture}\\directlua{os.execute("id")}\\end{tikzpicture}',
    '\\begin{tikzpicture}\\openin1=segredo.tex\\end{tikzpicture}',
  ]) {
    const res = sanitizarFonteTikz(perigoso);
    assert.equal(res.ok, false, perigoso);
  }
});

test('extrairBibliotecasTikz filtra apenas bibliotecas permitidas', () => {
  const libs = extrairBibliotecasTikz('\\usetikzlibrary{arrows.meta, calc, biblioteca_desconhecida}');
  assert.deepEqual(libs, ['arrows.meta', 'calc']);
});
