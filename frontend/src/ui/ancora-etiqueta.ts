/** Identidade persistente do objeto; o paginador pode substituir seu elemento. */
export interface AncoraEtiqueta {
  id: string;
  campo: string;
  elemento: HTMLElement;
  caixa: DOMRect;
}

const SELETOR = '[data-label-editable][data-label-field]';

export function ancoraDoEvento(evento: Event): AncoraEtiqueta | null {
  const elemento = evento.target instanceof Element ? evento.target.closest<HTMLElement>(SELETOR) : null;
  const id = elemento?.dataset.id;
  const campo = elemento?.dataset.labelField;
  return elemento && id && campo ? { id, campo, elemento, caixa: elemento.getBoundingClientRect() } : null;
}

/** Mantém a ocorrência mais próxima quando uma tabela é repartida em páginas. */
export function reencontrarAncora(paginas: HTMLElement, ancora: AncoraEtiqueta): AncoraEtiqueta | null {
  let elemento = ancora.elemento;
  if (!elemento.isConnected) {
    const distancia = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return Math.hypot(r.left - ancora.caixa.left, r.top - ancora.caixa.top);
    };
    const candidatos = [...paginas.querySelectorAll<HTMLElement>(SELETOR)]
      .filter(el => el.dataset.id === ancora.id && el.dataset.labelField === ancora.campo
        && el.tagName === ancora.elemento.tagName)
      .sort((a, b) => distancia(a) - distancia(b));
    if (!candidatos.length) return null;
    elemento = candidatos[0];
  }
  return { ...ancora, elemento, caixa: elemento.getBoundingClientRect() };
}

/**
 * Caixa que o card evita. Na figura composta é a composição inteira: ao lado de uma
 * subfigura, ele cobriria a vizinha e o botão de acrescentar outra.
 */
export function caixaDoCard(elemento: HTMLElement): DOMRect {
  return (elemento.closest<HTMLElement>('.figura-composta-editor') ?? elemento).getBoundingClientRect();
}

/**
 * Posição do card em coordenadas de CONTEÚDO de `.area` (absolute dentro dela):
 * fica grudado na etiqueta e rola com a folha. **Sem clamp na janela** — é o
 * clamp que prendia o card no canto ao rolar.
 */
export function posicaoDoCard(caixa: DOMRect, altura: number, area?: HTMLElement | null) {
  const largura = Math.min(288, window.innerWidth - 24);
  // Lateral da etiqueta (mesma regra do #mat-painel); sem espaço, acima/ao lado.
  const espacoDireita = window.innerWidth - caixa.right - 12;
  const espacoEsquerda = caixa.left - 12;
  let xVis: number;
  let yVis: number;
  if (espacoDireita >= largura + 12) {
    xVis = caixa.right + 12;
    yVis = caixa.top;
  } else if (espacoEsquerda >= largura + 12) {
    xVis = caixa.left - largura - 12;
    yVis = caixa.top;
  } else {
    xVis = caixa.left + (caixa.width - largura) / 2;
    yVis = caixa.top - altura - 10 < 0 ? caixa.bottom + 10 : caixa.top - altura - 10;
  }
  if (!area) {
    // Sem .area (fallback): ainda assim não pregar no canto da janela.
    return { esquerda: xVis, topo: yVis, largura };
  }
  const ar = area.getBoundingClientRect();
  return {
    esquerda: xVis - ar.left + area.scrollLeft,
    topo: yVis - ar.top + area.scrollTop,
    largura,
  };
}

/** Adaptação ao motor atual. Os observers ficam fora da interface do card. */
export function observarLayoutEtiquetas(
  paginas: HTMLElement,
  atualizar: () => void,
  ativo?: () => boolean,
) {
  let quadro: number | undefined;
  const agendar = () => {
    if (quadro !== undefined || (ativo && !ativo())) return;
    quadro = requestAnimationFrame(() => { quadro = undefined; if (!ativo || ativo()) atualizar(); });
  };
  const folhas = new MutationObserver(agendar);
  folhas.observe(paginas, { childList: true });
  const escala = new MutationObserver(agendar);
  escala.observe(document.documentElement, {
    attributes: true, attributeFilter: ['style', 'data-perfil-documento', 'data-revista'],
  });
  window.addEventListener('resize', agendar);
  window.addEventListener('scroll', agendar, { capture: true, passive: true });
  return () => {
    folhas.disconnect();
    escala.disconnect();
    window.removeEventListener('resize', agendar);
    window.removeEventListener('scroll', agendar, { capture: true });
    if (quadro !== undefined) cancelAnimationFrame(quadro);
  };
}
