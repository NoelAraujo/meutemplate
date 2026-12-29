import { pxDe } from '../paginar.ts';
import {
  CHAVE_ZOOM,
  ZOOM_MAX,
  ZOOM_MIN,
  normalizarZoomSalvo,
  proximoZoom,
  zoomDeLargura,
  zoomDePagina,
  zoomDigitado,
  zoomSalvo,
} from '../zoom.mts';

export type ModoDeEncaixe = 'largura' | 'pagina' | null;

interface DependenciasDoControleDeZoom {
  area: HTMLElement;
  paginas: HTMLElement;
  document: Document;
  window: Window;
  /** Resolve localStorage sob demanda para manter o fallback em modo privado. */
  obterStorage: () => Pick<Storage, 'getItem' | 'setItem'>;
}

interface DetalheDeZoom {
  zoom: number;
  modo: ModoDeEncaixe;
}

interface DetalheDeRevista {
  pagina?: number | string;
}

export interface ControleDeZoom {
  encaixar(modo?: ModoDeEncaixe): void;
}

/** Liga os cálculos de zoom à área de leitura, ao menu e às preferências locais. */
export function criarControleDeZoom({
  area,
  paginas,
  document,
  window,
  obterStorage,
}: DependenciasDoControleDeZoom): ControleDeZoom {
  let zoom = 1;
  let modoDeEncaixe: ModoDeEncaixe = 'largura';

  function lerZoomSalvo() {
    try {
      return normalizarZoomSalvo(obterStorage().getItem(CHAVE_ZOOM));
    } catch {
      return { modo: null, zoom: null, valido: false };
    }
  }

  const estadoSalvo = lerZoomSalvo();
  if (estadoSalvo.valido) {
    modoDeEncaixe = estadoSalvo.modo;
    if (estadoSalvo.zoom != null) zoom = estadoSalvo.zoom;
  }

  function gravarZoom(): void {
    try {
      obterStorage().setItem(CHAVE_ZOOM, zoomSalvo({ modo: modoDeEncaixe, zoom }));
    } catch {
      // Cota cheia ou modo privado: o zoom funciona sem lembrar.
    }
  }

  function pintarMenuDeZoom(): void {
    const rotulo: Record<'largura' | 'pagina', string> = {
      largura: 'Largura',
      pagina: 'Página inteira',
    };
    const elModo = document.querySelector<HTMLElement>('#zoom-modo');
    if (elModo) elModo.textContent = (modoDeEncaixe && rotulo[modoDeEncaixe]) || 'livre';

    for (const [id, modo] of [['#zoom-largura', 'largura'], ['#zoom-pagina', 'pagina']] as const) {
      const botao = document.querySelector<HTMLButtonElement>(id);
      if (!botao) continue;
      const ativo = modoDeEncaixe === modo ? 'true' : 'false';
      botao.setAttribute('aria-checked', ativo);
      botao.setAttribute('aria-pressed', ativo);
      const valor = document.querySelector<HTMLElement>(`#valor-zoom-${modo}`);
      if (valor) valor.textContent = modoDeEncaixe === modo ? `${Math.round(zoom * 100)}%` : '—';
    }
  }

  const campo = document.querySelector<HTMLInputElement>('#zoom-val');
  let editado = false;

  function mostrarPercentual(): void {
    if (campo && !editado) campo.value = `${Math.round(zoom * 100)}%`;
  }

  campo?.addEventListener('focus', () => campo.select());
  campo?.addEventListener('input', () => { editado = true; });
  campo?.addEventListener('keydown', (evento) => {
    if (evento.isComposing || (evento.key !== 'Enter' && evento.key !== 'Escape')) return;
    evento.preventDefault();
    evento.stopPropagation();
    if (evento.key === 'Escape') editado = false;
    campo.blur();
  });
  campo?.addEventListener('blur', () => {
    const novo = editado ? zoomDigitado(campo.value) : null;
    editado = false;
    if (novo === null) {
      mostrarPercentual();
      return;
    }
    modoDeEncaixe = null;
    zoom = novo;
    aplicarZoom();
  });

  function aplicarZoom(): void {
    zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
    document.documentElement.style.setProperty('--zoom', String(zoom));
    mostrarPercentual();
    pintarMenuDeZoom();
    gravarZoom();
    // O navegador de páginas recalcula seu alvo de leitura quando a escala muda.
    window.dispatchEvent(new CustomEvent<DetalheDeZoom>('artbook:zoom', {
      detail: { zoom, modo: modoDeEncaixe },
    }));
  }

  function medidasDaFolha() {
    const raiz = window.getComputedStyle(document.documentElement);
    return {
      papelW: pxDe(raiz.getPropertyValue('--papel-w')),
      papelH: pxDe(raiz.getPropertyValue('--papel-h')),
      gap: pxDe(raiz.getPropertyValue('--spread-gap')),
      revista: document.documentElement.dataset.revista === 'sim'
        || document.documentElement.dataset.paginasPares === 'sim',
    };
  }

  function espacoDaArea() {
    const estilos = window.getComputedStyle(area);
    return {
      largura: area.clientWidth - parseFloat(estilos.paddingLeft) - parseFloat(estilos.paddingRight),
      altura: area.clientHeight - parseFloat(estilos.paddingTop) - parseFloat(estilos.paddingBottom),
    };
  }

  function encaixar(modo: ModoDeEncaixe = modoDeEncaixe): void {
    modoDeEncaixe = modo;
    if (!modo) {
      pintarMenuDeZoom();
      return;
    }
    const folha = medidasDaFolha();
    const espaco = espacoDaArea();
    const ajustado = modo === 'pagina'
      ? zoomDePagina({
        largura: espaco.largura,
        altura: espaco.altura,
        papelW: folha.papelW,
        papelH: folha.papelH,
        min: ZOOM_MIN,
        max: ZOOM_MAX,
      })
      : zoomDeLargura({ largura: espaco.largura, ...folha, min: ZOOM_MIN, max: ZOOM_MAX });
    if (ajustado === zoom) {
      pintarMenuDeZoom();
      return;
    }
    zoom = ajustado;
    aplicarZoom();
  }

  function zoomLivre(direcao: 1 | -1): void {
    modoDeEncaixe = null;
    zoom = proximoZoom(zoom, direcao);
    aplicarZoom();
  }

  document.querySelector<HTMLButtonElement>('#zoom-mais')?.addEventListener('click', () => zoomLivre(1));
  document.querySelector<HTMLButtonElement>('#zoom-menos')?.addEventListener('click', () => zoomLivre(-1));
  document.querySelector<HTMLButtonElement>('#zoom-largura')?.addEventListener('click', () => encaixar('largura'));
  document.querySelector<HTMLButtonElement>('#zoom-pagina')?.addEventListener('click', () => encaixar('pagina'));

  // Preserva o zoom livre antes do primeiro desenho; o modo de encaixe será
  // recalculado quando o boot chamar encaixar(), como já acontecia no app.
  aplicarZoom();

  let larguraObservada: number | null = null;
  let alturaObservada: number | null = null;
  let encaixeAgendado = false;
  const observador = new ResizeObserver((entradas: ResizeObserverEntry[]) => {
    const entrada = entradas[0];
    if (!entrada) return;
    // Adia a escrita de --zoom para não criar um loop no mesmo ciclo de layout.
    const largura = entrada.contentRect.width;
    const altura = entrada.contentRect.height;
    if (largura === larguraObservada && altura === alturaObservada) return;
    larguraObservada = largura;
    alturaObservada = altura;
    if (encaixeAgendado || !modoDeEncaixe) return;
    encaixeAgendado = true;
    window.requestAnimationFrame(() => {
      encaixeAgendado = false;
      if (modoDeEncaixe) encaixar();
    });
  });
  observador.observe(area);

  // O vão entre colunas muda ao recolher a primeira pilha ou abrir a última.
  new MutationObserver(() => {
    if (modoDeEncaixe === 'largura') encaixar();
  }).observe(document.documentElement, {
    attributeFilter: ['data-pretextuais-empilhados', 'data-capitulos-empilhados', 'data-postextuais-empilhados'],
  });

  // Quem anima a pilha pede o encaixe na hora, antes de medir as folhas.
  window.addEventListener('artbook:vao-das-folhas', () => { if (modoDeEncaixe === 'largura') encaixar(); });

  window.addEventListener('artbook:paginas-pares', () => { if (modoDeEncaixe) encaixar(); });

  window.addEventListener('artbook:revista', (evento: Event) => {
    if (modoDeEncaixe) encaixar();
    const { pagina } = (evento as CustomEvent<DetalheDeRevista>).detail || {};
    if (!pagina) return;
    window.requestAnimationFrame(() => {
      const folha = paginas.querySelector<HTMLElement>(`.papel[data-pagina="${pagina}"]`);
      if (!folha) return;
      const areaRetangulo = area.getBoundingClientRect();
      const papelRetangulo = folha.getBoundingClientRect();
      area.scrollTop += papelRetangulo.top - areaRetangulo.top - 20;
    });
  });

  return { encaixar };
}
