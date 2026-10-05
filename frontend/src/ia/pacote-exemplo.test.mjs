import test from 'node:test';
import assert from 'node:assert/strict';
import { exemploPalmeiras } from '../exemplo.ts';
import { comparar } from './comparar.mts';
import { extrair } from './extrair.mts';
import { normalizar } from './normalizar.mts';
import { montarPacote } from './pacote.mts';

test('exemploPalmeiras faz ida e volta sem reparos nem mudanças no trecho', () => {
  const doc = structuredClone(exemploPalmeiras());
  const imagens = doc.blocks.flatMap(({ dados }) => typeof dados.imagem === 'string' && dados.imagem
    ? [dados.imagem] : []);
  const referencias = doc.blocks.filter(({ tipo }) => tipo === 'referencia')
    .map(({ dados }) => String(dados.chave));
  const ids = doc.blocks.map(({ id }) => id);
  let proximo = 0;
  const texto = montarPacote({ doc, perfil: 'tg-ita' });
  const extraido = extrair(texto);
  const resultado = normalizar(extraido, {
    perfil: 'tg-ita',
    novoId: () => `novo-${++proximo}`,
    idsDoTrecho: ids,
    imagensDoProjeto: imagens,
    chavesDeReferencia: referencias,
  });
  assert.deepEqual(resultado.erros, []);
  assert.deepEqual(resultado.reparos, []);
  assert.deepEqual(resultado.avisos, []);
  assert.deepEqual(comparar(doc.blocks, resultado.blocos).iguais, ids);
});
