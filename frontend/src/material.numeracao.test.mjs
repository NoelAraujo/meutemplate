// filepath: web/src/material.numeracao.test.mjs
// A numeração é refeita sobre o material VISÍVEL: omitir a resolução da versão
// do aluno não pode deixar buraco na conta das figuras nem uma referência
// apontando para um objeto que aquela versão não mostra.

import test from 'node:test';
import assert from 'node:assert/strict';

import { numerarBlocos } from './paginar/numeracao.ts';
import { VERSAO_MATERIAL, blocosVisiveis, normalizarMaterial } from './material.mts';

const documento = {
  estilo: { id: 'artbook', versao: 1 },
  blocks: [
    { id: 'cap1', tipo: 'capitulo', dados: { numero: '', prefixo: '', titulo: 'Capítulo' } },
    { id: 'fig1', tipo: 'figura', dados: { imagem: 'imagens/a.png', legenda: 'A', etiqueta: 'fig:a' } },
    { id: 'res1', tipo: 'paragrafo', dados: { texto: 'Resolução.', _papel: 'resolucao' } },
    { id: 'fig2', tipo: 'figura', dados: { imagem: 'imagens/b.png', legenda: 'B', etiqueta: 'fig:b', _papel: 'resolucao' } },
    { id: 'par2', tipo: 'paragrafo', dados: { texto: 'Veja a \\ref{fig:b}.' } },
  ],
};

test('a versão do aluno renumera o que fica e não resolve etiqueta omitida', () => {
  const aluno = normalizarMaterial({ versao: VERSAO_MATERIAL.ALUNO });
  const visivel = blocosVisiveis(documento.blocks, aluno);
  assert.deepEqual(visivel.map((b) => b.id), ['cap1', 'fig1', 'par2']);

  const { numeros, rotulos } = numerarBlocos({ ...documento, blocks: visivel });
  assert.equal(numeros.get('fig1'), 'Figura 1');
  assert.equal(rotulos.has('fig:b'), false, 'a figura omitida não pode continuar resolvendo');
  assert.equal(rotulos.get('fig:a')?.numero, '1');

  // No professor nada muda: as duas figuras contam.
  const professor = numerarBlocos(documento);
  assert.equal(professor.numeros.get('fig1'), 'Figura 1');
  assert.equal(professor.numeros.get('fig2'), 'Figura 2');
  assert.equal(professor.rotulos.has('fig:b'), true);
});
