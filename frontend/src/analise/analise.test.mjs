import test from 'node:test';
import assert from 'node:assert/strict';
import { contarPalavrasResumo, analisarResumos } from './resumo.mts';
import { resumoPorCapitulo } from './capitulos.mts';
import { analisarSiglas, siglasSemDefinicao, gerarListaSiglas } from './siglas.mts';
import { simbolosDaEquacao, mapaDeSimbolos, conflitosDeSimbolos, gerarListaSimbolos } from './simbolos.mts';

const palavras = (n) => Array.from({ length: n }, (_, i) => `p${i}`).join(' ');

test('resumo: faixa 150–500', () => {
  assert.equal(contarPalavrasResumo('').status, 'vazio');
  assert.equal(contarPalavrasResumo(palavras(149)).status, 'abaixo');
  assert.equal(contarPalavrasResumo(palavras(150)).status, 'dentro');
  assert.equal(contarPalavrasResumo(palavras(500)).status, 'dentro');
  assert.equal(contarPalavrasResumo(palavras(501)).status, 'acima');
  const r = analisarResumos([{ id: 'a', tipo: 'pretextuais-ita', dados: { resumo: palavras(650), abstract: palavras(200) } }, { tipo: 'paragrafo', dados: { texto: 'x' } }]);
  assert.deepEqual(r.map((x) => [x.idioma, x.status]), [['resumo', 'acima'], ['abstract', 'dentro']]);
  assert.match(r[0].mensagem, /150 acima/);
});

test('resumo estruturado soma as partes', () => {
  const r = analisarResumos([{ tipo: 'x', dados: { resumoObjetivo: palavras(100), resumoMetodos: palavras(60) } }]);
  assert.equal(r[0].palavras, 160);
  assert.equal(r[0].status, 'dentro');
});

test('capítulos: palavras, páginas e percentuais', () => {
  const c = resumoPorCapitulo([
    { tipo: 'pretextuais-ita', dados: { resumo: palavras(300) } },
    { id: 'c1', tipo: 'capitulo', dados: { titulo: 'Revisão' } },
    { tipo: 'paragrafo', dados: { texto: palavras(700) } },
    { id: 'c2', tipo: 'capitulo', dados: { titulo: 'Métodos' } },
    { tipo: 'paragrafo', dados: { texto: palavras(300) } },
    { tipo: 'figura', dados: { legenda: '' } },
    { tipo: 'referencia', dados: {} },
    { tipo: 'paragrafo', dados: { texto: palavras(999) } },
  ], { palavrasPorPagina: 350 });
  assert.equal(c.length, 2);
  assert.equal(c[0].palavras, 700);
  assert.equal(c[0].paginas, 2);
  assert.equal(c[1].paginas, Math.round((300 / 350 + 0.4) * 10) / 10);
  assert.ok(Math.abs(c[0].percentualPalavras + c[1].percentualPalavras - 100) < 0.2);
});

test('siglas: definida vs. não definida na 1ª ocorrência', () => {
  const blocos = [
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Usamos uma convolutional neural network (CNN) com a API do serviço.' } },
    { id: 'p2', tipo: 'paragrafo', dados: { texto: 'A CNN segue a ABNT e a API. A ABNT exige.' } },
  ];
  const s = analisarSiglas(blocos);
  const por = Object.fromEntries(s.map((x) => [x.sigla, x]));
  assert.equal(por.CNN.semDefinicao, false);
  assert.equal(por.CNN.definicao, 'convolutional neural network');
  assert.equal(por.CNN.ocorrencias, 2);
  assert.equal(por.API.semDefinicao, true);
  assert.equal(por.ABNT.primeiraOcorrencia.blocoId, 'p2');
  assert.deepEqual(siglasSemDefinicao(blocos).map((x) => x.sigla).sort(), ['ABNT', 'API']);
  assert.equal(gerarListaSiglas(s, { ABNT: 'Associação Brasileira de Normas Técnicas' }),
    'ABNT — Associação Brasileira de Normas Técnicas\nAPI — Application Programming Interface\nCNN — convolutional neural network');
});

test('siglas: sem significado conhecido ficam fora da lista; palavras comuns e BibTeX não viram sigla', () => {
  const blocos = [
    { id: 'p', tipo: 'paragrafo', dados: { texto: 'O modelo XQZ roda ainda. ALTERAR depois. AINDA falta.' } },
    { id: 'r', tipo: 'referencia', dados: { texto: '@ARTICLE{k, AUTHOR = {A}, BOOK = {B}}' } },
  ];
  const s = analisarSiglas(blocos);
  assert.deepEqual(s.map((x) => x.sigla), ['XQZ']);
  assert.equal(gerarListaSiglas(s), '');
  assert.equal(gerarListaSiglas(s, { XQZ: 'Exemplo' }), 'XQZ — Exemplo');
});

test('siglas: ignora pré-textuais e algarismos romanos', () => {
  assert.equal(analisarSiglas([{ tipo: 'pretextuais-ita', dados: { texto: 'ITA' } }, { tipo: 'paragrafo', dados: { texto: 'Capítulo III.' } }]).length, 0);
});

test('símbolos: extração com sub/superscritos', () => {
  assert.deepEqual(simbolosDaEquacao('R_0 = \\frac{\\beta}{\\gamma} + k x^2 + \\sin(\\alpha_{ij})').sort(),
    ['R_0', 'k', 'x', '\\alpha_{ij}', '\\beta', '\\gamma'].sort());
});

test('símbolos: 1ª ocorrência e conflito entre capítulos distantes', () => {
  const blocos = [
    { tipo: 'capitulo', dados: { titulo: 'A' } },
    { tipo: 'paragrafo', dados: { texto: 'onde $k$ é a constante elástica.' } },
    { id: 'e1', tipo: 'equacao', dados: { latex: 'F = k x' } },
    { tipo: 'capitulo', dados: { titulo: 'B' } },
    { tipo: 'capitulo', dados: { titulo: 'C' } },
    { tipo: 'paragrafo', dados: { texto: 'aqui $k$ é o número de onda.' } },
    { id: 'e2', tipo: 'equacao', dados: { latex: 'E = \\hbar k' } },
  ];
  const m = mapaDeSimbolos(blocos);
  const k = m.find((s) => s.simbolo === 'k');
  assert.equal(k.primeiraOcorrencia.blocoId, 'e1');
  assert.equal(k.primeiraOcorrencia.capitulo, 1);
  assert.deepEqual(k.capitulos, [1, 3]);
  const c = conflitosDeSimbolos(blocos);
  assert.equal(c.length, 1);
  assert.equal(c[0].simbolo, 'k');
  assert.match(c[0].motivo, /diferentes/);
  const lista = gerarListaSimbolos(m).split('\n');
  assert.ok(lista.includes('$k$ — a constante elástica'));
  assert.ok(lista.indexOf('$\\hbar$ —') > lista.indexOf('$x$ —'));
});
