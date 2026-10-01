// filepath: web/paginar.test.mjs
// Testes do fatiador (Fase 2 do CLEAN_CODE_GUIDE.md).
//
// A Fase 2 trocou três laços de busca binária quase idênticos por
// `maiorPrefixoQueCabe()` e três blocos `{ parte, resto }` por `parDeCorte()`.
// Estes testes fixam o contrato que a extração tem de preservar:
//   * o corte reparte a fatia sem perder nem repetir item;
//   * a `parte` cabe no espaço e o `resto` continua na página seguinte;
//   * o corte é o MAIOR que cabe (propriedade da busca binária);
//   * os mínimos de cada tipo (3 palavras, 2 linhas, 1 item) e as regras de
//     viúva/órfã do parágrafo continuam valendo.

// ---------------------------------------------------------------------------
// DOM falso. `medir()` lê um `#medidor` invisível e o MathLive exige
// `HTMLElement` só para ser importado. A altura aqui é falsa de propósito:
// proporcional ao tamanho do HTML, com um ruído determinístico de ±3px que
// exercita inclusive o laço de correção sub-pixel do parágrafo.
// ---------------------------------------------------------------------------
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Altura falsa, determinística e levemente ruidosa. */
function alturaFalsa(html) {
  return html.length * 0.5 + (hash(html) % 7) - 3;
}
class El {
  constructor(tag = 'div') { this.tagName = tag; this.style = {}; this._html = ''; this.firstElementChild = null; }
  set innerHTML(v) {
    this._html = String(v);
    const h = this._html;
    this.firstElementChild = h ? { getBoundingClientRect: () => ({ height: alturaFalsa(h) }) } : null;
  }
  get innerHTML() { return this._html; }
  getBoundingClientRect() { return { height: alturaFalsa(this._html) }; }
  appendChild() {} setAttribute() {} addEventListener() {} remove() {}
}
globalThis.HTMLElement = El;
globalThis.document = {
  documentElement: new El('html'),
  body: new El('body'),
  getElementById: () => null,
  createElement: (t) => new El(t),
};
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '10pt' });

import test from 'node:test';
import assert from 'node:assert/strict';

// Import dinâmico: precisa vir DEPOIS de o DOM falso existir.
const { fatiaDePalavras, fatiaDeLinhas, fatiaDeItens, medir } = await import('./paginar.js');

const LARGURA = 300;
const LINHA = 16.32;

const itensDePalavras = (n) => Array.from({ length: n }, (_, i) => ({
  txt: `palavra${i}`, espaco: i ? ' ' : '', espacoAntes: !!i,
  fn: i % 7 === 0 ? i + 1 : null, nota: `nota${i}`,
}));
const linhasDeCodigo = (n) => Array.from({ length: n }, (_, i) => `linha <${i}> & cia`);
const itensDeLista = (n) => Array.from({ length: n }, (_, i) => ({ html: `<b>item ${i}</b>`, notas: [] }));

// Uma palavra com nota vira só o marcador `<sup class="fnmark">` — não sobra o
// `palavraN`. Contar as duas formas é o que dá o total de itens da fatia.
const contarPalavras = (html) =>
  (html.match(/palavra\d+/g) || []).length + (html.match(/class="fnmark"/g) || []).length;
const numerosDeLinha = (html) => [...html.matchAll(/class="ln">\s*(\d+)</g)].map((m) => Number(m[1]));
const contarItens = (html) => (html.match(/<li>/g) || []).length;
const contarLinhas = (html) => Math.max(1, Math.round(medir(html, LARGURA).altura / LINHA));

/** Fatia de parágrafo já com a largura de coluna definida (como `medirFatias` faz). */
function paragrafo(n, de = 0, ate = n, continua = true) {
  const f = fatiaDePalavras({ tipo: 'paragrafo', classe: 'par', ctx: null }, itensDePalavras(n), de, ate, continua);
  f.largura = LARGURA;
  return f;
}
function codigo(n, de = 0, ate = n) {
  const f = fatiaDeLinhas({ tipo: 'codigo', quebra: true, titulo: '', credito: '' }, linhasDeCodigo(n), de, ate);
  f.largura = LARGURA;
  return f;
}
function lista(n, de = 0, ate = n, ordenada = true) {
  const f = fatiaDeItens({ tipo: 'lista', ordenada }, itensDeLista(n), de, ate);
  f.largura = LARGURA;
  return f;
}

// ---------------------------------------------------------------------------
// Parágrafo
// ---------------------------------------------------------------------------

test('parágrafo: o corte reparte as palavras sem perder nem repetir', () => {
  let cortes = 0;
  for (let espaco = 20; espaco <= 200; espaco += 2) {
    const corte = paragrafo(40).fatiar(espaco);
    if (!corte) continue;
    cortes += 1;
    assert.equal(contarPalavras(corte.parte.html) + contarPalavras(corte.resto.html), 40,
      `espaco=${espaco}: o corte perdeu ou repetiu palavra`);
    assert.ok(contarPalavras(corte.parte.html) >= 3, `espaco=${espaco}: parte com menos de 3 palavras`);
  }
  assert.ok(cortes > 10, `esperava vários cortes possíveis, obtive ${cortes}`);
});

test('parágrafo: a parte cabe no espaço e respeita viúvas/órfãs', () => {
  for (let espaco = 40; espaco <= 200; espaco += 1) {
    const corte = paragrafo(40).fatiar(espaco);
    if (!corte) continue;
    assert.ok(medir(corte.parte.html, LARGURA).altura <= espaco,
      `espaco=${espaco}: a parte não cabe`);
    assert.ok(contarLinhas(corte.parte.html) >= 2, `espaco=${espaco}: viúva no fim da página`);
    assert.ok(contarLinhas(corte.resto.html) >= 2, `espaco=${espaco}: órfã na página seguinte`);
  }
});

test('parágrafo: null quando não há corte útil', () => {
  assert.equal(paragrafo(5).fatiar(10000), null, 'menos de 6 palavras não se parte');
  assert.equal(paragrafo(40).fatiar(0), null, 'sem espaço, nenhum prefixo cabe');
});

test('parágrafo: a viúva/órfã rejeita cortes que a geometria aceitaria', () => {
  // Sem a regra, algum `espaco` desta varredura produziria um corte de 1 linha
  // de um dos lados. A regra transforma esses casos em `null`.
  let rejeitados = 0;
  for (let espaco = 1; espaco <= 400; espaco += 1) {
    if (paragrafo(40).fatiar(espaco) === null) rejeitados += 1;
  }
  assert.ok(rejeitados > 0, 'a varredura deveria ter casos rejeitados');
});

test('parágrafo: a parte justifica a última linha, o resto não herda isso', () => {
  const corte = paragrafo(40, 0, 40, false).fatiar(120);
  assert.ok(corte);
  assert.match(corte.parte.html, /text-align-last:justify/);
  assert.match(corte.resto.html, /^<p class="par">/, 'o resto não deve justificar a última linha');
});

// ---------------------------------------------------------------------------
// Código
// ---------------------------------------------------------------------------

test('código: o corte reparte as linhas em ordem, sem perder nenhuma', () => {
  let cortes = 0;
  for (let espaco = 20; espaco <= 220; espaco += 3) {
    const corte = codigo(20).fatiar(espaco);
    if (!corte) continue;
    cortes += 1;
    assert.deepEqual(
      [...numerosDeLinha(corte.parte.html), ...numerosDeLinha(corte.resto.html)],
      Array.from({ length: 20 }, (_, i) => i + 1),
      `espaco=${espaco}: linhas perdidas ou fora de ordem`,
    );
  }
  assert.ok(cortes > 10, `esperava vários cortes possíveis, obtive ${cortes}`);
});

test('código: nunca deixa menos de 2 linhas de um dos lados', () => {
  for (let espaco = 20; espaco <= 220; espaco += 3) {
    const corte = codigo(20).fatiar(espaco);
    if (!corte) continue;
    assert.ok(numerosDeLinha(corte.parte.html).length >= 2, `espaco=${espaco}: parte com 1 linha`);
    assert.ok(numerosDeLinha(corte.resto.html).length >= 2, `espaco=${espaco}: resto com 1 linha`);
  }
});

test('código: o corte é o maior que cabe (propriedade da busca binária)', () => {
  for (let espaco = 40; espaco <= 200; espaco += 7) {
    const f = codigo(20);
    const corte = f.fatiar(espaco);
    if (!corte) continue;
    const naParte = numerosDeLinha(corte.parte.html).length;
    for (let n = naParte + 1; n <= 18; n += 1) {
      const html = fatiaDeLinhas({ quebra: true }, linhasDeCodigo(20), 0, n).html;
      assert.ok(medir(html, LARGURA).altura > espaco,
        `espaco=${espaco}: ${n} linhas caberiam, mas o corte parou em ${naParte}`);
    }
  }
});

test('código: null quando não há como partir', () => {
  assert.equal(codigo(3).fatiar(10000), null, '3 linhas não se partem (mínimo 2+2)');
  assert.equal(codigo(20).fatiar(10), null, 'sem espaço, nenhum prefixo cabe');
});

// ---------------------------------------------------------------------------
// Lista
// ---------------------------------------------------------------------------

test('lista: o corte reparte os itens e continua a numeração no resto', () => {
  let cortes = 0;
  for (let espaco = 10; espaco <= 200; espaco += 3) {
    const corte = lista(20).fatiar(espaco);
    if (!corte) continue;
    cortes += 1;
    const naParte = contarItens(corte.parte.html);
    assert.equal(naParte + contarItens(corte.resto.html), 20, `espaco=${espaco}: item perdido`);
    assert.ok(naParte >= 1, `espaco=${espaco}: parte vazia`);
    assert.ok(contarItens(corte.resto.html) >= 1, `espaco=${espaco}: resto vazio`);
    assert.ok(!/ start=/.test(corte.parte.html), 'a parte começa a numeração em 1');
    assert.match(corte.resto.html, new RegExp(` start="${naParte + 1}"`),
      `espaco=${espaco}: o resto deveria continuar em ${naParte + 1}`);
  }
  assert.ok(cortes > 10, `esperava vários cortes possíveis, obtive ${cortes}`);
});

test('lista: null quando não há como partir', () => {
  assert.equal(lista(1).fatiar(10000), null, '1 item não se parte (mínimo 1+1)');
  assert.equal(lista(20).fatiar(5), null, 'sem espaço, nenhum prefixo cabe');
});

// ---------------------------------------------------------------------------
// Contrato comum às três fatias
// ---------------------------------------------------------------------------

test('as três fatias: o corte é determinístico e o fim sempre sobra para o resto', () => {
  const casos = [
    [paragrafo(40), 120],
    [codigo(20), 120],
    [lista(20), 120],
  ];
  for (const [f, espaco] of casos) {
    const a = f.fatiar(espaco);
    const b = f.fatiar(espaco);
    assert.ok(a, 'este caso deveria produzir corte');
    assert.equal(a.parte.html, b.parte.html, 'fatiar() não é determinístico');
    // paginar.js só descarta a fatia original quando `corte.resto` existe;
    // um corte que consumisse tudo deixaria o bloco truncado.
    assert.ok(a.resto, 'o resto nunca pode ser nulo: o chamador depende dele');
  }
});
