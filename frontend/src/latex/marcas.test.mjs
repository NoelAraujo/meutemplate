import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const ativos = new URL('../../public/busytex/', import.meta.url);
const ler = (nome) => readFileSync(new URL(nome, ativos), 'utf8');
const contexto = vm.createContext({ TextEncoder, TextDecoder });
vm.runInContext(ler('marcas.js'), contexto);
// As listas nascem em outro contexto JS: `from` as traz para este.
const achar = (tex) => Array.from(contexto.acharFormulasMT(tex), ({ de, ate }) => tex.slice(de, ate));
const arquivo = (path, texto) => ({ path, contents: new TextEncoder().encode(texto) });

test('acha as fórmulas de qualquer delimitador, com o interior exato', () => {
  assert.deepEqual(achar('a $x$ b \\(y\\) $$z$$ \\[w\\]'), ['x', 'y', 'z', 'w']);
  assert.deepEqual(achar('\\begin{equation}\na\n\\end{equation} \\begin{align*}b&=c\\end{align*} \\begin{alignat}{2}d\\end{alignat}'), ['\na\n', 'b&=c', 'd']);
  assert.deepEqual(achar('\\caption{Uma\n $r=1$ e $r=1$\n fim}'), ['r=1', 'r=1']);
  assert.deepEqual(achar('\\textcolor{red}{$x$} \\multicolumn{2}{>{$}c<{$}}{$y$}'), ['x', 'y']);
});

test('um $ dentro de \\text é outra fórmula, e não o fim desta', () => {
  assert.deepEqual(achar('$a \\text{ se $n>0$} b$ e $c$'), ['a \\text{ se $n>0$} b', 'c']);
});

test('ignora literais, comentários, definições e argumentos que não são texto', () => {
  assert.deepEqual(achar([
    '% $a$', '\\verb|$b$| \\$5 e \\$6', '\\begin{verbatim}$c$\\end{verbatim}', '\\newcommand{\\vx}[1]{$#1$} \\def\\w#1{$w$}',
    '\\item[$d$] \\SI{$e$}{m} \\url{http://x/$f$}', '\\begin{tikzpicture}\\node{$g$};\\end{tikzpicture}', '$ok$', '\\end{document} $depois$',
  ].join('\n')), ['ok']);
  const projeto = contexto.marcarFormulas([arquivo('m.tex', '\\begin{codigo}$a$\\end{codigo} $b$'), arquivo('e.sty', '\\lstnewenvironment{codigo}{}{}')], 'm.tex', 0, 0);
  assert.equal(projeto.formulas.length, 1);
});

test('um $ sem par não desloca as fórmulas dos parágrafos seguintes', () => {
  assert.deepEqual(achar('custa $ muito\n\ne $x$ fim'), ['x']);
});

test('o intervalo vale no texto do editor, com acento e CRLF, e os ids não dependem da ordem do ZIP', () => {
  const tex = 'é 𝔸 $x$\r\nação $y$';
  const files = [arquivo('b.tex', 'nada'), arquivo('a/cap.tex', tex)];
  const { formulas } = contexto.marcarFormulas(files, 'b.tex', 0, 0);
  assert.deepEqual(Array.from(formulas, ([nome, de, ate]) => [nome, tex.slice(de, ate)]), [['a/cap.tex', 'x'], ['a/cap.tex', 'y']]);
  assert.equal(JSON.stringify(contexto.marcarFormulas([...files].reverse(), 'b.tex', 0, 0)), JSON.stringify(contexto.marcarFormulas(files, 'b.tex', 0, 0)));
  assert.equal(contexto.marcarFormulas([arquivo('m.tex', 'sem fórmula')], 'm.tex', 0, 0), null);
});

// TeX Live instalado: o mesmo gancho do worker, sem o navegador.
const CORPO = String.raw`
\listoffigures
\begin{figure}
  \caption{Em várias
  linhas $r=1$ e $r=1$
  que fecham aqui.}
\end{figure}
Texto $a$ com \verb|$n$|.
\begin{align} p &= q \\ s &= t \end{align}
\[ m = \begin{matrix} 1 & 2 \end{matrix} \]
\end{document}`;
test('cada letra impressa traz a fórmula de onde veio', (t) => {
  if (spawnSync('lualatex', ['--version']).status !== 0) return t.skip('requer LuaLaTeX');
  const cwd = mkdtempSync(join(tmpdir(), 'captura-marcas-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  copyFileSync(new URL('ornamentos.lua', ativos), join(cwd, 'ornamentos.lua'));
  copyFileSync(new URL('marcar.lua', ativos), join(cwd, 'marcar.lua'));
  writeFileSync(join(cwd, 'capture.lua'), ler('capture.lua').replace('/ornamentos.lua', 'ornamentos.lua'));
  const preambulo = '\\documentclass{article}\\usepackage{amsmath,hyperref}\n';
  const original = `${preambulo}\\begin{document}${CORPO}`;
  const compilar = (comMarcas) => {
    const captura = '\\directlua{dofile("capture.lua")}\n\\AddToHook{shipout/before}{\\directlua{dumpbox()}}\n';
    let gancho = comMarcas ? ler('marcas.tex').replaceAll('"/marca', '"marca') : '';
    const marcas = contexto.marcarFormulas([arquivo('m.tex', original)], 'm.tex', original.indexOf(CORPO), (gancho + captura).split('\n').length - 1);
    gancho = gancho.replace('MTTOTAL', marcas.formulas.length);
    writeFileSync(join(cwd, 'marcas.lua'), marcas.lua);
    writeFileSync(join(cwd, 'm.tex'), `${preambulo}${gancho}${captura}\\begin{document}${CORPO}`);
    for (let i = 0; i < 3; i++) {
      const r = spawnSync('lualatex', ['-halt-on-error', '-interaction=nonstopmode', 'm.tex'], { cwd, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout.slice(-1500));
    }
    return { marcas, linhas: JSON.parse(readFileSync(join(cwd, 'arvore.json'), 'utf8')).pages.flatMap((p) => p.lines) };
  };
  const sem = compilar(false);
  const { marcas, linhas } = compilar(true);
  const lugar = ({ text, x, y, width }) => [text, x, y, width];
  assert.deepEqual(linhas.filter((l) => !l.mark).map(lugar).filter((l) => !sem.linhas.some((s) => String(lugar(s)) === String(l))), [], 'a marca não pode mudar a composição');
  for (const l of linhas) assert.ok(sem.linhas.some((s) => s.x === l.x && Math.abs(s.y - l.y) < 0.2), `${l.text} saiu do lugar`);
  const porFormula = Array.from(marcas.formulas, ([, de, ate], i) => {
    const pecas = linhas.filter((l) => l.mark === i + 1);
    return [original.slice(de, ate).trim(), pecas.map((l) => l.text).join('').replaceAll(' ', ''), new Set(pecas.map((l) => l.formula)).size];
  });
  // As duas fórmulas iguais saem na lista de figuras e na legenda: duas aparições cada.
  assert.deepEqual(porFormula.slice(0, 2), [['r=1', 'r=1r=1', 2], ['r=1', 'r=1r=1', 2]]);
  assert.deepEqual(porFormula[2], ['a', 'a', 1]);
  assert.deepEqual(porFormula[3].slice(1), ['p=qs=t', 1], 'o alinhamento é uma fórmula só, sem o número (1)');
  assert.deepEqual(porFormula[4].slice(1), ['m=12', 1]);
});
