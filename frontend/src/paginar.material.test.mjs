// filepath: web/src/paginar.material.test.mjs
// A folha de exercícios do Artbook: com "somente exercícios" ligado, o texto
// corrido sai e cada GRUPO vira a unidade de composição. Com duas colunas, os
// grupos alternam entre a coluna de texto e a de notas — e um grupo nunca é
// partido entre as duas (é o exercício inteiro que se move).

import { instalarDomFalso } from './test-dom.mts';

const MEDIDAS_DO_LIVRO = {
  '--papel-w': '176mm',
  '--papel-h': '240mm',
  '--mancha-w': '136mm',
  '--mancha-h': '196mm',
  '--col-nota': '38.76mm',
  '--col-texto': '90.44mm',
  '--entrelinha': '12.24pt',
  '--nota-ent': '8.74pt',
  '--abaixo-capitulo': '11.5pt',
};

instalarDomFalso(MEDIDAS_DO_LIVRO);

import test from 'node:test';
import assert from 'node:assert/strict';

const { paginar } = await import('./paginar.ts');
const { blocks } = await import('./blocks/registry.ts');
const { gerarTeX } = await import('./exportar.ts');

const capitulo = { id: 'cap', tipo: 'capitulo', dados: { numero: '', prefixo: '', titulo: 'Aula' } };
const paragrafo = (id, texto, extra = {}) => ({ id, tipo: 'paragrafo', dados: { texto, ...extra } });

const documento = (material) => ({
  estilo: { id: 'artbook', versao: 1 },
  metadadosAcademicos: { material },
  blocks: [
    capitulo,
    paragrafo('g1a', 'Enunciado do primeiro exercício.', { _grupo: 'g1', _papel: 'enunciado' }),
    paragrafo('g1b', 'Resolução do primeiro exercício.', { _grupo: 'g1', _papel: 'resolucao' }),
    paragrafo('corrido', 'Texto corrido que não é exercício.'),
    paragrafo('g2a', 'Enunciado do segundo exercício.', { _grupo: 'g2', _papel: 'enunciado' }),
    paragrafo('g2b', 'Resolução do segundo exercício.', { _grupo: 'g2', _papel: 'resolucao' }),
  ],
});

/**
 * IDs de bloco desenhados em cada coluna de todas as folhas.
 * Cada item da coluna é `{ f, gap }`: a fatia (`f`) carrega o HTML do bloco.
 */
function colunas(paginas) {
  const ids = (itens) => itens.flatMap((item) => [...String(item?.f?.html ?? '')
    .matchAll(/data-id="([^"]+)"/gu)].map((achado) => achado[1]));
  return {
    texto: paginas.flatMap((pagina) => ids(pagina.texto?.itens ?? [])),
    nota: paginas.flatMap((pagina) => ids(pagina.nota?.itens ?? [])),
  };
}

test('sem o recorte, todo o material entra na folha', () => {
  const { paginas } = paginar(documento({ versao: 'professor' }), blocks);
  const { texto, nota } = colunas(paginas);
  const todos = [...texto, ...nota];
  for (const id of ['g1a', 'g1b', 'corrido', 'g2a', 'g2b']) assert.ok(todos.includes(id), id);
});

test('somente exercícios tira o texto corrido e mantém os grupos', () => {
  const { paginas } = paginar(documento({ somenteExercicios: true, layout: 'uma-coluna' }), blocks);
  const { texto, nota } = colunas(paginas);
  const todos = [...texto, ...nota];
  assert.ok(!todos.includes('corrido'), 'o texto corrido não sai na folha de exercícios');
  for (const id of ['g1a', 'g1b', 'g2a', 'g2b']) assert.ok(todos.includes(id), id);
});

test('somente texto principal mantém o texto e oculta todos os exercícios', () => {
  const { paginas } = paginar(documento({ somenteTextoPrincipal: true }), blocks);
  const todos = [...colunas(paginas).texto, ...colunas(paginas).nota];
  assert.ok(todos.includes('corrido'));
  for (const id of ['g1a', 'g1b', 'g2a', 'g2b']) assert.ok(!todos.includes(id), id);
});

test('exercício marcado com página própria começa e termina em sua folha', () => {
  const doc = documento({ grupos: { g1: { paginaPropria: true } } });
  const { paginas } = paginar(doc, blocks);
  const paginaDe = (id) => paginas.findIndex((pagina) => colunas([pagina]).texto.includes(id));
  assert.ok(paginaDe('g1a') >= 0);
  assert.equal(paginaDe('g1a'), paginaDe('g1b'));
  assert.notEqual(paginaDe('g1a'), paginaDe('corrido'));
  const tex = gerarTeX(doc, new Map());
  assert.ok((tex.match(/\\clearpage/gu) || []).length >= 2,
    'o LaTeX abre e fecha a folha dedicada ao exercício');
  assert.ok(tex.indexOf('\\clearpage') < tex.indexOf('Enunciado do primeiro exercício.')
    && tex.lastIndexOf('\\clearpage') > tex.indexOf('Enunciado do primeiro exercício.'),
  'a quebra envolve o exercício');
});

test('duas colunas: o texto corre pela coluna da esquerda antes de usar a direita', () => {
  const { paginas } = paginar(documento({ somenteExercicios: true, layout: 'duas-colunas' }), blocks);
  const { texto, nota } = colunas(paginas);
  // Dois exercícios curtos cabem na primeira coluna, na ordem do projeto.
  assert.ok(texto.indexOf('g1a') >= 0 && texto.indexOf('g1a') < texto.indexOf('g2a'));
  assert.equal(nota.length, 0, 'a direita só recebe o que não coube na esquerda');
});

test('duas colunas: a coluna escolhida à mão desliga o fluxo e vale para o grupo', () => {
  const doc = documento({ somenteExercicios: true, layout: 'duas-colunas' });
  doc.blocks.find((b) => b.id === 'g2a').coluna = 'nota';
  const { texto, nota } = colunas(paginar(doc, blocks).paginas);
  const colunaDe = (id) => (texto.includes(id) ? 'texto' : nota.includes(id) ? 'nota' : null);
  assert.equal(colunaDe('g2a'), 'nota');
  assert.equal(colunaDe('g2b'), 'nota', 'o grupo inteiro acompanha a escolha');
  assert.equal(colunaDe('g1a'), colunaDe('g1b'));
});

test('a versão do aluno omite a resolução antes de compor', () => {
  const { paginas } = paginar(documento({ versao: 'aluno' }), blocks);
  const { texto, nota } = colunas(paginas);
  const todos = [...texto, ...nota];
  assert.ok(todos.includes('g1a'));
  assert.ok(!todos.includes('g1b'), 'a resolução não sai na versão do aluno');
  assert.ok(todos.includes('corrido'), 'o texto corrido continua na versão do aluno');
});
