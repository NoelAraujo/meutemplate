// filepath: web/src/ui/painel-tabs.test.mjs
// Testes PUROS do painel-tabs.mjs (Frente 3 do checklist).
//
// Os hooks de DOM (MutationObserver, criarPainelTabs) rodam só no navegador;
// aqui cobrimos as três funções puras que decidem:
//   * qual página (1-based) é a primeira em que cada bloco aparece;
//   * o texto do badge (`pág. N`);
//   * o cálculo de scroll (mesma família de retângulos do app.js).

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  idParaPaginas,
  rolarFolhaPara,
  rotuloBadge,
} from './painel-tabs.mts';

// `idParaPaginas` percorre `paginas[*].nota.itens` e `.texto.itens`. Cada item
// tem `f.base.id` (o id do bloco de origem) e o índice na lista é a página.
test('idParaPaginas devolve a PRIMEIRA página em que cada bloco aparece', () => {
  const paginas = [
    { numero: 1, nota: { itens: [] },
      texto: { itens: [{ f: { base: { id: 'a' } } }, { f: { base: { id: 'b' } } }] } },
    { numero: 2, nota: { itens: [{ f: { base: { id: 'a' } } }] }, // 'a' repete
      texto: { itens: [{ f: { base: { id: 'c' } } }] } },
    { numero: 3, nota: { itens: [] }, texto: { itens: [] } },
  ];
  const m = idParaPaginas(paginas);
  assert.equal(m.get('a'), 1); // primeira ocorrência do 'a'
  assert.equal(m.get('b'), 1);
  assert.equal(m.get('c'), 2);
});

test('idParaPaginas pula colunas vazias e arrays faltantes sem quebrar', () => {
  const m = idParaPaginas([
    { numero: 1, nota: { itens: [] }, texto: { itens: [{ f: { base: { id: 'x' } } }] } },
    { numero: 2 }, // sem nota/texto
  ]);
  assert.equal(m.size, 1);
  assert.equal(m.get('x'), 1);
});

test('idParaPaginas devolve Map vazio para entrada inválida', () => {
  assert.equal(idParaPaginas(null).size, 0);
  assert.equal(idParaPaginas(undefined!).size, 0);
  assert.equal(idParaPaginas([]).size, 0);
  assert.equal(idParaPaginas('paginas' as unknown as Parameters<typeof idParaPaginas>[0]).size, 0);
});

test('idParaPaginas cobre a coluna de notas', () => {
  const m = idParaPaginas([
    { numero: 1, nota: { itens: [{ f: { base: { id: 'n1' } } }] }, texto: { itens: [] } },
    { numero: 2, nota: { itens: [{ f: { base: { id: 'n2' } } }] }, texto: { itens: [] } },
  ]);
  assert.equal(m.get('n1'), 1);
  assert.equal(m.get('n2'), 2);
});

test('rotuloBadge formata "pág. N" e devolve vazio quando ausente', () => {
  const mapa = new Map([['x', 3], ['y', 7]]);
  assert.equal(rotuloBadge(mapa, 'x'), 'pág. 3');
  assert.equal(rotuloBadge(mapa, 'y'), 'pág. 7');
  assert.equal(rotuloBadge(mapa, 'nao-existe'), '');
  assert.equal(rotuloBadge(null, 'x'), '');
  assert.equal(rotuloBadge(mapa, null), '');
  assert.equal(rotuloBadge(mapa, undefined), '');
});

test('rolarFolhaPara centraliza a folha na área e clampa em 0', () => {
  let scrollTopFinal = null;
  const area = {
      scrollTop: 200,
      getBoundingClientRect: () => ({ top: 100, height: 600, bottom: 700, left: 0, right: 0, width: 0 }),
      scrollTo(opts: { top: number }) { scrollTopFinal = opts.top; },
    };
  // Folha já no centro → alvo 0. A área tem h=600 e top=100, então centro = 400
//   (em coords da viewport). Folha com h=100 precisa de top=350 para centro=400.
// Fórmula: alvo = scrollTop(200) + (folha.top-area.top) + folha.h/2 - area.h/2
//   = 200 + (folha.top-100) + 50 - 300
//   alvo = 0 → folha.top - 100 + 50 - 300 = -200 → folha.top = 150.
  scrollTopFinal = null;
  rolarFolhaPara(area, {
    getBoundingClientRect: () => ({ top: 150, height: 100, bottom: 250, left: 0, right: 0, width: 0 }),
  });
  assert.equal(scrollTopFinal, 0);

  // Folha abaixo do centro → rola para baixo.
  // area.scrollTop=200; (folha.top=900 - area.top=100)=800; + height/2=50;
  // - area.height/2=300 → alvo 750.
  scrollTopFinal = null;
  rolarFolhaPara(area, {
    getBoundingClientRect: () => ({ top: 900, height: 100, bottom: 1000, left: 0, right: 0, width: 0 }),
  });
  assert.equal(scrollTopFinal, 750);

  // Folha acima do centro → alvo natural negativo, clampa em 0.
  scrollTopFinal = null;
  rolarFolhaPara(area, {
    getBoundingClientRect: () => ({ top: 50, height: 100, bottom: 150, left: 0, right: 0, width: 0 }),
  });
  assert.equal(scrollTopFinal, 0);
});

test('rolarFolhaPara é no-op quando area ou folha faltam', () => {
  let chamado = false;
  const area = { scrollTop: 0, getBoundingClientRect: () => ({ top: 0, height: 100, bottom: 100, left: 0, right: 0, width: 0 }), scrollTo() { chamado = true; } };
  rolarFolhaPara(null, { getBoundingClientRect: () => ({ top: 0, height: 10, bottom: 10, left: 0, right: 0, width: 0 }) });
  rolarFolhaPara(area, null);
  assert.equal(chamado, false);
});