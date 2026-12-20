import test from 'node:test';
import assert from 'node:assert/strict';
import { analisarProjetoLatex } from './projeto.mts';
import { blocosDoProjeto } from './blocos.mts';
import { criarZip } from './fixtures/corpus.mjs';
import {
  CHAVE_SUMARIO_LATEX, derivarSumarioDasFolhas, entradasDoSumarioLatex,
  extrairSumarioLatex, mapearSumarioNasFolhas, normalizarTextoSumario, serializarSumarioLatex,
  semMetadadosDeImportacaoLatex, temFolhasPosicionaisLatex,
} from './sumario.mts';

const pos = (id, pagina, x, y, size, texto, extra = {}) => ({
  id,
  tipo: 'paragrafo',
  dados: { texto, posLatex: { pagina, x, y, size, ...extra } },
});

test('extrai títulos do parser para o metadado e ignora parágrafos', () => {
  const blocos = [
    { id: 'c1', tipo: 'capitulo', dados: { titulo: 'Introdução' } },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto.' } },
    { id: 's1', tipo: 'secao', dados: { titulo: 'Contexto', etiqueta: 'sec:contexto' } },
    { id: 'c2', tipo: 'capitulo', dados: { titulo: 'Método', semNumero: true } },
    { id: 'cap', tipo: 'capa', dados: { etiqueta: 'Livro', titulo: 'Título da Obra' } },
  ];
  const origens = { c1: { arquivo: 'main.tex', linha: 10 }, s1: { arquivo: 'main.tex', linha: 20 } };
  const entradas = extrairSumarioLatex(blocos, origens);
  assert.deepEqual(entradas.map((e) => [e.tipo, e.nivel, e.titulo]), [
    ['capitulo', 1, 'Introdução'],
    ['secao', 2, 'Contexto'],
    ['capitulo', 1, 'Método'],
    ['capa', 1, 'Título da Obra'],
  ]);
  assert.equal(entradas[1].etiqueta, 'sec:contexto');
  assert.deepEqual([entradas[0].arquivo, entradas[0].linha], ['main.tex', 10]);
  assert.equal(entradas[2].semNumero, true);

  // Ida e volta pelo metadado serializado.
  const lidas = entradasDoSumarioLatex({ [CHAVE_SUMARIO_LATEX]: serializarSumarioLatex(entradas) }, []);
  assert.deepEqual(lidas.map((e) => e.titulo), entradas.map((e) => e.titulo));
});

test('mapeia títulos para a página/bloco posicional, vencendo índice e cabeçalho corrido', () => {
  const blocos = [
    // Índice (corpo 10) com o mesmo texto e número de página: não pode vencer o título real.
    pos('toc1', 0, 80, 100, 10, 'Introdução'),
    pos('toc-num1', 0, 260, 100, 10, '2'),
    pos('toc2', 0, 80, 120, 10, 'Contexto'),
    // Títulos reais (20 e 12), com fragmentos do logotipo LaTeX na mesma linha.
    pos('cap1', 1, 72, 80, 20, 'Introdução'),
    pos('sec1', 1, 72, 200, 12, '1.2 Contexto'),
    pos('run', 2, 72, 40, 10, 'Introdução 2'),
    // Título quebrado em duas linhas.
    pos('cap2a', 2, 72, 80, 20, 'Um Título Que'),
    pos('cap2b', 2, 72, 102, 20, 'Quebra em Duas Linhas'),
    pos('sec2a', 2, 72, 200, 12, 'Tufte-LT'),
    pos('sec2b', 2, 160, 200, 12, 'X'),
  ];
  const entradas = [
    { id: 'e1', tipo: 'capitulo', nivel: 1, titulo: 'Introdução' },
    { id: 'e2', tipo: 'secao', nivel: 2, titulo: 'Contexto' },
    { id: 'e3', tipo: 'capitulo', nivel: 1, titulo: 'Um Título Que Quebra em Duas Linhas' },
    { id: 'e4', tipo: 'secao', nivel: 2, titulo: 'Tufte-LaTeX' },
  ];
  const mapeadas = mapearSumarioNasFolhas(entradas, blocos);
  assert.deepEqual(mapeadas.map((e) => [e.titulo, e.pagina, e.blocoId, e.numerado]), [
    ['Introdução', 1, 'cap1', false],
    ['Contexto', 1, 'sec1', true],
    ['Um Título Que Quebra em Duas Linhas', 2, 'cap2a', false],
    ['Tufte-LaTeX', 2, 'sec2a', false],
  ]);
  assert.equal(normalizarTextoSumario('Tufte-LaTeX'), normalizarTextoSumario('Tufte-LT X'));
  assert.equal(normalizarTextoSumario('Introdução'), normalizarTextoSumario('Introducao'));
});

test('fallback legado: deriva a estrutura das alturas do CSS sem confundir o corpo do texto', () => {
  const css = ':root { --corpo: 10pt; --capitulo: 18pt; --secao: 12pt; --subsecao: 11pt; }';
  const blocos = [
    pos('capa', 0, 72, 40, 30, 'Título da Capa'),
    pos('body0', 0, 72, 100, 10, 'Texto comum.'),
    pos('cap', 1, 72, 80, 18, '1 Introdução'),
    pos('sec', 1, 72, 200, 12, 'Contexto'),
    pos('sub', 1, 72, 300, 11, 'Detalhe'),
    pos('run', 2, 72, 40, 10, 'Introdução 2'),
    pos('body2', 2, 72, 100, 10, 'Mais texto comum.'),
  ];
  const derivadas = derivarSumarioDasFolhas(css, blocos);
  assert.deepEqual(derivadas.map((e) => [e.nivel, e.titulo, e.pagina, e.blocoId, e.numerado]), [
    [1, 'Introdução', 1, 'cap', true],
    [2, 'Contexto', 1, 'sec', false],
    [3, 'Detalhe', 1, 'sub', false],
  ]);
  // Um CSS cujos títulos têm o mesmo corpo do texto não vira sumário cheio de parágrafos.
  assert.deepEqual(derivarSumarioDasFolhas(':root { --corpo: 10pt; --capitulo: 10pt; --secao: 10pt; }', blocos), []);

  const metadados = { folhasLatex: '3', cssLatex: css };
  const legado = entradasDoSumarioLatex(metadados, blocos);
  assert.deepEqual(legado.map((e) => e.titulo), ['Introdução', 'Contexto', 'Detalhe']);
  // Sem folhas posicionais não há o que derivar do CSS.
  assert.deepEqual(entradasDoSumarioLatex({ cssLatex: css }, blocos), []);
});

test('só usa o Sumário posicional quando o documento ainda tem folhas posicionais', () => {
  const comPosicao = [pos('p1', 0, 72, 100, 10, 'Texto.')];
  const semPosicao = [{ id: 's1', tipo: 'secao', dados: { titulo: 'Nova seção' } }];
  assert.equal(temFolhasPosicionaisLatex({ folhasLatex: '3' }, comPosicao), true);
  assert.equal(temFolhasPosicionaisLatex({ folhasLatex: '3' }, semPosicao), false);
  assert.equal(temFolhasPosicionaisLatex({ folhasLatex: '0' }, comPosicao), false);
  assert.equal(temFolhasPosicionaisLatex({ folhasLatex: '501' }, comPosicao), false);
  assert.equal(temFolhasPosicionaisLatex({}, comPosicao), false);
});

test('um projeto novo não herda os metadados da importação anterior', () => {
  const antigos = {
    titulo: 'Texto acadêmico', autores: ['Autora'], material: { versao: 'aluno' },
    folhasLatex: '38', tracosLatex: '[]', sumarioLatex: '[]', cssLatex: ':root{}', importacaoLatex: { perfilCss: 'tufte' },
  };
  assert.deepEqual(semMetadadosDeImportacaoLatex(antigos), {
    titulo: 'Texto acadêmico', autores: ['Autora'], material: { versao: 'aluno' },
  });
  assert.equal(antigos.folhasLatex, '38');
  assert.deepEqual(semMetadadosDeImportacaoLatex(null), {});
});

test('a importação guarda a estrutura semântica no metadado do projeto', async () => {
  const zip = criarZip({
    'main.tex': '\\documentclass{book}\n\\begin{document}\n\\chapter{Introdução}\nTexto.\n\\section{Contexto}\nMais.\n\\end{document}\n',
  });
  const projeto = await analisarProjetoLatex(zip);
  let n = 0;
  const convertido = blocosDoProjeto(projeto, () => `id${n++}`);
  const entradas = JSON.parse(convertido.metadados[CHAVE_SUMARIO_LATEX]);
  assert.deepEqual(entradas.map((e) => [e.tipo, e.titulo]), [['capitulo', 'Introdução'], ['secao', 'Contexto']]);
  // O modo simplificado continua com os blocos de título de sempre.
  assert.ok(convertido.blocks.some((b) => b.tipo === 'capitulo' && b.dados.titulo === 'Introdução'));
});
