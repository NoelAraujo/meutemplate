import assert from 'node:assert/strict';
import test from 'node:test';
import { criarDoc, meta } from './doc.ts';
import { abrirPacote, empacotar, lerPacote, serializarPacote, unirPacotes } from './pacote.mts';

test('abrir e unir recusam bytes alterados depois da leitura', () => {
    const doc = criarDoc();
    meta(doc).set('titulo', 'Original');
    const original = empacotar(doc);
    const leitura = lerPacote(serializarPacote(original));
    assert.ok(leitura.ok);
    meta(doc).set('titulo', 'Alterado');
    leitura.pacote.update = empacotar(doc).update;
    assert.throws(() => abrirPacote(leitura.pacote), /checksum/);
    assert.throws(() => unirPacotes([original, leitura.pacote]), /checksum/);
});

test('mesmo um pacote isolado precisa ter versão compatível', () => {
    const pacote = empacotar(criarDoc());
    pacote.manifesto.versaoFormato++;
    assert.throws(() => abrirPacote(pacote), /formato/);
    assert.throws(() => unirPacotes([pacote]), /formato/);
});
