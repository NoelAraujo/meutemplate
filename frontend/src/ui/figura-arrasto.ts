/**
 * Livro Editorial: arrastar a própria foto, como num editor de texto. Enquanto o
 * ponteiro anda, a folha mostra onde a foto vai cair e o que ela vira ali. No
 * modo "Enquadrar" da barra da figura, o mesmo gesto escolhe a parte da foto
 * que o corte deixa à vista.
 */
import type { Encaixe } from './encaixe-figura.mts';

export interface OpcoesFiguraArrasto {
  /** 'a4' | '14x21' nos perfis do Livro Editorial; null nos demais. */
  formato(): 'a4' | '14x21' | null;
  permitido(): boolean;
  encaixar(id: string, encaixe: Encaixe): void;
  enquadrar(id: string, foco: string): void;
}

interface Area { x: number; y: number; w: number; h: number }
interface Alvo { encaixe: Encaixe; area: Area; rotulo: string }

const SEL_BLOCO = '[data-id][data-nome]';
const MINIMO_DE_ARRASTO = 6;
const limitar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const retangulo = (r: DOMRect): Area => ({ x: r.left, y: r.top, w: r.width, h: r.height });
const linha = (r: DOMRect, lado: 'antes' | 'depois'): Area => ({
  x: r.left, y: (lado === 'antes' ? r.top : r.bottom) - 2, w: r.width, h: 4,
});

export function arrastarFiguras(paginas: HTMLElement, area: HTMLElement, opcoes: OpcoesFiguraArrasto) {
  const fantasma = document.createElement('img');
  fantasma.className = 'fa-fantasma';
  fantasma.alt = '';
  const marca = document.createElement('div');
  marca.className = 'fa-marca';
  const rotulo = document.createElement('div');
  rotulo.className = 'fa-rotulo';
  fantasma.hidden = marca.hidden = rotulo.hidden = true;
  document.body.append(marca, fantasma, rotulo);

  let gesto: {
    id: string; img: HTMLImageElement; x: number; y: number; ativo: boolean;
    alvo: Alvo | null; foco: [number, number] | null; novoFoco: [number, number] | null;
  } | null = null;
  let rolagem = 0;
  let ultimo = { x: 0, y: 0 };

  /** Blocos que podem receber a foto, sem a própria e sem a abertura do capítulo. */
  const blocosEm = (raiz: ParentNode, id: string): HTMLElement[] =>
    [...raiz.querySelectorAll<HTMLElement>(SEL_BLOCO)]
      .filter((b) => b.dataset.id !== id && !b.closest('.abertura-ilustrada') && !b.classList.contains('capa')
        && !b.dataset.destinoSumario);

  function maisProximo(blocos: HTMLElement[], x: number, y: number): HTMLElement | null {
    let melhor: HTMLElement | null = null;
    let menor = Infinity;
    for (const b of blocos) {
      const r = b.getBoundingClientRect();
      if (!r.height) continue;
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      const d = dy + dx * 3; // a coluna sob o ponteiro vale mais que a vizinha
      if (d < menor) { menor = d; melhor = b; }
    }
    return melhor;
  }

  function alvoSob(x: number, y: number, id: string): Alvo | null {
    const a4 = opcoes.formato() === 'a4';
    const sob = document.elementFromPoint(x, y);
    const papel = sob?.closest<HTMLElement>('.papel');
    if (!papel || !paginas.contains(papel) || papel.querySelector('.capa')) return null;
    const mancha = papel.querySelector<HTMLElement>('.mancha');
    // O sumário é gerado dos capítulos: foto não entra nele.
    if (!mancha || mancha.querySelector('[data-destino-sumario]')) return null;
    const m = mancha.getBoundingClientRect();
    const todos = blocosEm(mancha, id);
    if (!todos.length) return null;

    const foto = sob?.closest<HTMLElement>('figure.figura[data-id]');
    if (foto && foto.dataset.id !== id && !foto.closest('.abertura-ilustrada, .ed-quadro')) {
      const r = foto.getBoundingClientRect();
      const parte = (x - r.left) / r.width;
      if (parte < 0.3 || parte > 0.7) {
        const lado = parte < 0.5 ? 'antes' : 'depois';
        return {
          encaixe: { tipo: 'fileira', alvoId: foto.dataset.id!, lado },
          area: { x: lado === 'antes' ? r.left - 3 : r.right - 3, y: r.top, w: 6, h: r.height },
          rotulo: 'Lado a lado',
        };
      }
    }

    if (a4) {
      const lateral = sob?.closest<HTMLElement>('.ed-lateral > aside');
      if (lateral) {
        const ultimoDaLateral = blocosEm(lateral, id).at(-1);
        if (ultimoDaLateral) {
          return { encaixe: { tipo: 'lateral', alvoId: ultimoDaLateral.dataset.id! },
            area: retangulo(lateral.getBoundingClientRect()), rotulo: 'Coluna lateral' };
        }
      }
      if (y > m.bottom - m.height * 0.12 && !sob?.closest('.ed-faixa')) {
        return {
          encaixe: { tipo: 'quadro', alvoId: todos.at(-1)!.dataset.id! },
          area: { x: m.left, y: m.bottom - m.height * 0.12, w: m.width, h: m.height * 0.12 },
          rotulo: 'Quadro ao pé da página',
        };
      }
      // O vão entre as duas colunas é a foto de largura inteira.
      for (const colunas of mancha.querySelectorAll<HTMLElement>('.ed-colunas')) {
        const [esq, dir] = colunas.querySelectorAll<HTMLElement>(':scope > .ed-col');
        if (!esq || !dir) continue;
        const e = esq.getBoundingClientRect(), d = dir.getBoundingClientRect(), c = colunas.getBoundingClientRect();
        const meio = (e.right + d.left) / 2;
        if (Math.abs(x - meio) > 24 || y < c.top || y > c.bottom) continue;
        const bloco = maisProximo(blocosEm(esq, id), e.left + e.width / 2, y);
        if (bloco) {
          return { encaixe: { tipo: 'larga', alvoId: bloco.dataset.id! },
            area: { x: c.left, y: bloco.getBoundingClientRect().top - 2, w: c.width, h: 4 }, rotulo: 'Largura da página' };
        }
      }
    }

    const bloco = maisProximo(todos, x, y);
    if (!bloco) return null;
    const r = bloco.getBoundingClientRect();
    const alvoId = bloco.dataset.id!;
    // Antes de um título de capítulo a foto iria para o capítulo anterior.
    const lado = y < r.top + r.height / 2 && !bloco.classList.contains('capitulo') ? 'antes' : 'depois';
    const correnteComum = bloco.classList.contains('par') && !bloco.closest('.ed-quadro');
    if (correnteComum && y >= r.top && y <= r.bottom) {
      const parte = (x - r.left) / r.width;
      if (parte < 0.3) {
        return { encaixe: { tipo: 'esquerda', alvoId }, area: { x: r.left, y: r.top, w: r.width * 0.4, h: Math.max(r.height, 60) },
          rotulo: 'Foto à esquerda, texto em volta' };
      }
      if (parte > 0.7) {
        return { encaixe: { tipo: 'direita', alvoId }, area: { x: r.right - r.width * 0.4, y: r.top, w: r.width * 0.4, h: Math.max(r.height, 60) },
          rotulo: 'Foto à direita, texto em volta' };
      }
    }
    const noQuadro = !!bloco.closest('.ed-quadro');
    return { encaixe: { tipo: 'texto', alvoId, lado }, area: linha(r, lado),
      rotulo: noQuadro ? 'Dentro do quadro' : lado === 'antes' ? 'Antes deste trecho' : 'Depois deste trecho' };
  }

  function mostrar(x: number, y: number) {
    if (!gesto) return;
    gesto.alvo = alvoSob(x, y, gesto.id);
    fantasma.style.left = `${x + 14}px`;
    fantasma.style.top = `${y + 14}px`;
    marca.hidden = rotulo.hidden = !gesto.alvo;
    if (!gesto.alvo) return;
    const a = gesto.alvo.area;
    Object.assign(marca.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${a.w}px`, height: `${a.h}px` });
    rotulo.textContent = gesto.alvo.rotulo;
    rotulo.style.left = `${x}px`;
    rotulo.style.top = `${y - 34}px`;
  }

  /** Perto da borda da área, a folha rola para alcançar outra página. */
  function rolar() {
    rolagem = 0;
    if (!gesto?.ativo || gesto.foco) return;
    const r = area.getBoundingClientRect();
    const passo = ultimo.y < r.top + 60 ? -14 : ultimo.y > r.bottom - 60 ? 14 : 0;
    if (!passo) return;
    area.scrollTop += passo;
    mostrar(ultimo.x, ultimo.y);
    rolagem = requestAnimationFrame(rolar);
  }

  /** Cada gesto termina aqui, aplicado ou não. */
  function encerrar(aplicar: boolean) {
    const g = gesto;
    if (!g) return;
    gesto = null;
    cancelAnimationFrame(rolagem);
    rolagem = 0;
    fantasma.hidden = marca.hidden = rotulo.hidden = true;
    document.body.classList.remove('arrastando-figura');
    if (!g.ativo) return;
    // O clique que vem depois do arrasto não é uma seleção.
    const engolir = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
    window.addEventListener('click', engolir, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', engolir, { capture: true }), 0);
    if (g.foco) {
      if (aplicar && g.novoFoco) opcoes.enquadrar(g.id, `${g.novoFoco[0]}% ${g.novoFoco[1]}%`);
      else g.img.style.objectPosition = `${g.foco[0]}% ${g.foco[1]}%`;
    } else if (aplicar && g.alvo) opcoes.encaixar(g.id, g.alvo.encaixe);
  }

  paginas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !opcoes.formato() || !opcoes.permitido()) return;
    const img = e.target instanceof HTMLImageElement ? e.target : null;
    const figura = img?.closest<HTMLElement>('figure.figura[data-id]:not([data-celula-tipo])');
    if (!img || !figura || figura.closest('.abertura-ilustrada')) return;
    if (document.querySelector('.figura-edicao.recortando:not([hidden])')) return;
    e.preventDefault(); // sem o arrasto nativo da imagem
    const enquadrando = !!document.querySelector('.figura-edicao.enquadrando:not([hidden])');
    const [fx, fy] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v));
    gesto = { id: figura.dataset.id!, img, x: e.clientX, y: e.clientY, ativo: false, alvo: null,
      foco: enquadrando ? [fx || 0, fy || 0] : null, novoFoco: null };
  });

  window.addEventListener('pointermove', (e) => {
    if (!gesto) return;
    const dx = e.clientX - gesto.x, dy = e.clientY - gesto.y;
    if (!gesto.ativo) {
      if (Math.hypot(dx, dy) < MINIMO_DE_ARRASTO) return;
      gesto.ativo = true;
      document.body.classList.add('arrastando-figura');
      if (!gesto.foco) { fantasma.src = gesto.img.src; fantasma.hidden = false; }
    }
    if (gesto.foco) {
      // Quanto da foto sobra para cada lado do corte decide o passo do arrasto.
      const { img } = gesto;
      const r = img.getBoundingClientRect();
      const escala = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight);
      const sobraX = img.naturalWidth * escala - r.width, sobraY = img.naturalHeight * escala - r.height;
      gesto.novoFoco = [
        Math.round(sobraX > 1 ? limitar(gesto.foco[0] - dx / sobraX * 100, 0, 100) : gesto.foco[0]),
        Math.round(sobraY > 1 ? limitar(gesto.foco[1] - dy / sobraY * 100, 0, 100) : gesto.foco[1]),
      ];
      img.style.objectPosition = `${gesto.novoFoco[0]}% ${gesto.novoFoco[1]}%`;
      return;
    }
    ultimo = { x: e.clientX, y: e.clientY };
    mostrar(e.clientX, e.clientY);
    if (!rolagem) rolagem = requestAnimationFrame(rolar);
  });
  window.addEventListener('pointerup', () => encerrar(true));
  window.addEventListener('pointercancel', () => encerrar(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && gesto?.ativo) { e.preventDefault(); e.stopPropagation(); encerrar(false); }
  }, true);
}
