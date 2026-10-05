import test from 'node:test';
import assert from 'node:assert/strict';
import { RE_CITACAO, chavesCitadas } from '../bibliografia.ts';
import { citacoes } from './citacoes.mts';

const paragrafo = (texto) => ({ tipo: 'paragrafo', dados: { texto } });
const referencia = (chave, dados = {}) => ({
  tipo: 'referencia',
  dados: { chave, autor: 'SILVA, Ana', ano: '2020', titulo: 'Pesquisa', ...dados },
});
const contexto = (...chavesDeReferencia) => ({ chavesDeReferencia });

test('citação com referência existente não gera aviso', () => {
  assert.deepEqual(citacoes([paragrafo('Como mostra \\cite{silva2020}.')], contexto('silva2020')), []);
});

test('citação sem referência gera C1 com chave e posição', () => {
  assert.deepEqual(citacoes([paragrafo('Como mostra \\cite{inventada2023}.')], contexto()), [
    {
      codigo: 'C1',
      posicao: 1,
      chave: 'inventada2023',
      mensagem: 'A citação "inventada2023" não tem uma obra correspondente nas referências.',
      paraIA: 'A chave de citação "inventada2023" não existe nas referências do documento nem na resposta. Remova a citação ou inclua a referência correta.',
    },
  ]);
});

test('citeonline usa a mesma detecção de chaves', () => {
  const avisos = citacoes([paragrafo('Segundo \\citeonline{x}.')], contexto());
  assert.deepEqual(avisos.map(({ codigo, chave }) => [codigo, chave]), [['C1', 'x']]);
});

test('citação múltipla avisa somente as chaves ausentes', () => {
  const avisos = citacoes([paragrafo('\\cite{a,b}')], contexto('a'));
  assert.deepEqual(avisos.map(({ codigo, chave }) => [codigo, chave]), [['C1', 'b']]);
});

test('referência nova citada na mesma resposta gera C2, não C1', () => {
  const avisos = citacoes([
    paragrafo('O estudo confirma o resultado \\cite{nova2025}.'),
    referencia('nova2025', { autor: 'SOUZA, Lia', ano: '2025', titulo: 'Estudo novo' }),
  ], contexto());
  assert.deepEqual(avisos.map(({ codigo, chave }) => [codigo, chave]), [['C2', 'nova2025']]);
  assert.match(avisos[0].mensagem, /SOUZA, Lia, 2025, Estudo novo/);
});

test('referência existente que volta na resposta não gera C2', () => {
  assert.deepEqual(citacoes([referencia('silva2020')], contexto('silva2020')), []);
});

test('citacoes reconhece as mesmas chaves da regex compartilhada', () => {
  const amostra = '\\cite{a,b} e \\citeonline{c}; repetir \\cite{a}.';
  const regex = new RegExp(RE_CITACAO.source, 'g');
  const lidasPelaRegex = [...amostra.matchAll(regex)]
    .flatMap(([, , chaves]) => chaves.split(',').map((chave) => chave.trim()))
    .filter(Boolean);
  assert.deepEqual(chavesCitadas([amostra]), ['a', 'b', 'c']);

  const avisos = citacoes([paragrafo(amostra)], contexto('a'));
  assert.deepEqual(avisos.map(({ chave }) => chave), lidasPelaRegex.filter((chave) => chave !== 'a').filter((chave, i, todos) => todos.indexOf(chave) === i));
});
