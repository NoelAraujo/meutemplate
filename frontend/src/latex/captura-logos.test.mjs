import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const ativos = new URL('../../public/busytex/', import.meta.url);
const captura = readFileSync(new URL('capture.lua', ativos), 'utf8');

test('LuaLaTeX e BusyTeX compartilham a captura de glifos', () => {
  assert.equal(captura, readFileSync(new URL('../../../backend/capture.lua', import.meta.url), 'utf8'));
});

test('logotipos usam a ordem de leitura sem alterar siglas e índices matemáticos', (t) => {
  if (spawnSync('lualatex', ['--version']).status !== 0 || spawnSync('kpsewhich', ['metalogo.sty']).status !== 0) {
    return t.skip('requer LuaLaTeX com metalogo');
  }
  const cwd = mkdtempSync(join(tmpdir(), 'captura-logos-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  copyFileSync(new URL('ornamentos.lua', ativos), join(cwd, 'ornamentos.lua'));
  writeFileSync(join(cwd, 'capture.lua'), captura.replace('/ornamentos.lua', 'ornamentos.lua'));
  writeFileSync(join(cwd, 'logos.tex'), String.raw`\documentclass{article}
\usepackage{metalogo}
\directlua{dofile("capture.lua")}
\AddToHook{shipout/before}{\directlua{dumpbox()}}
\begin{document}
Tufte-\LaTeX, pdf\TeX, \XeLaTeX{} e \XeTeX.

TEX LATEX XELATEX

$T_E X$
\end{document}`);
  const r = spawnSync('lualatex', ['-halt-on-error', '-interaction=nonstopmode', 'logos.tex'], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
  const { lines } = JSON.parse(readFileSync(join(cwd, 'arvore.json'), 'utf8')).pages[0];
  const nome = lines.find((l) => l.text.startsWith('Tufte-'));
  assert.equal(nome.text, 'Tufte-LaTeX, pdfTeX, XeLaTeX e XeTeX.');
  assert.equal(nome.glyphRange[1], nome.glyphRange[2]);
  assert.ok(lines.some((l) => l.text === 'TEX LATEX XELATEX'));
  assert.ok(lines.some((l) => l.formula && l.text === 'E'));
});
