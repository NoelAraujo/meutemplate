import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const ativos = new URL('../../public/busytex/', import.meta.url);

test('expoente e chamada de nota ficam no meio da frase, e não no fim da linha', (t) => {
  if (spawnSync('lualatex', ['--version']).status !== 0) return t.skip('requer LuaLaTeX');
  const cwd = mkdtempSync(join(tmpdir(), 'captura-leitura-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  copyFileSync(new URL('ornamentos.lua', ativos), join(cwd, 'ornamentos.lua'));
  writeFileSync(join(cwd, 'capture.lua'), readFileSync(new URL('capture.lua', ativos), 'utf8').replace('/ornamentos.lua', 'ornamentos.lua'));
  writeFileSync(join(cwd, 'frase.tex'), String.raw`\documentclass{article}
\directlua{dofile("capture.lua")}
\AddToHook{shipout/before}{\directlua{dumpbox()}}
\begin{document}
Área de m\textsuperscript{2} com precisão\footnote{Nota.} no fim.
\end{document}`);
  const r = spawnSync('lualatex', ['-halt-on-error', '-interaction=nonstopmode', 'frase.tex'], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
  const { lines } = JSON.parse(readFileSync(join(cwd, 'arvore.json'), 'utf8')).pages[0];
  const { par } = lines.find((l) => l.text.startsWith('Área'));
  const frase = lines.filter((l) => l.par === par).sort((a, b) => a.x - b.x).map((l) => l.text);
  assert.deepEqual(frase, ['Área de m', '2', 'com precisão', '1', 'no fim.']);
});
