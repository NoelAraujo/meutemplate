import test from 'node:test';
import assert from 'node:assert/strict';
import { lerOrigensFonte } from './origens-fonte.mts';

const arg = (t, o, i = 0) => t.slice(o.argumentos[i].de, o.argumentos[i].ate);

test('caption com duas fórmulas iguais: intervalos distintos', () => {
  const t = '\\begin{figure}\n  \\caption{Antes $x = \\cos(t)$, depois $x = \\cos(t)$.}\n\\end{figure}';
  const cap = lerOrigensFonte(t).find((o) => o.comando === 'caption');
  assert.equal(arg(t, cap), 'Antes $x = \\cos(t)$, depois $x = \\cos(t)$.');
  const a = t.indexOf('$x', cap.argumentos[0].de), b = t.indexOf('$x', a + 1);
  assert.ok(a < b && b < cap.argumentos[0].ate);
  assert.ok(lerOrigensFonte(t).some((o) => o.comando === 'cos'));
});

test('comentários, escapes, aninhados e opcionais', () => {
  const t = '% \\fake{x}\n\\a[op{]}]{um \\% {dois} \\{ }% \\b{z}\n{tres} \\textbf{\\emph{k}}';
  const r = lerOrigensFonte(t);
  assert.ok(!r.some((o) => o.comando === 'fake' || o.comando === 'b'));
  const a = r.find((o) => o.comando === 'a');
  assert.equal(a.argumentos.length, 3);
  assert.deepEqual([a.argumentos[0].opcional, a.argumentos[1].opcional], [true, false]);
  assert.equal(arg(t, a, 0), 'op{]}');
  assert.equal(arg(t, a, 1), 'um \\% {dois} \\{ ');
  assert.equal(arg(t, a, 2), 'tres');
  assert.equal(arg(t, r.find((o) => o.comando === 'emph')), 'k');
});

test('ambientes literais e \\verb não geram comandos', () => {
  const t = '\\begin{verbatim}\n\\caption{no}\n\\end{verbatim}\\verb|\\x{y}|\\caption{sim}';
  const r = lerOrigensFonte(t);
  const caps = r.filter((o) => o.comando === 'caption');
  assert.equal(caps.length, 1);
  assert.equal(arg(t, caps[0]), 'sim');
  assert.ok(r.some((o) => o.comando === 'end'));
});

test('CRLF e fora do BMP (UTF-16)', () => {
  const t = 'a 😀\r\n\\caption{x 😀 $y$}\r\n\\label{k}';
  const r = lerOrigensFonte(t);
  assert.equal(arg(t, r.find((o) => o.comando === 'caption')), 'x 😀 $y$');
  const l = r.find((o) => o.comando === 'label');
  assert.equal(t.slice(l.argumentos[0].de, l.argumentos[0].ate), 'k');
  assert.equal(l.argumentos[0].de, t.length - 2);
});

test('linha em branco encerra os argumentos', () => {
  const t = '\\foo\n\n{solto}';
  assert.equal(lerOrigensFonte(t)[0].argumentos.length, 0);
});
