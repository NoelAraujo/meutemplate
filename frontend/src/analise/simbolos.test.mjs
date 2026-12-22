import test from 'node:test';
import assert from 'node:assert/strict';
import { definicoesNoTexto, mapaDeSimbolos, gerarListaSimbolos, simbolosDaEquacao } from './simbolos.mts';

const par = (texto) => ({ tipo: 'paragrafo', dados: { texto } });
const eq = (latex, id) => ({ id, tipo: 'equacao', dados: { latex } });
const lista = (blocos, manual) => gerarListaSimbolos(mapaDeSimbolos(blocos), manual).split('\n').filter(Boolean);

test('definições: formas positivas', () => {
  const d = definicoesNoTexto([
    'onde $b$ é o número de amostras negativas, e $c$ denota a taxa de aprendizado.',
    'Seja $v_i$ a $i$-ésima linha da matriz.',
    'Denotamos o número de nós por $n$.',
    'where $q$ is the query vector.',
    'Let $h$ be the hidden state.',
  ].join('\n'));
  assert.equal(d.get('b'), 'número de amostras negativas');
  assert.equal(d.get('c'), 'taxa de aprendizado');
  assert.equal(d.get('v_i'), '$i$-ésima linha da matriz');
  assert.equal(d.get('n'), 'número de nós');
  assert.equal(d.get('q'), 'query vector');
  assert.equal(d.get('h'), 'hidden state');
});

test('definições: lista "onde: x – …" e aposto', () => {
  const d = definicoesNoTexto('onde:\n$\\alpha$ – coeficiente de atenuação\n$\\beta$: fase inicial\nA seguir, o ângulo $\\phi$, é usado.');
  assert.equal(d.get('\\alpha'), 'coeficiente de atenuação');
  assert.equal(d.get('\\beta'), 'fase inicial');
  assert.equal(d.get('\\phi'), 'ângulo');
});

test('definições: fragmentos ruins são rejeitados', () => {
  const d = definicoesNoTexto([
    'onde $g$ é um filtro aplicado aos seus autovalores.',
    'As variantes diferem: $S$ é a escolha de.',
    'Os valores $T$ são calculados apenas entre os algoritmos comparados.',
    'Aqui $y$ é detalhado na Seção 3.',
    'Neste caso $z$ é obtido por meio da Análise de Componentes Principais.',
    'quando $w$ é grande, o erro cai.',
    'onde $u$ é o vetor de entrada do sistema de controle utilizado em todos os experimentos descritos.',
    'onde $p$ é o número de nós, arestas e rótulos.',
    'onde $t$ é igual a 2.',
  ].join('\n'));
  for (const s of ['g', 'S', 'T', 'y', 'z', 'w', 'u', 'p', 't']) assert.equal(d.has(s), false, s);
});

test('definições: sem marcação markdown nem cauda após vírgula/onde', () => {
  const d = definicoesNoTexto('onde $s$ é o *gap* espectral, definido adiante, e $r$ é a razão que mede o erro.');
  assert.equal(d.get('s'), 'gap espectral');
  assert.equal(d.get('r'), 'razão');
});

test('mapa/lista: só símbolos definidos; sem descrição fica de fora', () => {
  const blocos = [
    { tipo: 'capitulo', dados: { titulo: 'A' } },
    par('onde $b$ é o número de amostras negativas.'),
    eq('L = \\sum_{i=1}^{n} b_i + A_{ij} + F', 'e1'),
    eq('F = A_{ij} + g + U^{-1}', 'e2'),
  ];
  assert.deepEqual(lista(blocos), ['$b$ — Número de amostras negativas']);
});

test('mapa: índice de somatório e variável de integral não são símbolos', () => {
  const blocos = [
    { tipo: 'capitulo', dados: { titulo: 'A' } },
    eq('\\sum_{i=1}^{n} x_i + \\int_0^1 f(t)\\, dt', 'e1'),
    eq('\\sum_{i=1}^{n} x_i + \\int_0^1 f(t)\\, dt', 'e2'),
  ];
  const s = mapaDeSimbolos(blocos).map((x) => x.simbolo);
  assert.ok(!s.includes('i') && !s.includes('t') && !s.includes('d'), s.join());
});

test('lista: variantes somem quando a base está descrita; manual prevalece; limite', () => {
  const blocos = [
    { tipo: 'capitulo', dados: { titulo: 'A' } },
    par('onde $x$ é a posição do nó e $x_i$ é a posição do nó $i$.'),
    eq('x_i = x + 1', 'e1'),
  ];
  assert.deepEqual(lista(blocos), ['$x$ — Posição do nó']);
  assert.deepEqual(lista(blocos, { x: 'abscissa' }), ['$x$ — abscissa']);
  const muitos = Array.from({ length: 50 }, (_, i) => ({ simbolo: `s${String.fromCharCode(97 + (i % 26))}${i}`, descricao: 'algo', ocorrencias: 1, capitulos: [1], primeiraOcorrencia: { indice: 0, capitulo: 1, capituloTitulo: '' } }));
  assert.equal(gerarListaSimbolos(muitos).split('\n').length, 30);
});

test('equação: símbolos normalizados e sem \\mathbb', () => {
  assert.deepEqual(simbolosDaEquacao('x_{i} \\in \\mathbb{R}').sort(), ['x_i']);
});

test('lista: maiúscula inicial só nas geradas; manuais intactas', () => {
  const blocos = [{ tipo: 'capitulo', dados: { titulo: 'A' } }, par('onde $b$ é o número de amostras negativas.'), eq('b + 1', 'e1')];
  assert.deepEqual(lista(blocos), ['$b$ — Número de amostras negativas']);
  assert.deepEqual(lista(blocos, { b: 'lote' }), ['$b$ — lote']);
});

test('descrição genérica sozinha é rejeitada; com especificador é aceita', () => {
  assert.equal(definicoesNoTexto('onde $K$ é um parâmetro.').size, 0);
  assert.equal(definicoesNoTexto('onde $K$ é o valor.').size, 0);
  assert.equal(definicoesNoTexto('onde $K$ é o parâmetro de regularização.').get('K'), 'parâmetro de regularização');
  assert.equal(definicoesNoTexto('onde $\\sigma$ é a função logística.').get('\\sigma'), 'função logística');
});

test('particípio plural/fragmento não é descrição; substantivos parecidos passam', () => {
  assert.equal(definicoesNoTexto('Os embeddings $d$ são reduzidos a duas dimensões por PCA.').size, 0);
  assert.equal(definicoesNoTexto('Os valores $p$ são corrigidos pelo método de Holm ($p$).').size, 0);
  assert.equal(definicoesNoTexto('Os embeddings $d$ reduzidos a duas dimensões por PCA, depois.').size, 0);
  assert.equal(definicoesNoTexto('onde $s$ é o estado do sistema.').get('s'), 'estado do sistema');
  assert.equal(definicoesNoTexto('onde $r$ é o resultado final.').get('r'), 'resultado final');
});

test('definição encadeada corta antes de " e $y$ <verbo>"', () => {
  const d = definicoesNoTexto('onde $\\sigma$ é a função logística e $\\gamma > 0$ controla o número de amostras negativas.');
  assert.equal(d.get('\\sigma'), 'função logística');
  const blocos = [{ tipo: 'capitulo', dados: { titulo: 'A' } }, par('$\\sigma$ é a função logística e $\\gamma > 0$ controla o número de amostras negativas'), eq('\\sigma + 1', 'e1')];
  assert.deepEqual(lista(blocos), ['$\\sigma$ — Função logística']);
});

test('LaTeX inline é preservado e não é cortado por vírgula interna', () => {
  const d = definicoesNoTexto('onde $\\beta$ é a constante de fase $\\beta = 2\\pi/\\lambda$, em rad/m.');
  assert.equal(d.get('\\beta'), 'constante de fase $\\beta = 2\\pi/\\lambda$');
  const e = definicoesNoTexto('onde $f$ é o ponto $(x, y)$ de operação.');
  assert.ok(!e.has('f') || (e.get('f').match(/\$/g) ?? []).length % 2 === 0);
});

test('frases reais do usuário', () => {
  assert.equal(definicoesNoTexto('onde $b$ é o número de amostras negativas.').get('b'), 'número de amostras negativas');
  assert.equal(definicoesNoTexto('onde $\\rho_{hop}$ é a correlação de Spearman entre a distância no embedding.').get('\\rho_{hop}'), 'correlação de Spearman entre a distância no embedding');
});
