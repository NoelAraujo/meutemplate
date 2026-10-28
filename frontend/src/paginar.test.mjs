// filepath: web/src/paginar.test.mjs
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
// DOM falso: ver test-dom.mts. A altura é falsa de propósito — proporcional às
// linhas de texto que o HTML ocuparia, com ruído determinístico de ±3px.
// ---------------------------------------------------------------------------
import { instalarDomFalso } from './test-dom.mts';

instalarDomFalso();

import test from 'node:test';
import assert from 'node:assert/strict';

// Import dinâmico: precisa vir DEPOIS de o DOM falso existir.
const { fatiaDePalavras, fatiaDeLinhas, fatiaDeItens, fatiaDeLinhasDeTabela, medir } = await import('./paginar.ts');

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
  const f = fatiaDePalavras({
    base: { tipo: 'paragrafo', classe: 'par', ctx: null },
    itens: itensDePalavras(n), de, ate, continua,
  });
  f.largura = LARGURA;
  return f;
}
function codigo(n, de = 0, ate = n) {
  const f = fatiaDeLinhas({
    base: { tipo: 'codigo', quebra: true, titulo: '', credito: '' },
    linhas: linhasDeCodigo(n), de, ate,
  });
  f.largura = LARGURA;
  return f;
}
function lista(n, de = 0, ate = n, ordenada = true) {
  const f = fatiaDeItens({
    base: { tipo: 'lista', ordenada },
    itens: itensDeLista(n), de, ate,
  });
  f.largura = LARGURA;
  return f;
}
/**
 * Fatia de tabela como o bloco a monta: o cabeçalho repete em toda parte, a
 * legenda só existe na última e `de`/`ate` contam linhas de DADOS.
 */
function tabela(n, de = 0, ate = n) {
  const linhas = Array.from({ length: n }, (_, i) => `linha ${i} & valor ${i} & outro ${i}`);
  const montar = (a, b) => `<figure class="tabela${a > 0 ? ' tabela-continuacao' : ''}">`
    + '<table><thead><tr><th>cabeçalho</th></tr></thead><tbody>'
    + linhas.slice(a, b).map((l) => `<tr><td>${l}</td></tr>`).join('')
    + '</tbody></table>'
    + (b >= n ? '<figcaption class="legenda">legenda</figcaption>' : '')
    + '</figure>';
  const f = fatiaDeLinhasDeTabela({ base: { tipo: 'tabela' }, de, ate, montar });
  f.largura = LARGURA;
  return f;
}

/**
 * Primeiro `espaco` do intervalo em que o corte existe. Evita número mágico:
 * um `espaco` fixo deixa de produzir corte quando a medida (ou o CSS) muda.
 */
function espacoQueCorta(f, de = 12, ate = 400, passo = 1) {
  for (let e = de; e <= ate; e += passo) if (f.fatiar(e)) return e;
  return null;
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
  const f = paragrafo(40, 0, 40, false);
  const corte = f.fatiar(espacoQueCorta(f));
  assert.ok(corte);
  assert.match(corte.parte.html, /text-align-last:justify/);
  // O resto carrega `data-continuacao-de` (o separador que a edição usa para
  // rejuntar a continuação); o que NÃO pode haver é o `text-align-last:justify`.
  assert.match(corte.resto.html, /^<p class="par"(?:\s[^>]*)?>/u, 'o resto não deve justificar a última linha');
  assert.doesNotMatch(corte.resto.html, /text-align-last:justify/u);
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
      const html = fatiaDeLinhas({ base: { quebra: true }, linhas: linhasDeCodigo(20), de: 0, ate: n }).html;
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
// Tabela
// ---------------------------------------------------------------------------

/** Linhas de dados desenhadas na fatia (o cabeçalho usa `<th>`, não conta). */
const linhasDaTabela = (html) => (html.match(/<tr><td>/g) || []).length;

test('tabela: o corte reparte as linhas em ordem e o cabeçalho se repete', () => {
  let cortes = 0;
  for (let espaco = 20; espaco <= 220; espaco += 3) {
    const corte = tabela(20).fatiar(espaco);
    if (!corte) continue;
    cortes += 1;
    const naParte = linhasDaTabela(corte.parte.html);
    assert.equal(naParte + linhasDaTabela(corte.resto.html), 20,
      `espaco=${espaco}: linha perdida ou repetida`);
    assert.ok(naParte >= 1 && linhasDaTabela(corte.resto.html) >= 1,
      `espaco=${espaco}: um dos lados ficou sem linha de dados`);
    // O cabeçalho é o que faz a continuação legível: sem ele a tabela da página
    // seguinte sai sem títulos de coluna.
    for (const parte of [corte.parte, corte.resto]) {
      assert.match(parte.html, /<thead><tr><th>cabeçalho<\/th><\/tr><\/thead>/,
        `espaco=${espaco}: parte sem o cabeçalho repetido`);
    }
    assert.equal(linhasDaTabela(corte.parte.html) + linhasDaTabela(corte.resto.html),
      linhasDaTabela(tabela(20).html), `espaco=${espaco}: o corte inventou linha`);
    // A legenda pertence à tabela inteira: só a última parte a carrega.
    assert.doesNotMatch(corte.parte.html, /class="legenda"/);
    assert.match(corte.resto.html, /class="legenda"/, `espaco=${espaco}: legenda fora da última parte`);
    assert.match(corte.resto.html, /class="tabela tabela-continuacao"/);
  }
  assert.ok(cortes > 10, `esperava vários cortes possíveis, obtive ${cortes}`);
});

test('tabela: a parte cabe no espaço (o cabeçalho repetido entra na conta)', () => {
  for (let espaco = 40; espaco <= 220; espaco += 1) {
    const corte = tabela(20).fatiar(espaco);
    if (!corte) continue;
    assert.ok(medir(corte.parte.html, LARGURA).altura <= espaco,
      `espaco=${espaco}: a parte não cabe na coluna`);
  }
});

test('tabela: null quando não há como partir', () => {
  assert.equal(tabela(1).fatiar(10000), null, '1 linha não se parte (mínimo 1+1)');
  assert.equal(tabela(20).fatiar(5), null, 'sem espaço, nenhum prefixo cabe');
});

test('tabela: o corte é o maior que cabe (propriedade da busca binária)', () => {
  const f = tabela(20);
  const espaco = espacoQueCorta(f);
  const corte = f.fatiar(espaco);
  const naParte = linhasDaTabela(corte.parte.html);
  for (let n = naParte + 1; n <= 19; n += 1) {
    assert.ok(medir(tabela(20, 0, n).html, LARGURA).altura > espaco,
      `espaco=${espaco}: ${n} linhas caberiam, mas o corte parou em ${naParte}`);
  }
});

// ---------------------------------------------------------------------------
// Contrato comum às fatias
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Âncora de fim de parágrafo (o ZWSP)
// ---------------------------------------------------------------------------

/** HTML de uma fatia de parágrafo com os itens dados. */
function htmlDeItens(itens) {
  return fatiaDePalavras({
    base: { tipo: 'paragrafo', classe: 'par', ctx: null },
    itens, de: 0, ate: itens.length, continua: false,
  }).html;
}

test('parágrafo: o ZWSP do fim não abre linha vazia depois de uma equação $$', () => {
  const palavra = { txt: 'Veja', espaco: '', espacoAntes: false };
  const inline = { mat: 1, tex: 'x=1', exibicao: false, espaco: ' ', espacoAntes: true };
  const exibicao = { mat: 2, tex: 'x=1', exibicao: true, espaco: ' ', espacoAntes: true };

  // Termina em texto ou em `$…$`: a âncora continua (é onde o cursor pousa
  // quando o texto acaba numa equação, que não é selecionável por dentro).
  assert.ok(htmlDeItens([palavra]).includes('\u200b'), 'texto puro perdeu a âncora');
  assert.ok(htmlDeItens([palavra, inline]).includes('\u200b'), 'equação inline perdeu a âncora');
  // Termina em `$$…$$`: ele é display block, e qualquer inline depois dele
  // abriria uma linha vazia embaixo da fórmula (altura medida e desenhada).
  assert.ok(!htmlDeItens([palavra, exibicao]).includes('\u200b'),
    'equação em linha própria não pode ganhar a âncora: ela vira uma entrelinha vazia');
});

test('as fatias: o corte é determinístico e o fim sempre sobra para o resto', () => {
  const casos = [paragrafo(40), codigo(20), lista(20), tabela(20)];
  for (const f of casos) {
    const espaco = espacoQueCorta(f);
    assert.ok(espaco != null, `este caso (${f.tipo}) deveria produzir corte`);
    const a = f.fatiar(espaco);
    const b = f.fatiar(espaco);
    assert.equal(a.parte.html, b.parte.html, 'fatiar() não é determinístico');
    // paginar.js só descarta a fatia original quando `corte.resto` existe;
    // um corte que consumisse tudo deixaria o bloco truncado.
    assert.ok(a.resto, 'o resto nunca pode ser nulo: o chamador depende dele');
  }
});
