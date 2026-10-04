// filepath: web/src/bancada.ts
// ============================================================================
// BANCADA (ligação) — põe o estado de `bancada.mjs` na tela.
//
// O tema, a revista e os dois painéis têm controles independentes.
//
// O trilho mostra o bloco selecionado. Quem diz qual é o bloco é a lista da
// esquerda (`#lista-blocos`), e é ela que este módulo observa — assim nada aqui
// precisa conhecer o paginador nem o inspetor.
//
// Este arquivo NÃO é importado pelo app.js de propósito: a bancada é
// independente do documento. `index.html` carrega os dois módulos.
// ============================================================================

import {
  CHAVE_BANCADA,
  atributosDaBancada,
  alternarPainel,
  alternarPainelEsq,
  alternarRevista,
  alternarTema,
  letraDoBloco,
  normalizarBancada,
  painelRecolhido,
  painelEsqRecolhido,
  revistaLigada,
  temaEscuro,
} from './bancada.mts';

const $ = <T extends HTMLElement = HTMLElement>(seletor: string): T | null =>
  document.querySelector<T>(seletor);

const elRaiz = document.documentElement;
const elTema = $('#tema');
const elRevista = $('#revista');
const elRecolher = $('#recolher-painel');
const elAbrir = $('#abrir-painel');
const elRecolherEsq = $('#recolher-painel-esq');
const elAbrirEsq = $('#abrir-painel-esq');
const elMarca = $('#trilho-marca');
const elRotulo = $('#trilho-rotulo');
const elLista = $('#lista-blocos');

/** Estado da bancada. Só `aplicar()` troca de valor. */
let estado = normalizarBancada(lerSalvo());

function lerSalvo(): string | null {
  try {
    return localStorage.getItem(CHAVE_BANCADA);
  } catch {
    return null;   // modo privado: sem persistência, e sem quebrar o boot
  }
}

function salvar(): void {
  try {
    localStorage.setItem(CHAVE_BANCADA, JSON.stringify(estado));
  } catch { /* cota cheia ou modo privado: a bancada funciona sem lembrar */ }
}

/** Aplica o estado da bancada ao DOM e aos controles. */
function aplicar(): void {
  for (const [nome, valor] of Object.entries(atributosDaBancada(estado))) {
    elRaiz.setAttribute(nome, valor);
  }

  const escuro = temaEscuro(estado);
  const elValorTema = $('#valor-tema');
  if (elValorTema) elValorTema.textContent = escuro ? 'Bancada escura' : 'Editorial claro';
  elTema?.setAttribute('aria-pressed', String(escuro));
  elTema?.setAttribute('aria-checked', String(escuro));
  if (elTema) {
    elTema.title = escuro
      ? 'Voltar para a bancada clara (Editorial claro)'
      : 'Bancada escura: chrome grafite, a folha como única coisa clara da tela';
  }

  const recolhido = painelRecolhido(estado);
  elRecolher?.setAttribute('aria-expanded', String(!recolhido));
  elAbrir?.setAttribute('aria-expanded', String(!recolhido));
  const esquerdoRecolhido = painelEsqRecolhido(estado);
  elRecolherEsq?.setAttribute('aria-expanded', String(!esquerdoRecolhido));
  elAbrirEsq?.setAttribute('aria-expanded', String(!esquerdoRecolhido));

  const revista = revistaLigada(estado);
  elRevista?.setAttribute('aria-pressed', String(revista));
  elRevista?.setAttribute('aria-checked', String(revista));
  const elValorRevista = $('#valor-revista');
  if (elValorRevista) elValorRevista.textContent = revista ? 'Ligado' : 'Desligado';
  if (elRevista) {
    elRevista.title = revista
      ? 'Modo revista ligado: páginas 1–2, 3–4 e seguintes lado a lado. '
        + 'As páginas pares têm as colunas espelhadas. Clique para voltar às folhas individuais.'
      : 'Modo revista: mostra duas páginas lado a lado e espelha as colunas nas páginas pares.';
  }
  salvar();
}

/** O bloco selecionado, lido da lista da esquerda. */
function blocoSelecionado(): string {
  const linha = elLista?.querySelector('li[aria-selected="true"] .rot b');
  return linha?.textContent?.trim() ?? '';
}

/** O trilho diz o que está selecionado; sem isto ele é uma coluna anônima. */
function pintarTrilho(): void {
  const rotulo = blocoSelecionado();
  if (elMarca) elMarca.textContent = letraDoBloco(rotulo);
  if (elRotulo) elRotulo.textContent = rotulo;
  if (elMarca) elMarca.title = rotulo ? `Bloco selecionado: ${rotulo}` : 'Nenhum bloco selecionado';
}

elTema?.addEventListener('click', () => {
  estado = alternarTema(estado);
  aplicar();
});

elRevista?.addEventListener('click', () => {
  const area = $('.area');
  const folhas = [...document.querySelectorAll<HTMLElement>('#paginas .papel')];
  const centro = area
    ? area.getBoundingClientRect().top + area.clientHeight / 2
    : Number.NaN;
  const visivel = folhas.reduce<{ folha: HTMLElement; distancia: number } | null>((melhor, folha) => {
    const r = folha.getBoundingClientRect();
    const distancia = Math.abs((r.top + r.bottom) / 2 - centro);
    return !melhor || distancia < melhor.distancia ? { folha, distancia } : melhor;
  }, null);
  estado = alternarRevista(estado);
  aplicar();
  window.dispatchEvent(new CustomEvent('artbook:revista', {
    detail: { pagina: visivel?.folha.dataset.pagina },
  }));
});

elRecolher?.addEventListener('click', () => {
  estado = alternarPainel(estado);
  aplicar();
});

elAbrir?.addEventListener('click', () => {
  estado = alternarPainel(estado);
  aplicar();
});

elRecolherEsq?.addEventListener('click', () => {
  estado = alternarPainelEsq(estado);
  aplicar();
});

elAbrirEsq?.addEventListener('click', () => {
  estado = alternarPainelEsq(estado);
  aplicar();
});

// A lista é redesenhada a cada render: `childList` pega a troca de linhas e
// `aria-selected` pega a troca de seleção. O trilho fica FORA da lista, então
// escrever nele não redispara o observador.
if (elLista) {
  new MutationObserver(pintarTrilho).observe(elLista, {
    childList: true,
    subtree: true,
    attributeFilter: ['aria-selected'],
  });
}

aplicar();
pintarTrilho();
