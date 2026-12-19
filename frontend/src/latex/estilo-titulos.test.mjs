import assert from 'node:assert/strict';
import test from 'node:test';
import { gerarCss } from './estilo.mts';
import { medirTitulos } from './estilo-titulos.mts';

const PAGINA = { corpo: 10, entrelinha: 14, 'm-topo': 72 };
const titulo = (tipo, texto, extra = {}) => ({ id: `t-${texto}`, tipo, dados: { titulo: texto, ...extra } });
let n = 0;
const linha = (pagina, y, size, texto, extra = {}) => ({
  id: `l${n++}`, tipo: 'paragrafo', dados: { texto, posLatex: { pagina, x: 72, y, size, font: 'cmr10', ...extra } },
});
const PAGELLA = '"name:TeX Gyre Pagella/I:mode=base;script=latn;+tlig;"';

test('o estilo do título sai da página, e não do índice', () => {
  const estilo = medirTitulos([titulo('capitulo', 'Introdução'), titulo('secao', 'Contexto')], [
    linha(0, 100, 10, 'Introdução'), linha(0, 120, 10, 'Contexto'),
    linha(1, 165, 20, 'Introdução', { font: PAGELLA, italico: true, color: '8B0000' }),
    linha(1, 240, 10, 'Primeiro parágrafo do capítulo.'),
    linha(1, 300, 12, 'Contexto', { font: '[lmroman12-bold]:+tlig;' }),
    linha(1, 320, 10, 'Outro parágrafo.'),
  ], PAGINA);
  assert.equal(estilo.medidas.capitulo, 20);
  assert.equal(estilo.fontes.capitulo, 'TeX Gyre Pagella,m,it');
  assert.equal(estilo.cores.capitulo, '8B0000');
  assert.equal(estilo.fontes.secao, 'lmroman12-bold,b,n');
  assert.ok(estilo.medidas['capitulo-antes'] > 60 && estilo.medidas['abaixo-capitulo'] > 40);
});

test('o número só some quando a classe não o imprime', () => {
  const blocos = [titulo('capitulo', 'Métodos'), titulo('secao', 'Amostra'), titulo('subsecao', 'Coleta')];
  const { semNumero } = medirTitulos(blocos, [
    linha(0, 100, 20, 'Capítulo 1'), linha(0, 140, 24, 'Métodos'),
    linha(0, 200, 14, '1.1 Amostra'),
    linha(0, 260, 12, 'Coleta', { italico: true }),
    linha(0, 280, 10, 'Texto corrido.'),
  ], PAGINA);
  assert.deepEqual(semNumero, ['subsecao']);
});

test('título que corre no parágrafo não dita estilo', () => {
  const { medidas } = medirTitulos([titulo('subsubsecao', 'Nota')], [linha(0, 100, 10, 'Nota do autor.')], PAGINA);
  assert.deepEqual(medidas, {});
});

test('a fonte informada pelo LuaTeX é reconhecida no CSS', () => {
  const css = gerarCss({ medidas: { corpo: 10 }, cores: {}, semNumero: ['secao'], fontes: {
    corpo: 'TeXGyrePagella(0),m,n', capitulo: 'TeX Gyre Heros,b,n', secao: 'lmroman10-bold,b,n', nota: 'ptm,m,n',
  } });
  assert.match(css, /\.papel \{\n {2}font-family: "TeX Gyre Pagella"/u);
  assert.match(css, /\.capitulo \{\n {2}font-family: "TeX Gyre Heros"/u);
  assert.match(css, /\.secao \{\n {2}font-family: "MT Roman"/u);
  assert.match(css, /\.coluna-nota \{\n {2}font-family: "Liberation Serif"/u);
  assert.match(css, /\.secao \.num \{\n {2}display: none;/u);
});

test('seção no meio da página não ganha o vão de abertura de capítulo', () => {
  const { medidas } = medirTitulos([titulo('capitulo', 'Introdução'), titulo('capitulo', 'Métodos')], [
    linha(0, 177, 17, 'Um artigo simples'), linha(0, 272, 14, '1 Introdução'), linha(0, 294, 10, 'Texto da introdução.'),
    linha(0, 400, 14, '2 Métodos'), linha(0, 422, 10, 'Fim do texto.'),
  ], PAGINA);
  assert.equal(medidas.capitulo, 14);
  assert.equal(medidas['capitulo-antes'], undefined);
});

test('peso e forma saem também do nome clássico da fonte', () => {
  const fonteDe = (font) => medirTitulos([titulo('secao', 'Alvo')], [linha(0, 100, 14, 'Alvo', { font })], PAGINA).fontes.secao;
  assert.equal(fonteDe('ptmb8t'), 'ptmb8t,b,n');
  assert.equal(fonteDe('ptmri8t'), 'ptmri8t,m,it');
  assert.equal(fonteDe('ptmr8t'), 'ptmr8t,m,n');
  assert.equal(fonteDe('cmr17'), 'cmr17,m,n');
  assert.equal(fonteDe('phvb8t'), 'phvb8t,b,n');
});

test('a parte tem estilo, rótulo e alinhamento próprios, sem mudar o capítulo', () => {
  const estilo = medirTitulos([titulo('capitulo', 'The First Part', { parte: 'Parte' }), titulo('capitulo', 'Design')], [
    linha(0, 284.4, 20.66, 'Part I', { font: PAGELLA.replace('/I', '/B'), caixa: [72, 380, 'c', 29] }),
    linha(0, 340.2, 23.91, 'The First Part', { font: PAGELLA.replace('/I', '/B'), caixa: [72, 380, 'c', 35] }),
    linha(1, 165, 20, 'Design', { font: PAGELLA }), linha(1, 240, 10, 'Texto.'),
  ], { ...PAGINA, 'm-lat': 72, 'mancha-w': 478 });
  assert.equal(estilo.medidas['parte-direita'], 170);
  assert.equal(estilo.palavraDaParte, 'Part');
  assert.deepEqual([estilo.medidas.parte, estilo.medidas['rotulo-parte'], estilo.medidas.capitulo], [23.91, 20.66, 20]);
  assert.equal(estilo.fontes.parte, 'TeX Gyre Pagella,b,n');
  assert.equal(estilo.fontes.capitulo, 'TeX Gyre Pagella,m,it');
  assert.ok(estilo.medidas['parte-antes'] > 150 && estilo.medidas['rotulo-parte-depois'] > 10);
  const css = gerarCss({ ...estilo, medidas: estilo.medidas });
  assert.match(css, /\.parte \{\n {2}padding-top: var\(--parte-antes\);\n {2}padding-right: var\(--parte-direita\);\n {2}text-align: center;/u);
  assert.ok(css.indexOf('.capitulo {') < css.indexOf('.parte {'));
});

test('parte que a classe imprime sem rótulo esconde o rótulo', () => {
  const estilo = medirTitulos([titulo('capitulo', 'Primeira', { parte: 'Part' })], [linha(0, 300, 24, 'Primeira')], PAGINA);
  assert.deepEqual(estilo.semNumero, ['parte']);
  assert.match(gerarCss(estilo), /\.rotulo-parte \{\n {2}display: none;/u);
});
