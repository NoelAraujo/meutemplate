// filepath: web/src/zoom.test.mjs
//
// Os dois encaixes são conta pura: dá para provar no Node, sem navegador, que
// eles nunca estouram o espaço e que fazem o que prometem. O que só o navegador
// pode dizer (o CSS aplicado, a barra de rolagem) é o
// `retrato-app.py --conferir-zoom`.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CHAVE_ZOOM, ZOOM_MAX, ZOOM_MIN, larguraDoAlvo, normalizarZoomSalvo, proximoZoom, zoomDeLargura,
  zoomDePagina, zoomDigitado, zoomSalvo,
} from './zoom.mts';

test('zoom digitado aceita porcentagem inteira e respeita limites', () => {
  assert.equal(zoomDigitado('87'), 0.87);
  assert.equal(zoomDigitado(' 125 % '), 1.25);
  assert.equal(zoomDigitado('10'), ZOOM_MIN);
  assert.equal(zoomDigitado('501'), ZOOM_MAX);
  for (const texto of ['', '12a', '-80', '1e2']) assert.equal(zoomDigitado(texto), null);
});

// Medidas do livro (artbook.css), em px a 96dpi — as mesmas que o app lê do CSS.
const PAPEL_W = 176 * 96 / 25.4;   // 665.2
const PAPEL_H = 240 * 96 / 25.4;   // 907.1
const GAP = 6 * 96 / 25.4;

const LARGA = 1400;
const ALTA = 1000;

test('larguraDoAlvo: uma folha; em revista, a abertura inteira', () => {
  assert.equal(larguraDoAlvo({ papelW: PAPEL_W }), PAPEL_W);
  assert.equal(larguraDoAlvo({ papelW: PAPEL_W, gap: GAP, revista: true }),
    2 * PAPEL_W + GAP);
});

test('zoomDeLargura: preenche toda a largura útil', () => {
  // 1000px de área: a proporção (1,50) fica DENTRO dos limites do zoom, então
  // dá para exigir que a folha encoste na borda útil.
  const z = zoomDeLargura({ largura: 1000, papelW: PAPEL_W });
  assert.ok(Math.abs(z * PAPEL_W - 1000) <= 1, `sobraram ${1000 - z * PAPEL_W}px`);
});

test('zoomDeLargura: acima do teto do zoom, para de crescer (e sobra espaço)', () => {
  // É o caso que faz o "Encaixar na largura" NÃO encostar na borda numa janela
  // muito larga: o `ZOOM_MAX` manda antes. Fica registrado para ninguém achar
  // que é defeito de conta.
  const z = zoomDeLargura({ largura: 4000, papelW: PAPEL_W });
  assert.equal(z, ZOOM_MAX);
  assert.ok(z * PAPEL_W < 4000);
});

test('zoomDeLargura: NUNCA passa da largura (o truncamento no milésimo)', () => {
  // Varre larguras que produzem dízimas: o erro de arredondamento é o que
  // abriria barra de rolagem horizontal.
  for (let largura = 300; largura <= 2200; largura += 7) {
    const z = zoomDeLargura({ largura, papelW: PAPEL_W });
    assert.ok(z * PAPEL_W <= largura, `largura ${largura}: folha com ${z * PAPEL_W}px`);
  }
});

test('zoomDeLargura: em revista o alvo é a abertura', () => {
  const uma = zoomDeLargura({ largura: LARGA, papelW: PAPEL_W });
  const duas = zoomDeLargura({ largura: LARGA, papelW: PAPEL_W, gap: GAP, revista: true });
  assert.ok(duas < uma, 'a abertura é mais larga: o zoom tem de ser menor');
  assert.ok(duas * (2 * PAPEL_W + GAP) <= LARGA);
});

test('zoomDePagina: cabe na largura E na altura', () => {
  for (const [largura, altura] of [[LARGA, ALTA], [LARGA, 500], [700, 1400], [420, 380]]) {
    const z = zoomDePagina({ largura, altura, papelW: PAPEL_W, papelH: PAPEL_H });
    assert.ok(z * PAPEL_W <= largura + 1e-9, `${largura}x${altura}: estourou a largura`);
    assert.ok(z * PAPEL_H <= altura + 1e-9, `${largura}x${altura}: estourou a altura`);
  }
});

test('zoomDePagina: numa janela BAIXA quem manda é a altura', () => {
  const baixa = 620;
  const z = zoomDePagina({ largura: LARGA, altura: baixa, papelW: PAPEL_W, papelH: PAPEL_H });
  // Enche a altura (é ela que limita), e sobra largura de propósito.
  assert.ok(Math.abs(z * PAPEL_H - baixa) <= 1, `altura usada: ${z * PAPEL_H}`);
  assert.ok(z * PAPEL_W < LARGA - 100, 'numa janela baixa a página não usa a largura toda');
  // E é justamente aí que ele difere do encaixe na largura.
  const porLargura = zoomDeLargura({ largura: LARGA, papelW: PAPEL_W });
  assert.ok(z < porLargura, 'página inteira tem de encolher mais que a largura');
});

test('zoomDePagina: numa janela ESTREITA quem manda é a largura', () => {
  const estreita = 520;
  const z = zoomDePagina({ largura: estreita, altura: 2000, papelW: PAPEL_W, papelH: PAPEL_H });
  assert.ok(Math.abs(z * PAPEL_W - estreita) <= 1);
  assert.ok(z * PAPEL_H < 2000 - 100);
});

test('zoomDePagina: em REVISTA ele mira UMA folha, não a abertura', () => {
  // É a diferença que faz o item do menu ter efeito em revista: com a abertura
  // como alvo, a largura manda em quase toda janela e os dois modos dariam o
  // MESMO zoom (o item pareceria morto). Aqui a página cabe inteira e aparece
  // maior que no encaixe de largura.
  const janela = { largura: LARGA, altura: ALTA, papelW: PAPEL_W, papelH: PAPEL_H };
  const pagina = zoomDePagina(janela);
  const abertura = zoomDeLargura({ largura: LARGA, papelW: PAPEL_W, gap: GAP, revista: true });
  assert.ok(pagina * PAPEL_W <= LARGA, 'uma página tem de caber na largura');
  assert.ok(pagina * PAPEL_H <= ALTA, 'uma página tem de caber na altura');
  assert.ok(pagina > abertura,
    `em revista a página inteira (${pagina}) tem de ser MAIOR que a abertura (${abertura})`);
  // E o resultado não pode depender do vão: ele não entra nesta conta.
  assert.equal(zoomDePagina(janela), pagina);
});

test('os dois respeitam os limites do zoom', () => {
  const minusculo = { largura: 10, altura: 10, papelW: PAPEL_W, papelH: PAPEL_H };
  assert.equal(zoomDePagina(minusculo), ZOOM_MIN);
  assert.equal(zoomDeLargura({ largura: 10, papelW: PAPEL_W }), ZOOM_MIN);
  const enorme = { largura: 9000, altura: 9000, papelW: PAPEL_W, papelH: PAPEL_H };
  assert.equal(zoomDePagina(enorme), ZOOM_MAX);
  assert.equal(zoomDeLargura({ largura: 9000, papelW: PAPEL_W }), ZOOM_MAX);
});

test('área escondida (0x0): devolve o mínimo, sem NaN nem divisão por zero', () => {
  const z = zoomDePagina({ largura: 0, altura: 0, papelW: PAPEL_W, papelH: PAPEL_H });
  assert.ok(Number.isFinite(z));
  assert.equal(z, ZOOM_MIN);
});

// --- a MEMÓRIA do zoom (o F5 volta com o mesmo modo e a mesma ampliação) ------

test('a memória do zoom guarda o modo e o número, e volta inteira', () => {
  assert.deepEqual(normalizarZoomSalvo(zoomSalvo({ modo: 'pagina', zoom: 0.985 })),
    { modo: 'pagina', zoom: 0.985, valido: true });
  // Zoom LIVRE é `modo: null` — o número manda.
  assert.deepEqual(normalizarZoomSalvo(zoomSalvo({ modo: null, zoom: 1.4 })),
    { modo: null, zoom: 1.4, valido: true });
  assert.deepEqual(normalizarZoomSalvo(zoomSalvo({ modo: null, zoom: 5 })),
    { modo: null, zoom: 5, valido: true });
});

test('botões percorrem 190%, 200%, 250% até 500% e voltam com os mesmos passos', () => {
  let zoom = 1.9;
  for (const esperado of [2, 2.5, 3, 3.5, 4, 4.5, 5, 5]) {
    zoom = proximoZoom(zoom, 1);
    assert.equal(zoom, esperado);
  }
  for (const esperado of [4.5, 4, 3.5, 3, 2.5, 2, 1.9, 1.8]) {
    zoom = proximoZoom(zoom, -1);
    assert.equal(zoom, esperado);
  }
  assert.equal(proximoZoom(0.3, -1), 0.3);
});

test('zoom de encaixe fracionado para em 200% antes de trocar de passo', () => {
  assert.equal(proximoZoom(1.973, 1), 2);
  assert.equal(proximoZoom(2.173, -1), 2);
  assert.equal(proximoZoom(1.473, 1), 1.573);
});

test('memória inválida não inventa posição: manda o padrão do editor', () => {
  for (const lixo of [null, undefined, '', '{quebrado', '[]', 42, 'texto']) {
    assert.equal(normalizarZoomSalvo(lixo).valido, false, `${JSON.stringify(lixo)} devia ser inválido`);
  }
  // Objeto com modo desconhecido e sem número também não vale.
  assert.equal(normalizarZoomSalvo({ modo: 'diagonal' }).valido, false);
  assert.equal(normalizarZoomSalvo({ zoom: 'muito' }).valido, false);
});

test('o número é preso aos limites do zoom, e o modo desconhecido cai em livre', () => {
  assert.deepEqual(normalizarZoomSalvo({ modo: 'diagonal', zoom: 9 }),
    { modo: null, zoom: ZOOM_MAX, valido: true });
  assert.deepEqual(normalizarZoomSalvo({ modo: 'largura', zoom: 0.01 }),
    { modo: 'largura', zoom: ZOOM_MIN, valido: true });
  // O `zoomSalvo` também não deixa sair número fora da faixa.
  assert.equal(normalizarZoomSalvo(zoomSalvo({ modo: 'largura', zoom: 99 })).zoom, ZOOM_MAX);
});
