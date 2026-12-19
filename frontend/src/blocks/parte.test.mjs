import assert from 'node:assert/strict';
import test from 'node:test';
import { romano, rotuloDaParte } from './parte.mts';

test('a parte conta em romanos e só mostra rótulo quando tem palavra e número', () => {
  assert.deepEqual([1, 4, 9, 14, 40].map(romano), ['I', 'IV', 'IX', 'XIV', 'XL']);
  assert.equal(rotuloDaParte({ parte: 'Parte' }, 'II'), 'Parte II');
  assert.equal(rotuloDaParte({ parte: 'Parte' }, ''), '');
  assert.equal(rotuloDaParte({}, '2'), '');
});
