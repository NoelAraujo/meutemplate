// Estilo Vancouver ponta a ponta: documento -> chamada no texto e lista de
// referências, pelo MESMO caminho que o editor usa.
//
// O perfil decide o estilo (`estiloDeCitacao`); o resto do caminho é comum.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from './test-dom.mts';
instalarDomFalso();

const { montarCitacoes } = await import('./paginar/numeracao.ts');
const { html, analisar } = await import('./inline.ts');
const { estiloDeCitacao } = await import('./perfis/estilo-citacao.mts');

const TIPOS = { REFERENCIA: 'referencia', PARAGRAFO: 'paragrafo', CAPITULO: 'capitulo' };

/** Um documento com duas referências, citadas na ordem b depois a. */
const documento = () => ({
  estilo: { id: 'tese-unifesp', versao: 1 },
  blocks: [
    { tipo: TIPOS.CAPITULO, id: 'c1', dados: { titulo: 'Introdução' } },
    { tipo: TIPOS.PARAGRAFO, id: 'p1', dados: { texto: 'Primeiro \\cite{chaveB}. Depois \\cite{chaveA}.' } },
    { tipo: TIPOS.REFERENCIA, id: 'r1', dados: { chave: 'chaveA', autor: 'Silva, Ana', titulo: 'Estudo A', ano: '2020', detalhes: 'São Paulo' } },
    { tipo: TIPOS.REFERENCIA, id: 'r2', dados: { chave: 'chaveB', autor: 'Souza, João', titulo: 'Estudo B', ano: '2019', detalhes: 'Rio de Janeiro' } },
  ],
});

const renderDoParagrafo = (doc, citacoes, numerosCitacao, estiloCitacao) => {
  const { pedacos } = analisar(doc.blocks.find((b) => b.id === 'p1').dados.texto, { prox: 1 }, { prox: 0 });
  return html(pedacos, { origem: null, literal: false, citacoes, numerosCitacao, estiloCitacao, rotulos: null });
};

test('o perfil escolhe o estilo: a UNIFESP é o Vancouver; a USP é o ABNT numerado', () => {
  assert.equal(estiloDeCitacao('tese-unifesp'), 'numerico');
  // A USP também é numérica, mas com a entrada ABNT — o detalhe é do
  // `citacao-usp-numerica.test.mjs`, e o valor fica aqui para o mapa de estilos
  // não ficar pela metade.
  assert.equal(estiloDeCitacao('usp-ifsc'), 'numerico-abnt');
  assert.equal(estiloDeCitacao('usp-ifsc-en'), 'numerico-abnt');
  for (const perfil of ['tg-ita', 'tcc-unip', 'tese-ita', 'artbook', undefined]) {
    assert.equal(estiloDeCitacao(perfil), 'autor-data', String(perfil));
  }
});

test('numérico: a chamada é o número, na ordem de citação', () => {
  const doc = documento();
  const { citacoes, numerosCitacao } = montarCitacoes(doc, 'numerico');
  assert.equal(numerosCitacao.get('chaveB'), 1);
  assert.equal(numerosCitacao.get('chaveA'), 2);
  const saida = renderDoParagrafo(doc, citacoes, numerosCitacao, 'numerico');
  assert.match(saida, />\(1\)<\/span>/);
  assert.match(saida, />\(2\)<\/span>/);
  assert.equal(/Silva|Souza/.test(saida), false, 'o nome do autor não aparece no estilo numérico');
});

test('autor-data continua igual: o nome e o ano aparecem', () => {
  const doc = documento();
  const { citacoes, numerosCitacao } = montarCitacoes(doc, 'autor-data');
  // O mapa de números existe nos dois estilos (sai da ordem de citação), mas só
  // o estilo numérico o consome; no autor-data a chamada continua com o nome.
  assert.equal(numerosCitacao.get('chaveB'), 1);
  assert.equal(numerosCitacao.get('chaveA'), 2);
  const saida = renderDoParagrafo(doc, citacoes, numerosCitacao, 'autor-data');
  assert.match(saida, /\(Souza, 2019\)/);
  assert.match(saida, /\(Silva, 2020\)/);
});

test('numérico: a lista de referências sai na ORDEM DE CITAÇÃO (norma 5.3)', () => {
  const doc = documento();
  const { refsCitadas } = montarCitacoes(doc, 'numerico');
  assert.deepEqual(refsCitadas.map((r) => r.chave), ['chaveB', 'chaveA']);
});

test('autor-data: a lista continua alfabética por sobrenome', () => {
  const doc = documento();
  const { refsCitadas } = montarCitacoes(doc, 'autor-data');
  assert.deepEqual(refsCitadas.map((r) => r.chave), ['chaveA', 'chaveB']);
});

test('pontuado: paginar() monta a página de Referências numerada e na ordem', async () => {
  const { paginar } = await import('./paginar.ts');
  const { blocks } = await import('./blocks/registry.ts');
  const doc = {
    ...documento(),
    nocite: false,
    blocks: [
      { id: 'c1', tipo: 'capitulo', dados: { titulo: 'Introdução' } },
      { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Primeiro \\cite{chaveB}. Depois \\cite{chaveA}.' } },
      { id: 'r1', tipo: 'referencia', dados: { chave: 'chaveA', autor: 'Silva, Ana', titulo: 'Estudo A', ano: '2020', detalhes: 'São Paulo' } },
      { id: 'r2', tipo: 'referencia', dados: { chave: 'chaveB', autor: 'Souza, João', titulo: 'Estudo B', ano: '2019', detalhes: 'Rio de Janeiro' } },
    ],
  };
  const r = paginar(doc, blocks, { composicao: 'uma-coluna' });
  const texto = r.paginas
    .flatMap((p) => p.texto?.itens || [])
    .map((i) => i.f.html).join('\n');
  // A chamada no corpo é numérica.
  assert.match(texto, /data-cite="chaveB" contenteditable="false">\(1\)</);
  assert.match(texto, /data-cite="chaveA" contenteditable="false">\(2\)</);
  // A lista sai numerada, e "1." é a obra citada PRIMEIRO (chaveB).
  const referencias = r.paginas
    .filter((p) => p.capitulo?.includes('Referências'))
    .flatMap((p) => p.texto.itens.map((i) => i.f.html));
  assert.match(referencias[0], />1\. Souza J\. Estudo B/);
  assert.match(referencias[1], />2\. Silva A\. Estudo A/);
});
