import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const ativos = new URL('../../public/busytex/', import.meta.url);
const captura = readFileSync(new URL('capture.lua', ativos), 'utf8');

test('fórmulas em linha recebem mathOrd por (arquivo, linha) do fonte', (t) => {
  if (spawnSync('lualatex', ['--version']).status !== 0) return t.skip('requer LuaLaTeX');
  const cwd = mkdtempSync(join(tmpdir(), 'captura-mathord-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  copyFileSync(new URL('ornamentos.lua', ativos), join(cwd, 'ornamentos.lua'));
  writeFileSync(join(cwd, 'capture.lua'), captura.replace('/ornamentos.lua', 'ornamentos.lua'));
  writeFileSync(join(cwd, 'm.tex'), String.raw`\documentclass{article}
\directlua{dofile("capture.lua")}
\AddToHook{shipout/before}{\directlua{dumpbox()}}
\begin{document}
\listoffigures
\begin{figure}
  \caption{Antes $x = \cos(t)$, depois $x = \cos(t)$.}
\end{figure}
Texto $a$ e $b$ na mesma linha.
\end{document}`);
  for (let i = 0; i < 2; i++) {
    const r = spawnSync('lualatex', ['-halt-on-error', '-interaction=nonstopmode', 'm.tex'], { cwd, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout);
  }
  const { lines } = JSON.parse(readFileSync(join(cwd, 'arvore.json'), 'utf8')).pages[0];
  const legenda = lines.filter((l) => l.formula && l.text === 'x' && l.source?.[0].endsWith('m.tex'));
  assert.deepEqual(legenda.map((l) => l.mathOrd), [0, 1]);
  const ab = lines.filter((l) => l.formula && (l.text === 'a' || l.text === 'b'));
  assert.deepEqual(ab.map((l) => l.mathOrd), [0, 1]);
  assert.ok(lines.filter((l) => !l.formula).every((l) => l.mathOrd === undefined));
});
