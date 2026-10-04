// filepath: web/src/cola/ponte.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Y } from '../../vendor/cola/cola.mjs';
import { ORIGEM_LOCAL } from './doc.ts';
import { aplicarDeltaYText, deltaDeTexto } from './ponte.mts';

test('delta troca somente o trecho alterado no meio', () => {
    assert.deepEqual(deltaDeTexto('abcDEFghi', 'abcXYZghi'), {
        inicio: 3, remover: 3, inserir: 'XYZ',
    });
});

test('delta trata inserir, apagar e substituir texto inteiro', () => {
    assert.deepEqual(deltaDeTexto('abc', 'abc!'), { inicio: 3, remover: 0, inserir: '!' });
    assert.deepEqual(deltaDeTexto('abc', 'ac'), { inicio: 1, remover: 1, inserir: '' });
    assert.deepEqual(deltaDeTexto('abc', 'xyz'), { inicio: 0, remover: 3, inserir: 'xyz' });
    assert.deepEqual(deltaDeTexto('mesmo', 'mesmo'), { inicio: 5, remover: 0, inserir: '' });
});

test('delta não divide pares substitutos de emoji', () => {
    const anterior = 'A😀B';
    const novo = 'A😃B';
    const delta = deltaDeTexto(anterior, novo);
    assert.equal(anterior.slice(0, delta.inicio) + delta.inserir
        + anterior.slice(delta.inicio + delta.remover), novo);
    assert.equal(delta.inicio, 1);
    assert.equal(delta.remover, 2);
});

test('aplicarDeltaYText emite uma transação para a parte alterada e nenhuma para no-op', () => {
    const doc = new Y.Doc();
    const texto = doc.getText('texto');
    texto.insert(0, 'início texto final');
    const updates: { update: Uint8Array; origin: unknown }[] = [];
    doc.on('update', (update: Uint8Array, origin: unknown) => updates.push({ update, origin }));

    assert.equal(aplicarDeltaYText(texto, 'início novo final', ORIGEM_LOCAL), 2);
    assert.equal(texto.toString(), 'início novo final');
    assert.equal(updates.length, 1);
    assert.equal(updates[0].origin, ORIGEM_LOCAL);
    assert.equal(aplicarDeltaYText(texto, texto.toString(), ORIGEM_LOCAL), 0);
    assert.equal(updates.length, 1);
    doc.destroy();
});
