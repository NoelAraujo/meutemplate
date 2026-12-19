import test from 'node:test';
import assert from 'node:assert/strict';
import { resolverOrigemFormula as r } from './origem-formula.mts';

const fatia = (t, o) => o && t.slice(o.de, o.ate);

test('duas fórmulas iguais na mesma linha ficam distintas', () => {
  const t = 'a\nSe $x = \\cos(t)$ e $x = \\cos(t)$.\n';
  const a = r(t, 2, 0), b = r(t, 2, 1);
  assert.equal(fatia(t, a), 'x = \\cos(t)');
  assert.equal(fatia(t, b), 'x = \\cos(t)');
  assert.ok(b.de > a.ate);
  assert.equal(r(t, 2, 2), null);
});
test('comentário, \\$ escapado, \\( \\), CRLF e fora do BMP', () => {
  const t = 'x\r\n😀 custa \\$5 e $a$ ou \\(b\\) % $c$\r\n';
  assert.equal(fatia(t, r(t, 2, 0)), 'a');
  assert.equal(fatia(t, r(t, 2, 1)), 'b');
  assert.equal(r(t, 2, 2), null);
});
test('ambígua ou inexistente dá null', () => {
  assert.equal(r('$$x$$', 1, 0), null);
  assert.equal(r('$x', 1, 0), null);
  assert.equal(r('$x$', 5, 0), null);
});
