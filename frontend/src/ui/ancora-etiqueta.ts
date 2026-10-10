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

export function posicaoDoCard(caixa: DOMRect, altura: number) {
  const largura = Math.min(288, window.innerWidth - 24);
  const esquerda = window.innerWidth - caixa.right >= largura + 12 ? caixa.right + 12
    : caixa.left >= largura + 12 ? caixa.left - largura - 12
      : Math.max(12, Math.min(window.innerWidth - largura - 12, caixa.left + (caixa.width - largura) / 2));
  const topo = caixa.top + altura <= window.innerHeight - 12
    ? Math.max(12, caixa.top) : Math.max(12, caixa.bottom - altura);
  return { esquerda, topo, largura };
}

/** Adaptação ao motor atual. Os observers ficam fora da interface do card. */
export function observarLayoutEtiquetas(paginas: HTMLElement, atualizar: () => void) {
  let quadro: number | undefined;
  const agendar = () => {
    if (quadro !== undefined) return;
    quadro = requestAnimationFrame(() => { quadro = undefined; atualizar(); });
  };
  const folhas = new MutationObserver(agendar);
  folhas.observe(paginas, { childList: true, subtree: true });
  const escala = new MutationObserver(agendar);
  escala.observe(document.documentElement, {
    attributes: true, attributeFilter: ['style', 'data-perfil-documento', 'data-revista'],
  });
  window.addEventListener('resize', agendar);
  window.addEventListener('scroll', agendar, true);
  return () => {
    folhas.disconnect();
    escala.disconnect();
    window.removeEventListener('resize', agendar);
    window.removeEventListener('scroll', agendar, true);
    if (quadro !== undefined) cancelAnimationFrame(quadro);
  };
}
