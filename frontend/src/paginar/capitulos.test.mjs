// Caracterização do orquestrador montarCapitulos: cabeçalho do capítulo,
// agrupamento em texto/nota, transferência de nota reposicionada e página de
// Referências. Usa um registry falso para não depender do HTML dos blocos.
import test from 'node:test';
import assert from 'node:assert/strict';

const { instalarDomFalso } = await import('../test-dom.mts');
instalarDomFalso();

const { montarCapitulos } = await import('./capitulos.ts');

const fatia = (id, html, extra = {}) => ({ id, html, notas: [], fatiar: null, ...extra });

const registry = {
  capitulo: {
    fatias: (b) => [fatia(b.id, `<header id="${b.id}">${b.dados.titulo}</header>`)],
  },
  paragrafo: {
    fatias: (b) => [fatia(b.id, `<p id="${b.id}">${b.dados.texto}</p>`)],
  },
  'nota-lateral': {
    fatias: (b) => [fatia(b.id, '<aside>nota</aside>', { blocoLateral: 'p1' })],
  },
};

const contexto = (doc, extra = {}) => ({
  doc,
  registry,
  ctx: { numeros: new Map([['c1', '1'], ['c2', '2']]) },
  contadorNotas: { prox: 1 },
  refsCitadas: [],
  citacoes: new Map(),
  numerosCitacao: new Map(),
  estiloCitacao: 'autor-data',
  rotulos: new Map(),
  ...extra,
});

test('montarCapitulos agrupa capítulos, colunas e transfere nota reposicionada', () => {
  const doc = {
    estilo: { id: 'artbook', versao: 1 },
    literal: false,
    blocks: [
      { id: 'c1', tipo: 'capitulo', dados: { titulo: 'Introdução' } },
      { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Oi' } },
      { id: 'c2', tipo: 'capitulo', dados: { titulo: 'Métodos' } },
      { id: 'n1', tipo: 'nota-lateral', dados: {}, coluna: 'nota' },
    ],
  };
  const capitulos = montarCapitulos(contexto(doc));
  assert.equal(capitulos.length, 2);
  assert.equal(capitulos[0].cabecalho.id, 'c1');
  assert.equal(capitulos[0].cabecalho.tituloSecao, 'Introdução');
  assert.match(capitulos[0].cabecalho.html, /<header id="c1">Introdução<\/header>/);
  assert.deepEqual(capitulos[0].texto.map((f) => f.id), ['p1']);
  assert.deepEqual(capitulos[0].nota.map((f) => f.id), ['n1'],
    'a nota nasceu no capítulo 2, mas aponta para p1 no capítulo 1');
  assert.equal(capitulos[1].cabecalho.id, 'c2');
  assert.deepEqual(capitulos[1].nota, []);
  assert.deepEqual(capitulos[1].texto, []);
});

test('montarCapitulos acrescenta a página de Referências quando há citações', () => {
  const doc = {
    estilo: { id: 'artbook', versao: 1 },
    literal: false,
    blocks: [
      { id: 'c1', tipo: 'capitulo', dados: { titulo: 'Introdução' } },
      { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Oi' } },
    ],
  };
  const refsCitadas = [{
    id: 'r1', chave: 'silva2020', autor: 'Silva, Ana', titulo: 'Obra consultada',
    ano: '2020', detalhes: 'São Paulo: Editora Exemplo',
  }];
  const capitulos = montarCapitulos(contexto(doc, { refsCitadas }));
  assert.equal(capitulos.length, 2);
  const referencias = capitulos[1];
  assert.equal(referencias.cabecalho.id, '__referencias');
  assert.match(referencias.cabecalho.html, /capitulo-referencias/);
  assert.equal(referencias.texto.length, 1);
  assert.match(referencias.texto[0].html, /Silva, Ana/);

  const semRefs = montarCapitulos(contexto(doc));
  assert.equal(semRefs.length, 1, 'sem citação e fora dos acadêmicos, não há Referências');
});
