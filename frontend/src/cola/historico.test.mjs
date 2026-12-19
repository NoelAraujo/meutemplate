import assert from 'node:assert/strict';
import test from 'node:test';

import { blocos, criarDoc, inserirBloco } from './doc.ts';
import { comparar, criarVersao } from './historico.mts';

test('a comparação detecta a mudança de tipo mesmo quando o texto é idêntico', () => {
    const doc = criarDoc();
    inserirBloco(doc, { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Exemplo' } });
    const versao = criarVersao(doc);
    assert.deepEqual(comparar(versao, doc).alterados, []);

    blocos(doc).get('p1').set('tipo', 'codigo');
    assert.deepEqual(comparar(versao, doc), {
        adicionados: [],
        removidos: [],
        alterados: [{ id: 'p1', tipo: 'codigo', campos: ['tipo'] }],
    });
});
