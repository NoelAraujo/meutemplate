import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { arquivoIntegro, LIMITE_FIGURA_BYTES } from './figuras.ts';
import type { BinaryLike } from 'node:crypto';

const bytes = new TextEncoder().encode('imagem de teste');
const sha256 = (valor: BinaryLike) => createHash('sha256').update(valor).digest('hex');

test('limita o tamanho transferido para caber no orçamento de memória medido', () => {
  assert.equal(LIMITE_FIGURA_BYTES, 16 * 1024 * 1024);
});

test('aceita arquivo cujo tamanho e SHA-256 conferem', async () => {
  assert.equal(await arquivoIntegro(new Blob([bytes]), bytes.length, sha256(bytes)), true);
});

test('rejeita bytes alterados, truncados ou com tamanho anunciado incorreto', async () => {
  const blob = new Blob([bytes]);
  const hash = sha256(bytes);
  assert.equal(await arquivoIntegro(new Blob(['imagem de testx']), bytes.length, hash), false);
  assert.equal(await arquivoIntegro(new Blob([bytes.slice(0, -1)]), bytes.length, hash), false);
  assert.equal(await arquivoIntegro(blob, bytes.length + 1, hash), false);
});
