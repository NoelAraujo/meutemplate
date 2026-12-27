/**
 * Edição da figura direto na folha, como num editor de texto:
 *  - um clique na imagem a destaca e mostra alças nas bordas e nos cantos:
 *    arrastar uma alça muda o tamanho (a largura da figura, em % da coluna);
 *  - um duplo clique mostra a barra da figura, onde o ícone de recorte entra no
 *    modo Recortar: a imagem inteira aparece esmaecida, com a parte que fica
 *    em destaque e alças para aparar cada lado.
 *
 * O que sai daqui são dois campos do bloco — `figuraLargura` e `figuraRecorte` —,
 * os mesmos que o `.tex` e o painel LaTeX leem; por isso o código acompanha a
 * folha sem nenhum passo à parte.
 */
import * as st from '../state.ts';
import { larguraDaFigura, recorteDaFigura, textoDoRecorte } from '../blocks/registry/desenho.ts';
import type { RecorteFigura } from '../blocks/registry/desenho.ts';
import './figura-edicao.css';
import type { Posicao } from './encaixe-figura.mts';

type Alca = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const ALCAS: Alca[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const MINIMO = 0.05; // fração mínima da imagem que fica (no recorte) e da coluna (no tamanho)
type Caixa = { x: number; y: number; w: number; h: number };

export interface OpcoesFiguraEdicao {
  /** Grava campos do bloco num único passo do histórico e redesenha. */
  aplicar(id: string, campos: Record<string, unknown>): void;
  permitido(): boolean;
  /** Largura (0–1 da coluna) enquanto o ponteiro arrasta; o inspetor acompanha ao vivo. */
  aoRedimensionar?(id: string, fracao: number): void;
  /** 'a4' | '14x21' nos perfis do Livro Editorial; null nos demais. */
  formato?(): 'a4' | '14x21' | null;
  posicionar?(id: string, posicao: Posicao): void;
  /** O capítulo da foto tem coluna lateral. */
  temLateral?(id: string): boolean;
}

const ICONE_RECORTE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>';
const ICONE_REDEFINIR = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
const ICONE_ENQUADRAR = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg>';
const ICONE_OK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

const ICONES_POSICAO: Record<Posicao, string> = {
  texto: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="6" y="8" width="12" height="8" rx="1" fill="currentColor" stroke="none"/><path d="M4 4h16M4 20h16"/></svg>',
  esquerda: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="9" height="9" rx="1" fill="currentColor" stroke="none"/><path d="M15 6h6M15 11h6M3 18h18"/></svg>',
  direita: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="12" y="5" width="9" height="9" rx="1" fill="currentColor" stroke="none"/><path d="M3 6h6M3 11h6M3 18h18"/></svg>',
  larga: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="7" width="18" height="9" rx="1" fill="currentColor" stroke="none"/><path d="M3 3h18M3 20h18"/></svg>',
  quadro: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="14" width="18" height="7" rx="1" fill="currentColor" stroke="none"/><path d="M3 4h18M3 9h18"/></svg>',
  lateral: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="3" width="6" height="18" rx="1" fill="currentColor" stroke="none"/><path d="M13 6h8M13 12h8M13 18h8"/></svg>',
};
const ROTULOS_POSICAO: Record<Posicao, string> = {
  texto: 'No texto', esquerda: 'Foto à esquerda, texto em volta', direita: 'Foto à direita, texto em volta',
  larga: 'Largura da página', quadro: 'Quadro ao pé da página', lateral: 'Coluna lateral',
};

const limitar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function editarFigura(paginas: HTMLElement, area: HTMLElement, { aplicar, permitido, aoRedimensionar, formato, posicionar, temLateral }: OpcoesFiguraEdicao) {
  const raiz = document.createElement('div');
  raiz.className = 'figura-edicao';
  raiz.hidden = true;
  const fantasma = document.createElement('div');
  fantasma.className = 'fe-fantasma';
  const imgEsmaecida = document.createElement('img');
  const imgClara = document.createElement('img');
  imgEsmaecida.alt = imgClara.alt = '';
  imgEsmaecida.draggable = imgClara.draggable = false;
  fantasma.append(imgEsmaecida, imgClara);
  const caixa = document.createElement('div');
  caixa.className = 'fe-caixa';
  const selo = document.createElement('div');
  selo.className = 'fe-selo';
  selo.hidden = true;
  const barra = document.createElement('div');
  barra.className = 'fe-barra';
  barra.setAttribute('role', 'toolbar');
  barra.setAttribute('aria-label', 'Figura');
  const alcas = new Map<Alca, HTMLElement>();
  for (const a of ALCAS) {
    const el = document.createElement('div');
    el.className = `fe-alca fe-alca-${a}`;
    el.dataset.alca = a;
    alcas.set(a, el);
  }
  raiz.append(fantasma, caixa, ...alcas.values(), selo, barra);
  area.append(raiz);

  let id: string | null = null;
  let recortando = false;
  let enquadrando = false;
  let comBarra = false;
  /** Durante o arrasto: a caixa que vale agora, em coordenadas da área. */
  let arrasto: { caixa: Caixa; moldura: Caixa; pct: number } | null = null;

  const bloco = () => (id ? st.blocoPorId(id) : null);
  const imagemWrap = (): HTMLElement | null => {
    if (!id) return null;
    for (const el of paginas.querySelectorAll<HTMLElement>(`figure.figura[data-id="${CSS.escape(id)}"] .figura-imagem-wrap`)) {
      const r = el.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) return el;
    }
    return null;
  };
  const aCaixa = (r: DOMRect): Caixa => {
    const a = area.getBoundingClientRect();
    return { x: r.left - a.left + area.scrollLeft, y: r.top - a.top + area.scrollTop, w: r.width, h: r.height };
  };
  const pos = (el: HTMLElement, c: Caixa) => {
    el.style.left = `${c.x}px`; el.style.top = `${c.y}px`; el.style.width = `${c.w}px`; el.style.height = `${c.h}px`;
  };

  function fechar() {
    id = null; recortando = false; enquadrando = false; comBarra = false; arrasto = null;
    raiz.hidden = true;
  }

  /** Quanto da imagem inteira a caixa visível mostra e onde a imagem inteira cai. */
  function imagemInteira(visivel: Caixa, r: RecorteFigura | null): Caixa {
    const vx = 1 - (r?.e ?? 0) - (r?.d ?? 0), vy = 1 - (r?.c ?? 0) - (r?.b ?? 0);
    const w = visivel.w / vx, h = visivel.h / vy;
    return { x: visivel.x - (r?.e ?? 0) * w, y: visivel.y - (r?.c ?? 0) * h, w, h };
  }

  function desenhar() {
    const b = bloco();
    const wrap = imagemWrap();
    if (!id || !b || st.selecao !== id || !wrap || !permitido()) { raiz.hidden = true; return; }
    raiz.hidden = false;
    const visivel = arrasto && !recortando ? arrasto.caixa : aCaixa(wrap.getBoundingClientRect());
    const recorte = recorteDaFigura(b.dados);
    const inteira = imagemInteira(aCaixa(wrap.getBoundingClientRect()), recorte);
    // No modo Recortar a caixa é a do recorte em curso; fora dele, a da imagem.
    const aparada = recortando ? (arrasto?.caixa ?? visivel) : visivel;
    pos(caixa, aparada);
    raiz.classList.toggle('recortando', recortando);
    raiz.classList.toggle('enquadrando', enquadrando);
    fantasma.hidden = !recortando;
    if (recortando) {
      pos(fantasma, inteira);
      const src = wrap.querySelector('img')?.getAttribute('src') ?? '';
      if (imgEsmaecida.getAttribute('src') !== src) { imgEsmaecida.src = src; imgClara.src = src; }
      const t = aparada.y - inteira.y, l = aparada.x - inteira.x;
      imgClara.style.clipPath = `inset(${t}px ${inteira.w - l - aparada.w}px ${inteira.h - t - aparada.h}px ${l}px)`;
    }
    for (const [a, el] of alcas) {
      const x = a.includes('w') ? aparada.x : a.includes('e') ? aparada.x + aparada.w : aparada.x + aparada.w / 2;
      const y = a.includes('n') ? aparada.y : a.includes('s') ? aparada.y + aparada.h : aparada.y + aparada.h / 2;
      el.style.left = `${x}px`; el.style.top = `${y}px`;
    }
    barra.hidden = !comBarra && !recortando;
    if (!barra.hidden) {
      montarBarra(b.dados);
      const acima = aparada.y > 52;
      barra.style.left = `${aparada.x + aparada.w / 2}px`;
      barra.style.top = `${acima ? aparada.y - 8 : aparada.y + aparada.h + 8}px`;
      barra.dataset.lado = acima ? 'acima' : 'abaixo';
    }
  }

  function botao(rotulo: string, icone: string, aoClicar: () => void, texto = ''): HTMLButtonElement {
    const el = document.createElement('button');
    el.type = 'button';
    el.title = rotulo;
    el.setAttribute('aria-label', rotulo);
    el.innerHTML = icone + (texto ? `<span>${texto}</span>` : '');
    el.addEventListener('pointerdown', (e) => e.preventDefault());
    el.addEventListener('click', aoClicar);
    return el;
  }

  function montarBarra(dados: Record<string, unknown>) {
    const livro = formato?.() ?? null;
    const atual: Posicao = dados.posicaoEditorial === 'faixa' ? 'quadro' : dados.posicaoEditorial === 'lateral' ? 'lateral'
      : (String(dados.figuraPosicao ?? '') || 'texto') as Posicao;
    const cortada = !!livro && (atual === 'larga' || !!dados.galeria);
    const chave = `${recortando}|${enquadrando}|${!!recorteDaFigura(dados)}|${String(dados.figuraLargura ?? '')}|${livro}|${atual}|${cortada}|${id}`;
    if (barra.dataset.chave === chave) return;
    barra.dataset.chave = chave;
    barra.replaceChildren();
    if (recortando) {
      barra.append(botao('Concluir o recorte (Enter)', ICONE_OK, () => { recortando = false; arrasto = null; desenhar(); }, 'Concluir'));
      return;
    }
    if (enquadrando) {
      barra.append(botao('Concluir o enquadramento (Enter)', ICONE_OK, () => { enquadrando = false; desenhar(); }, 'Arraste a foto e conclua'));
      return;
    }
    if (livro && posicionar) {
      const opcoes: Posicao[] = ['texto', 'esquerda', 'direita',
        ...(livro === 'a4' ? ['larga', 'quadro'] as Posicao[] : []),
        ...(livro === 'a4' && id && temLateral?.(id) ? ['lateral'] as Posicao[] : [])];
      for (const posicao of opcoes) {
        const el = botao(ROTULOS_POSICAO[posicao], ICONES_POSICAO[posicao], () => {
          if (id) posicionar(id, posicao);
          queueMicrotask(agendarDesenho);
        });
        el.setAttribute('aria-pressed', String(posicao === atual && !dados.galeria));
        barra.append(el);
      }
      if (cortada) {
        barra.append(botao('Escolher a parte da foto que fica à vista', ICONE_ENQUADRAR,
          () => { enquadrando = true; desenhar(); }, 'Enquadrar'));
      }
    }
    barra.append(botao('Recortar a figura', ICONE_RECORTE, entrarNoRecorte, 'Recortar'));
    if (recorteDaFigura(dados) || String(dados.figuraLargura ?? '').trim()) {
      barra.append(botao('Voltar ao tamanho e à imagem originais', ICONE_REDEFINIR, () => {
        if (id) aplicar(id, { figuraLargura: '', figuraRecorte: '' });
        queueMicrotask(agendarDesenho);
      }, 'Redefinir'));
    }
  }

  function entrarNoRecorte() {
    const b = bloco();
    const img = imagemWrap()?.querySelector('img');
    if (!id || !b || !img) return;
    // O recorte só se desenha com a proporção da imagem: se o bloco ainda não a tem, mede agora.
    if (!(Number(b.dados.imagemLargura) > 0 && Number(b.dados.imagemAltura) > 0)) {
      if (!img.naturalWidth || !img.naturalHeight) return;
      aplicar(id, { imagemLargura: img.naturalWidth, imagemAltura: img.naturalHeight });
    }
    recortando = true;
    comBarra = false;
    barra.dataset.chave = '';
    agendarDesenho();
  }

  // ---- arrasto das alças ---------------------------------------------------
  function comecarArrasto(e: PointerEvent, alca: Alca) {
    const b = bloco();
    const wrap = imagemWrap();
    if (!id || !b || !wrap || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const alvo = e.currentTarget as HTMLElement;
    alvo.setPointerCapture(e.pointerId);
    const moldura = wrap.closest<HTMLElement>('.figura-moldura');
    const recorte = recorteDaFigura(b.dados);
    const inicio = aCaixa(wrap.getBoundingClientRect());
    const largura = larguraDaFigura(b.dados);
    const coluna = (moldura?.getBoundingClientRect().width ?? inicio.w) / largura;
    const inteira = imagemInteira(inicio, recorte);
    // Moldura centrada (uma coluna): a figura cresce para os dois lados, e a borda arrastada anda a metade.
    const pai = moldura?.parentElement?.getBoundingClientRect();
    const mr = moldura?.getBoundingClientRect();
    const centrada = !!(pai && mr && mr.width < pai.width - 4 && Math.abs((mr.left - pai.left) - (pai.right - mr.right)) < 3);
    const dirX = alca.includes('e') ? 1 : alca.includes('w') ? -1 : 0;
    const dirY = alca.includes('s') ? 1 : alca.includes('n') ? -1 : 0;
    const x0 = e.clientX, y0 = e.clientY;
    selo.hidden = false;

    const mover = (ev: PointerEvent) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (recortando) {
        // As bordas só andam dentro da imagem inteira e deixam ao menos 5% dela.
        let { x, y, w, h } = inicio;
        if (dirX > 0) w = limitar(inicio.w + dx, inteira.w * MINIMO, inteira.x + inteira.w - inicio.x);
        if (dirX < 0) { const nx = limitar(inicio.x + dx, inteira.x, inicio.x + inicio.w - inteira.w * MINIMO); w = inicio.x + inicio.w - nx; x = nx; }
        if (dirY > 0) h = limitar(inicio.h + dy, inteira.h * MINIMO, inteira.y + inteira.h - inicio.y);
        if (dirY < 0) { const ny = limitar(inicio.y + dy, inteira.y, inicio.y + inicio.h - inteira.h * MINIMO); h = inicio.y + inicio.h - ny; y = ny; }
        arrasto = { caixa: { x, y, w, h }, moldura: inicio, pct: 0 };
        selo.textContent = `${Math.round(w / inteira.w * 100)}% × ${Math.round(h / inteira.h * 100)}%`;
      } else {
        // Redimensionar mantém a proporção: vale o eixo que o ponteiro mais andou.
        const razao = inicio.w / inicio.h;
        const viaX = inicio.w + dirX * dx * (centrada ? 2 : 1);
        const viaY = (inicio.h + dirY * dy) * razao;
        const nova = dirX && dirY ? (Math.abs(viaX - inicio.w) >= Math.abs(viaY - inicio.w) ? viaX : viaY) : dirX ? viaX : viaY;
        const pct = limitar(nova / coluna, MINIMO, 1);
        const w = pct * coluna, h = w / razao;
        arrasto = { caixa: { x: dirX < 0 ? inicio.x + inicio.w - w : inicio.x, y: dirY < 0 ? inicio.y + inicio.h - h : inicio.y, w, h }, moldura: inicio, pct };
        selo.textContent = `${Math.round(pct * 100)}% da coluna`;
        // A folha acompanha na hora; o que fica gravado é só o valor final.
        if (moldura) moldura.style.maxWidth = `${(pct * 100).toFixed(2)}%`;
        wrap.classList.add('figura-escalada');
        if (id) aoRedimensionar?.(id, pct);
        // A caixa é a da figura de verdade, onde quer que o layout a ponha.
        arrasto.caixa = aCaixa(wrap.getBoundingClientRect());
      }
      desenhar();
      const c = arrasto.caixa;
      selo.style.left = `${c.x + c.w / 2}px`;
      selo.style.top = `${c.y + c.h + 10}px`;
    };
    const soltar = () => {
      alvo.removeEventListener('pointermove', mover);
      alvo.removeEventListener('pointerup', soltar);
      alvo.removeEventListener('pointercancel', soltar);
      selo.hidden = true;
      const fim = arrasto;
      arrasto = null;
      if (!fim || !id) { desenhar(); return; }
      if (recortando) {
        const c = fim.caixa;
        const novo: RecorteFigura = {
          e: (c.x - inteira.x) / inteira.w, c: (c.y - inteira.y) / inteira.h,
          d: (inteira.x + inteira.w - c.x - c.w) / inteira.w, b: (inteira.y + inteira.h - c.y - c.h) / inteira.h,
        };
        for (const k of ['e', 'c', 'd', 'b'] as const) novo[k] = Math.max(0, Math.round(novo[k] * 1000) / 1000);
        // A imagem não muda de escala: a parte que fica ocupa só o que ocupava na folha.
        const pct = limitar(c.w / coluna, MINIMO, 1);
        aplicar(id, { figuraRecorte: textoDoRecorte(novo), figuraLargura: String(Math.round(pct * 100)) });
      } else {
        aplicar(id, { figuraLargura: String(Math.round(fim.pct * 100)) });
      }
      agendarDesenho();
    };
    alvo.addEventListener('pointermove', mover);
    alvo.addEventListener('pointerup', soltar);
    alvo.addEventListener('pointercancel', soltar);
  }
  paginas.addEventListener('figura-largura-ao-vivo', () => agendarDesenho());
  for (const [a, el] of alcas) el.addEventListener('pointerdown', (e) => comecarArrasto(e, a));

  // ---- quando aparece ------------------------------------------------------
  let quadro = 0;
  function agendarDesenho() {
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(() => { quadro = 0; if (!arrasto) desenhar(); });
  }

  const figuraDoEvento = (e: Event): { id: string; wrap: HTMLElement } | null => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (alvo?.closest('[contenteditable="true"], button, input, textarea, select, a')) return null;
    const wrap = alvo?.closest<HTMLElement>('figure.figura:not([data-celula-tipo]) .figura-imagem-wrap');
    const dono = wrap?.closest<HTMLElement>('figure.figura')?.dataset.id;
    return wrap && dono ? { id: dono, wrap } : null;
  };

  paginas.addEventListener('click', (e) => {
    if (!permitido()) return;
    const f = figuraDoEvento(e);
    if (!f) return;
    if (id !== f.id) { id = f.id; recortando = false; enquadrando = false; comBarra = false; barra.dataset.chave = ''; }
    // No Livro Editorial as posições aparecem já no primeiro clique.
    if (formato?.()) comBarra = true;
    agendarDesenho();
  });
  // Em captura: o editor de etiquetas também escuta o duplo clique na figura.
  paginas.addEventListener('dblclick', (e) => {
    if (!permitido()) return;
    const f = figuraDoEvento(e);
    if (!f) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    id = f.id;
    comBarra = true;
    barra.dataset.chave = '';
    window.getSelection()?.removeAllRanges();
    agendarDesenho();
  }, true);
  document.addEventListener('pointerdown', (e) => {
    if (!id) return;
    const alvo = e.target as Node;
    if (raiz.contains(alvo) || (alvo instanceof Element && alvo.closest('figure.figura .figura-imagem-wrap'))) return;
    fechar();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (!id || raiz.hidden) return;
    if (recortando && (e.key === 'Escape' || e.key === 'Enter')) {
      e.preventDefault(); e.stopPropagation();
      recortando = false; arrasto = null; barra.dataset.chave = ''; desenhar();
    } else if (enquadrando && (e.key === 'Escape' || e.key === 'Enter')) {
      e.preventDefault(); e.stopPropagation();
      enquadrando = false; desenhar();
    } else if (e.key === 'Escape' && comBarra) { comBarra = false; desenhar(); }
  }, true);
  area.addEventListener('scroll', agendarDesenho, { passive: true });
  window.addEventListener('resize', agendarDesenho);
  // A folha é redesenhada a cada edição, e a seleção muda de bloco: acompanha.
  new MutationObserver(agendarDesenho).observe(paginas, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-sel', 'style'] });
}
