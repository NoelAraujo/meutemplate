// A USP IFSC usa o sistema NUMÉRICO da ABNT (`abntex2-num-USPSC`), e não o
// autor-data do ITA/UNIP nem o Vancouver da UNIFESP.
//
// MEDIDO no exemplo oficial que a biblioteca publica
// (`testes/mockup-tcc/Tese_USP_IFSC/ifsc-pdf/USPSC-modelo-IFSCp-MFTEp.pdf`,
// p.39): a lista de referências sai "1 ASSOCIAÇÃO BRASILEIRA DE NORMAS
// TÉCNICAS. NBR 14724: …" — numerada na ordem de citação e com a ENTRADA no
// formato ABNT, não no NLM.
//
// O que este arquivo trava é a parte que se perde fácil: os DOIS sistemas
// numéricos mostram número na chamada, e só a entrada da lista difere. Sem a
// distinção, a USP herdava a entrada Vancouver da UNIFESP — que é de outra
// norma e de outra instituição.
import { instalarDomFalso } from './test-dom.mts';
instalarDomFalso();

import test from 'node:test';
import assert from 'node:assert/strict';

const { estiloDeCitacao, chamadaEhNumerica, entradaEhVancouver } = await import('./perfis/estilo-citacao.mts');
const { linhaDaReferencia } = await import('./paginar/capitulos.ts');
const { montarCitacoes } = await import('./paginar/numeracao.ts');
const { html, analisar } = await import('./inline.ts');

/** Uma referência mínima, sem BibTeX: o caminho que os campos digitados usam. */
const referencia = {
  chave: 'silva2020',
  autor: 'Silva, Ana',
  titulo: 'Obra consultada',
  ano: '2020',
  detalhes: 'São Paulo: Editora Exemplo',
};

test('cada perfil declara o seu sistema de chamada', () => {
  assert.equal(estiloDeCitacao('tese-unifesp'), 'numerico', 'UNIFESP: numérico NLM/Vancouver');
  assert.equal(estiloDeCitacao('usp-ifsc'), 'numerico-abnt', 'USP (português): numérico ABNT');
  assert.equal(estiloDeCitacao('usp-ifsc-en'), 'numerico-abnt', 'USP (inglês): numérico ABNT');
  for (const perfil of ['tg-ita', 'tcc-unip', 'tese-ita', 'artbook', undefined]) {
    assert.equal(estiloDeCitacao(perfil), 'autor-data', String(perfil));
  }
  // As duas perguntas são SEPARADAS: quem decide a chamada não é quem decide a
  // entrada da lista.
  for (const estilo of ['numerico', 'numerico-abnt']) {
    assert.equal(chamadaEhNumerica(estilo), true, estilo);
  }
  assert.equal(entradaEhVancouver('numerico'), true, 'só a UNIFESP usa a entrada NLM');
  assert.equal(entradaEhVancouver('numerico-abnt'), false, 'a USP numera, mas continua ABNT');
  assert.equal(entradaEhVancouver('autor-data'), false);
});

test('a entrada da lista: ABNT sem número, ABNT numerada e NLM', () => {
  const abnt = linhaDaReferencia(referencia, 1, 'autor-data');
  const usp = linhaDaReferencia(referencia, 1, 'numerico-abnt');
  const unifesp = linhaDaReferencia(referencia, 1, 'numerico');

  // ABNT: autor com vírgula, título em negrito, ponto depois de cada parte.
  assert.match(abnt, /^Silva, Ana\. \*\*Obra consultada\*\*\./, abnt);
  assert.doesNotMatch(abnt, /^1/, 'o autor-data não numera a lista');

  // USP: a MESMA entrada ABNT, com o número na frente e SEM o ponto depois dele.
  assert.equal(usp, `1 ${abnt}`, 'a USP só acrescenta o número à entrada ABNT');

  // UNIFESP/Vancouver: autor abreviado sem vírgula e o número com ponto.
  assert.match(unifesp, /^1\. Silva A\./, unifesp);
  assert.notEqual(unifesp, usp);
});

test('a chamada no texto da USP é o número, como no Vancouver', () => {
  const doc = {
    estilo: { id: 'usp-ifsc', versao: 1 },
    blocks: [
      { tipo: 'paragrafo', id: 'p1', dados: { texto: 'Primeiro \\cite{silva2020}.' } },
      { tipo: 'referencia', id: 'r1', dados: referencia },
    ],
  };
  const { citacoes, numerosCitacao } = montarCitacoes(doc, 'numerico-abnt');
  assert.equal(numerosCitacao.get('silva2020'), 1);
  const { pedacos } = analisar('Primeiro \\cite{silva2020}.', { prox: 1 }, { prox: 0 });
  const saida = html(pedacos, {
    origem: null, literal: false, citacoes, numerosCitacao, estiloCitacao: 'numerico-abnt', rotulos: null,
  });
  assert.match(saida, />\(1\)<\/span>/, saida);
  assert.equal(/Silva/.test(saida), false, 'no sistema numérico o nome do autor não aparece na chamada');
});
