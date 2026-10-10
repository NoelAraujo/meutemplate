// filepath: web/src/math/figuras.test.mjs
//
// Prova a ponte editor ↔ motor SEM navegador: a forma do campo `figura`, o
// quadro que a folha desenha, a assinatura, o cache de quadros vivos e a
// classificação de verdade (o motor roda no Node — o Plotly só é inicializado
// no desenho, não no carregamento).
//
// O CORPUS abaixo é o MESMO de `testes/check-figura.py`. Lá ele é DESENHADO no
// Chromium; aqui é só classificado. Se as duas tabelas divergirem, uma das duas
// está errada.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALTURA_PADRAO,
  alturaValida,
  assinaturaDoQuadro,
  criarCacheDeQuadros,
  htmlDoQuadro,
  normalizarFigura,
  opcoesDaEquacao,
} from './figuras.ts';

/** equação -> ids dos tipos de figura esperados. */
const CORPUS = {
  'y = x^2': ['explicit_2d'],
  // A forma que o usuário escreve primeiro: notação de função. O parser
  // aceita `f(x) = 3x` como reta (o `f(x)` é o nome do lado esquerdo).
  'f(x) = 3x': ['explicit_2d'],
  'x^2 + y^2 = 1': ['explicit_2d'],
  'r = 2\\cos\\theta': ['polar'],
  'z = x^2 - y^2': ['surface_3d', 'contour_map'],
  '\\frac{dy}{dx} = y - x': ['ode_1st'],
  '\\frac{d^2y}{dx^2} + y = 0': ['ode_2nd'],
  '\\int_0^1 x^2\\,dx': ['definite_integral'],
  '\\int x^2\\,dx': ['indefinite_integral'],
  '\\vec{F}(x,y) = (y, -x)': ['vector_field_2d'],
  '2x + 3y \\le 6': ['linear_constraint'],
  // A EDP de calor NÃO é "plotável" pelo analyzeMathInput e mesmo assim tem
  // figura: quem manda é a lista do registry, não o booleano.
  '\\frac{\\partial u}{\\partial t} = \\alpha \\frac{\\partial^2 u}{\\partial x^2}': ['pde_heat'],
  // Recusas.
  'x = 3': [],
  '\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}': [],
  '\\begin{align} a &= b \\\\ c &= d \\end{align}': [],
};

// ---------------------------------------------------------------------------
// O campo `dados.figura`
// ---------------------------------------------------------------------------

test('normalizarFigura: ausente ou sem tipo é "sem figura"', () => {
  assert.equal(normalizarFigura(undefined), null);
  assert.equal(normalizarFigura(null), null);
  assert.equal(normalizarFigura({}), null);
  assert.equal(normalizarFigura({ tipo: '' }), null);
  assert.equal(normalizarFigura({ tipo: '   ' }), null);
});

test('normalizarFigura: tipo válido ganha a altura padrão', () => {
  assert.deepEqual(normalizarFigura({ tipo: 'explicit_2d' }), {
    tipo: 'explicit_2d',
    altura: ALTURA_PADRAO,
    opcoes: {},
  });
  assert.deepEqual(normalizarFigura({ tipo: 'polar', altura: 70 }), {
    tipo: 'polar',
    altura: 70,
    opcoes: {},
  });
});

test('normalizarFigura: as opções são saneadas contra o tipo', () => {
  // `windowXMin` é campo da reta (janela); `palette` NÃO é (só 3D/contorno).
  assert.deepEqual(
    normalizarFigura({ tipo: 'explicit_2d', opcoes: { showGrid: false, windowXMin: -2, palette: 'viridis' } }),
    { tipo: 'explicit_2d', altura: ALTURA_PADRAO, opcoes: { showGrid: false, windowXMin: '-2' } });
  assert.deepEqual(normalizarFigura({ tipo: 'surface_3d', opcoes: 'lixo' }).opcoes, {});
});

test('alturaValida: prende entre 20 e 160 mm e cai no padrão com lixo', () => {
  assert.equal(alturaValida(60), 60);
  assert.equal(alturaValida('72,5'), 73);
  assert.equal(alturaValida(0), ALTURA_PADRAO);
  assert.equal(alturaValida(-10), ALTURA_PADRAO);
  assert.equal(alturaValida('abc'), ALTURA_PADRAO);
  assert.equal(alturaValida(''), ALTURA_PADRAO);
  assert.equal(alturaValida(1), 20);
  assert.equal(alturaValida(9999), 160);
});

// ---------------------------------------------------------------------------
// Quadro e assinatura
// ---------------------------------------------------------------------------

test('htmlDoQuadro: carrega tipo, tex, id e a altura em mm', () => {
  const html = htmlDoQuadro({ id: 'b1', tipo: 'polar', tex: 'r = 2', altura: 50 });
  assert.match(html, /class="equacao-plot"/);
  assert.match(html, /data-plot-id="b1"/);
  assert.match(html, /data-plot-tipo="polar"/);
  assert.match(html, /data-plot-tex="r = 2"/);
  assert.match(html, /--plot-altura:50mm/);
});

test('htmlDoQuadro: escapa o LaTeX (nada de HTML injetado pela equação)', () => {
  const html = htmlDoQuadro({ id: 'b1', tipo: 'explicit_2d', tex: 'x < 1 & "y"', altura: 60 });
  assert.match(html, /data-plot-tex="x &lt; 1 &amp; &quot;y&quot;"/);
  assert.ok(!html.includes('x < 1'), 'o sinal de menor não pode sair cru');
});

test('quadro de subfigura respeita a largura relativa da célula e distingue sua instância', () => {
  const html = htmlDoQuadro({ id: 'p', linha: 'mapa', tipo: 'contour_map', tex: 'z=x^2-y^2', altura: 60, largura: 0.75 });
  assert.match(html, /data-plot-instancia="p:mapa"/u);
  assert.match(html, /--plot-altura:60mm;width:75%;margin-inline:auto/u);
});

test('assinaturaDoQuadro: muda com tipo, tex, altura e tema; estável no resto', () => {
  const base = { id: 'b1', tipo: 'polar', tex: 'r = 2', altura: 60, tema: 'light' };
  const assinatura = assinaturaDoQuadro(base);
  assert.equal(assinaturaDoQuadro({ ...base }), assinatura);
  assert.notEqual(assinaturaDoQuadro({ ...base, tipo: 'explicit_2d' }), assinatura);
  assert.notEqual(assinaturaDoQuadro({ ...base, tex: 'r = 3' }), assinatura);
  assert.notEqual(assinaturaDoQuadro({ ...base, altura: 70 }), assinatura);
  assert.notEqual(assinaturaDoQuadro({ ...base, tema: 'dark' }), assinatura);
  assert.notEqual(assinaturaDoQuadro({ ...base, id: 'b2' }), assinatura);
  // Mexer numa CONFIGURAÇÃO muda o desenho, então muda a assinatura.
  assert.notEqual(assinaturaDoQuadro({ ...base, opcoes: { showGrid: false } }), assinatura);
  // E a ordem das chaves não pode mudar a assinatura (senão o nó vivo seria
  // redesenhado à toa depois de um documento recarregado).
  assert.equal(
    assinaturaDoQuadro({ ...base, opcoes: { showGrid: false, showLegend: true } }),
    assinaturaDoQuadro({ ...base, opcoes: { showLegend: true, showGrid: false } }));
  // Espaço em volta do LaTeX não é mudança.
  assert.equal(assinaturaDoQuadro({ ...base, tex: '  r = 2  ' }), assinatura);
  // Altura inválida cai no padrão: 60 e "lixo" assinam igual.
  assert.equal(assinaturaDoQuadro({ ...base, altura: 'x' }), assinatura);
});

// ---------------------------------------------------------------------------
// Cache de quadros vivos
// ---------------------------------------------------------------------------

test('cache: guarda, pega e reinsere no fim (LRU)', () => {
  const cache = criarCacheDeQuadros({ limite: 3 });
  const nos = ['a', 'b', 'c'].map((n) => ({ n }));
  nos.forEach((no) => cache.guardar(no.n, no));

  assert.equal(cache.tamanho(), 3);
  assert.equal(cache.pegar('a'), nos[0]);
  // 'a' foi usado agora: o próximo descarte tem de ser 'b', não 'a'.
  const descartados = [];
  const cache2 = criarCacheDeQuadros({ limite: 3, aoDescartar: (no) => descartados.push(no.n) });
  nos.forEach((no) => cache2.guardar(no.n, no));
  cache2.pegar('a');
  cache2.guardar('d', { n: 'd' });
  assert.deepEqual(descartados, ['b']);
  assert.equal(cache2.tem('a'), true);
});

test('cache: pegar assinatura ausente devolve null', () => {
  const cache = criarCacheDeQuadros();
  assert.equal(cache.pegar('nao-existe'), null);
  assert.equal(cache.tem('nao-existe'), false);
});

test('cache: guardar a mesma assinatura substitui (e descarta a antiga)', () => {
  const descartados = [];
  const cache = criarCacheDeQuadros({ limite: 2, aoDescartar: (no) => descartados.push(no.n) });
  cache.guardar('x', { n: 'velho' });
  cache.guardar('x', { n: 'novo' });
  assert.equal(cache.tamanho(), 1);
  assert.equal(cache.pegar('x').n, 'novo');
  assert.deepEqual(descartados, [], 'substituir não é descartar antes de guardar');
});

test('cache: descartar e limpar avisam quem precisa purgar', () => {
  const descartados = [];
  const cache = criarCacheDeQuadros({ aoDescartar: (no) => descartados.push(no.n) });
  cache.guardar('a', { n: 'a' });
  cache.guardar('b', { n: 'b' });
  cache.descartar('a');
  assert.deepEqual(descartados, ['a']);
  assert.equal(cache.descartar('a'), null, 'descartar duas vezes é no-op');
  cache.limpar();
  assert.deepEqual(descartados, ['a', 'b']);
  assert.equal(cache.tamanho(), 0);
});

test('cache: o teto descarta o mais antigo', () => {
  const descartados = [];
  const cache = criarCacheDeQuadros({ limite: 2, aoDescartar: (no) => descartados.push(no.n) });
  cache.guardar('a', { n: 'a' });
  cache.guardar('b', { n: 'b' });
  cache.guardar('c', { n: 'c' });
  assert.deepEqual(descartados, ['a']);
  assert.equal(cache.tamanho(), 2);
});

// ---------------------------------------------------------------------------
// O motor de verdade (classificação)
// ---------------------------------------------------------------------------

test('opcoesDaEquacao: o corpus inteiro classifica como esperado', async () => {
  for (const [equacao, esperado] of Object.entries(CORPUS)) {
    const { opcoes } = await opcoesDaEquacao(equacao);
    assert.deepEqual(opcoes.map((o) => o.id), esperado, `equação: ${equacao}`);
  }
});

test('opcoesDaEquacao: cada opção traz rótulo e candidato desenhável', async () => {
  const { opcoes } = await opcoesDaEquacao('y = x^2');
  assert.equal(opcoes.length, 1);
  assert.equal(opcoes[0].id, 'explicit_2d');
  assert.match(opcoes[0].label, /Gr[áa]fico 2D/);
  assert.equal(typeof opcoes[0].candidate, 'object');
  assert.equal(opcoes[0].candidate.type, 'line_2d');
  assert.ok(Number.isFinite(opcoes[0].confianca));
});

test('opcoesDaEquacao: a recusa vem com motivo em TEXTO (sem HTML)', async () => {
  const { plotavel, motivo, opcoes } = await opcoesDaEquacao('x = 3');
  assert.equal(plotavel, false);
  assert.deepEqual(opcoes, []);
  assert.match(motivo, /nao parece uma expressao matematica interessante/);
  assert.ok(!motivo.includes('<'), `o motivo não pode trazer HTML: ${motivo}`);
});

test('opcoesDaEquacao: entrada vazia não lança e não oferece nada', async () => {
  const { opcoes, motivo } = await opcoesDaEquacao('   ');
  assert.deepEqual(opcoes, []);
  assert.equal(motivo, '');
});

test('opcoesDaEquacao: o mapa de contorno desenha contorno, não a superfície', async () => {
  // O detector do nuwell devolve o candidato da superfície para o contorno, e o
  // motor desenha pelo `type` do candidato: sem a troca, as duas saem iguais.
  const { opcoes } = await opcoesDaEquacao('z = x^2 - y^2');
  const tipoDe = (id) => opcoes.find((opcao) => opcao.id === id)?.candidate?.type;
  assert.equal(tipoDe('contour_map'), 'contour_map');
  assert.equal(tipoDe('surface_3d'), 'surface_3d', 'a superfície não pode ser afetada');
});
