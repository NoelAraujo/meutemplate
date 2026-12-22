import test from 'node:test';
import assert from 'node:assert/strict';
import { analisarSiglas, siglasSemDefinicao, gerarListaSiglas, expansaoCombina, SIGLAS_COMUNS } from './siglas.mts';

const doc = (...textos) => textos.map((texto, i) => ({ id: `p${i}`, tipo: 'paragrafo', dados: { texto } }));
const def = (texto, sigla) => analisarSiglas(doc(texto)).find((s) => s.sigla === sigla)?.definicao ?? null;

test('alinhamento: iniciais, conectivos, hífen e letras extras', () => {
  const ok = (e, s) => assert.equal(expansaoCombina(e, s), true, `${e} → ${s}`);
  const no = (e, s) => assert.equal(expansaoCombina(e, s), false, `${e} → ${s}`);
  ok('Greedy Randomized Adaptive Search Procedure', 'GRASP');
  ok('Análise de Cluster Principal', 'ACP');
  ok('Rádio Frequência', 'RF');
  ok('Global Positioning System', 'GPS');
  ok('Support Vector Machine', 'SVM');
  ok('Redes Neurais Convolucionais', 'RNC');
  ok('Comma-Separated Values', 'CSV');
  ok('Pesquisa e Desenvolvimento', 'P&D');
  ok('Universidade de São Paulo', 'USP');
  ok('Radio Detection And Ranging', 'RADAR');
  no('por meio da Análise de Componentes Principais', 'PCA');
  no('detalhado na Seção', 'GRASP');
  no('Principais', 'PCA'); // letras extras demais para "explicar" a sigla
  no('Rede Neural', 'RNC'); // letra C sem explicação
  no('Rede Neural Convolucional Profunda', 'RNC'); // palavra sobrando
});

test('os dois erros reais: "SIGLA (detalhado na Seção)" e "por meio da … (SIGLA)"', () => {
  const t = 'A busca usa GRASP (detalhado na Seção 3). Isso é feito por meio da Análise de Componentes Principais (PCA) nos dados.';
  const s = analisarSiglas(doc(t));
  const por = Object.fromEntries(s.map((x) => [x.sigla, x]));
  assert.equal(por.GRASP.definicao, null);
  assert.equal(por.GRASP.semDefinicao, true);
  assert.equal(por.PCA.definicao, 'Análise de Componentes Principais');
  assert.equal(por.PCA.semDefinicao, false);
  assert.equal(gerarListaSiglas(s), 'PCA — Análise de Componentes Principais');
  assert.equal(gerarListaSiglas([{ sigla: 'RNC', definicao: 'rede neural convolucional' }]), 'RNC — Rede neural convolucional');
  assert.equal(gerarListaSiglas([{ sigla: 'RNC', definicao: 'rede' }], { RNC: 'minha rede' }), 'RNC — minha rede');
});

test('direções: Expansão (SIGLA), SIGLA (Expansão), vírgula, travessão, dois-pontos, significa', () => {
  assert.equal(def('Usamos a Greedy Randomized Adaptive Search Procedure (GRASP) aqui.', 'GRASP'), 'Greedy Randomized Adaptive Search Procedure');
  assert.equal(def('O GRASP (Greedy Randomized Adaptive Search Procedure) é heurístico.', 'GRASP'), 'Greedy Randomized Adaptive Search Procedure');
  assert.equal(def('O sinal de Rádio Frequência, RF, é filtrado.', 'RF'), 'Rádio Frequência');
  assert.equal(def('O módulo de Rádio Frequência — RF — é filtrado.', 'RF'), 'Rádio Frequência');
  assert.equal(def('Termos: RNC: Redes Neurais Convolucionais.', 'RNC'), 'Redes Neurais Convolucionais');
  assert.equal(def('A sigla XYZ significa Xenon Yield Zone e aparece muito.', 'XYZ'), 'Xenon Yield Zone');
  assert.equal(def('SVM stands for Support Vector Machine in this text.', 'SVM'), 'Support Vector Machine');
  assert.equal(def('Usamos a rede neural convolucional (RNC) aqui.', 'RNC'), 'rede neural convolucional');
});

test('referências entre parênteses nunca são definição', () => {
  for (const t of ['O GRASP (ver Figura 2) foi usado.', 'O GRASP (Tabela 1) foi usado.', 'O GRASP (Seção 3) e GRASP (detalhado na Seção 3).']) {
    assert.equal(def(t, 'GRASP'), null, t);
  }
});

test('várias definições: vale a que casa; 1ª ocorrência define → semDefinicao false', () => {
  const s = analisarSiglas(doc('Um MLP (mostrado na Figura) e depois o Multi-Layer Perceptron (MLP) completo.'));
  assert.equal(s[0].definicao, 'Multi-Layer Perceptron');
  assert.equal(s[0].semDefinicao, true); // usada antes da definição
  const s2 = analisarSiglas(doc('O Multi-Layer Perceptron (MLP) é um modelo.', 'O MLP aprende.'));
  assert.equal(s2[0].semDefinicao, false);
  assert.equal(s2[0].ocorrencias, 2);
});

test('fallback para dicionário e opção conhecidas; sem nada → null', () => {
  const s = analisarSiglas(doc('O FFT roda no DSP e no XQZ.'), { conhecidas: { XQZ: 'Xis Qu Zê' } });
  const por = Object.fromEntries(s.map((x) => [x.sigla, x]));
  assert.equal(por.FFT.definicao, SIGLAS_COMUNS.FFT);
  assert.equal(por.XQZ.definicao, 'Xis Qu Zê');
  assert.equal(analisarSiglas(doc('O QWE roda.'))[0].definicao, null);
  assert.deepEqual(siglasSemDefinicao(doc('O QWE roda.')).map((x) => x.sigla), ['QWE']);
});

test('títulos em caixa alta e palavras comuns não são siglas', () => {
  const s = analisarSiglas([
    { tipo: 'paragrafo', dados: { texto: 'FUNDAMENTAÇÃO TEÓRICA DO TRABALHO. ATENÇÃO: INTRODUÇÃO, REVISÃO DA LITERATURA e CONCLUSÃO.' } },
    { tipo: 'capitulo', dados: { titulo: 'METODOLOGIA E RESULTADOS GERAIS' } },
  ]);
  assert.deepEqual(s, []);
});
