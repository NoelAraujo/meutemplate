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
  LARGURA_ESQ_PADRAO,
  atributosDaBancada,
  alternarPainel,
  alternarPainelEsq,
  alternarRevista,
  alternarTema,
  letraDoBloco,
  limitesPainelEsq,
  normalizarBancada,
  painelRecolhido,
  painelEsqRecolhido,
  redimensionarPainelEsq,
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
const elBancada = $('.app');
const elPainelEsq = $('.painel-esq');
const elDivisorEsq = $('#divisor-painel-esq');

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
  if (elValorTema) elValorTema.textContent = escuro ? 'Ligado' : 'Desligado';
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

  const revista = elRaiz.dataset.bancada === 'sim'
    ? elRaiz.dataset.paginasPares === 'sim' : revistaLigada(estado);
  elRevista?.setAttribute('aria-pressed', String(revista));
  elRevista?.setAttribute('aria-checked', String(revista));
  const elValorRevista = $('#valor-revista');
  if (elValorRevista) elValorRevista.textContent = revista ? 'Ligado' : 'Desligado';
  if (elRevista) {
    elRevista.title = elRaiz.dataset.bancada === 'sim'
      ? 'Mostra duas páginas lado a lado quando houver espaço, sem alterar o documento.'
      : revista
      ? 'Modo revista ligado: páginas 1–2, 3–4 e seguintes lado a lado. '
        + 'As páginas pares têm as colunas espelhadas. Clique para voltar às folhas individuais.'
      : 'Modo revista: mostra duas páginas lado a lado e espelha as colunas nas páginas pares.';
  }
  aplicarLarguraEsq();
  salvar();
}

/**
 * Escreve a largura do painel esquerdo na bancada e no puxador.
 *
 * A largura salva passa de novo pelo teto porque ele é ao vivo (25% da bancada
 * de agora): numa janela estreitada o valor antigo não pode virar um painel
 * maior que a folha. `larguraEsq` continua guardando o valor pedido, então
 * alargar a janela de volta devolve o painel ao tamanho que o usuário escolheu.
 */
function aplicarLarguraEsq(): void {
  const espaco = elBancada?.clientWidth ?? 0;
  if (espaco > 0) {
    const { min, max } = limitesPainelEsq(espaco);
    const presa = Math.min(Math.max(estado.larguraEsq, min), max);
    elBancada!.style.setProperty('--ui-painel-esq', `${presa}px`);
    if (elDivisorEsq) {
      elDivisorEsq.setAttribute('aria-valuemin', String(min));
      elDivisorEsq.setAttribute('aria-valuemax', String(max));
      elDivisorEsq.setAttribute('aria-valuenow', String(presa));
    }
    return;
  }
  // Sem bancada medida (montagem fora da tela): solta o valor como veio.
  elBancada?.style.setProperty('--ui-painel-esq', `${estado.larguraEsq}px`);
}

/** Largura da bancada inteira — painel esquerdo + folha. */
function espacoDaBancada(): number {
  return elBancada?.clientWidth ?? window.innerWidth;
}

/**
 * Arrasto do puxador. A largura nova é a posição do ponteiro medida a partir da
 * borda esquerda da bancada; a função pura prende em 25%.
 *
 * O movimento é coalescido num quadro (`requestAnimationFrame`): com ponteiro
 * de alta taxa, `pointermove` dispara mais de 100× por segundo e cada quadro
 * redesenharia a grade inteira. Um arrasto que termina no mesmo quadro em que
 * começou (clique seco) aplica o valor direto, sem esperar o quadro.
 */
function ligarArrastoDoDivisor(): void {
  if (!elDivisorEsq || !elBancada) return;

  let pendente: { largura: number; gravar: boolean } | null = null;
  let quadro = 0;

  function desenhar(): void {
    quadro = 0;
    if (!pendente) return;
    const { largura, gravar } = pendente;
    pendente = null;
    const proximo = redimensionarPainelEsq(estado, largura, espacoDaBancada());
    if (proximo.larguraEsq === estado.larguraEsq) return;   // já está neste px
    estado = proximo;
    aplicarLarguraEsq();
    if (gravar) salvar();
  }

  function agendar(largura: number, gravar: boolean): void {
    pendente = { largura, gravar };
    quadro ||= requestAnimationFrame(desenhar);
  }

  function encerrar(): void {
    if (quadro) cancelAnimationFrame(quadro);
    elRaiz.removeAttribute('data-divisor-esq');
    desenhar();   // o último movimento pode estar no quadro cancelado
    aplicar();    // confere ARIA e grava
  }

  elDivisorEsq.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.button !== 0) return;   // só o botão principal arrasta
    e.preventDefault();           // sem seleção de texto durante o arrasto
    elDivisorEsq!.setPointerCapture(e.pointerId);
    elRaiz.setAttribute('data-divisor-esq', 'arrastando');
  });

  elDivisorEsq.addEventListener('pointermove', (e: PointerEvent) => {
    if (!elDivisorEsq!.hasPointerCapture(e.pointerId)) return;
    const origem = elPainelEsq?.getBoundingClientRect().left ?? elBancada!.getBoundingClientRect().left;
    agendar(e.clientX - origem, false);
  });

  const soltar = (e: PointerEvent): void => {
    if (!elDivisorEsq!.hasPointerCapture(e.pointerId)) return;
    elDivisorEsq!.releasePointerCapture(e.pointerId);
    encerrar();
  };
  elDivisorEsq.addEventListener('pointerup', soltar);
  elDivisorEsq.addEventListener('pointercancel', soltar);

  // Teclado: o mesmo gesto sem ponteiro (setas = 16px, com Shift = 64px).
  elDivisorEsq.addEventListener('keydown', (e: KeyboardEvent) => {
    const { min, max } = limitesPainelEsq(espacoDaBancada());
    const passo = e.shiftKey ? 64 : 16;
    let largura: number | null = null;
    if (e.key === 'ArrowLeft') largura = estado.larguraEsq - passo;
    else if (e.key === 'ArrowRight') largura = estado.larguraEsq + passo;
    else if (e.key === 'Home') largura = min;
    else if (e.key === 'End') largura = max;
    if (largura === null) return;
    e.preventDefault();
    estado = redimensionarPainelEsq(estado, largura, espacoDaBancada());
    aplicar();
  });

  // Duplo clique volta ao padrão — sem isto, "desarrastar" o painel exigiria
  // acertar o pixel do valor original.
  elDivisorEsq.addEventListener('dblclick', () => {
    estado = redimensionarPainelEsq(estado, LARGURA_ESQ_PADRAO, espacoDaBancada());
    aplicar();
  });

  // Girar o celular ou redimensionar a janela muda o teto: reaplica o valor
  // salvo para o painel nunca ficar acima de 25% da bancada de agora. O teto
  // muda a cada evento: a grade não deve animar atrás do ponteiro.
  let quadroResize = 0;
  window.addEventListener('resize', () => {
    elRaiz.setAttribute('data-painel-sem-anim', '');
    aplicarLarguraEsq();
    cancelAnimationFrame(quadroResize);
    quadroResize = requestAnimationFrame(() => elRaiz.removeAttribute('data-painel-sem-anim'));
  });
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
  if (elRaiz.dataset.bancada === 'sim') {
    window.dispatchEvent(new Event('artbook:alternar-pares'));
    return;
  }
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

ligarArrastoDoDivisor();
aplicar();
pintarTrilho();
// Só depois do primeiro desenho as transições dos painéis valem: o estado salvo
// (e o boot do editor) não pode aparecer animando.
requestAnimationFrame(() => requestAnimationFrame(() => {
  elRaiz.setAttribute('data-painel-anim', 'sim');
}));
