import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { MODELOS_PYTHON } from './modelos-python.mts';

test('modelo Python: pacote, grupos, compatibilidade, referências e imagens portáteis', () => {
  const fixture = readFileSync(new URL('./modelos-python.fixture.py', import.meta.url), 'utf8');
  const resultado = spawnSync('python3', ['-c', MODELOS_PYTHON + '\n' + fixture], { encoding: 'utf8' });
  assert.equal(resultado.status, 0, resultado.stderr || resultado.stdout);
});
