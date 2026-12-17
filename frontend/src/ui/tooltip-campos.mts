// filepath: web/src/ui/tooltip-campos.mts
// ============================================================================
// Tooltip de orientação para campos editáveis das páginas pré-textuais.
//
// Quando o usuário ativa "Realçar campos editáveis", este módulo exibe uma
// dica flutuante acima ou abaixo do campo focado ou sob o ponteiro do mouse,
// instruindo exatamente o que deve ser preenchido (ex: Título do Trabalho,
// Nome completo do autor, Curso de Engenharia, etc.).
// ============================================================================

const raiz: HTMLElement = document.documentElement;
let tooltip: HTMLDivElement | null = null;
let elementoAtivo: HTMLElement | null = null;

function criarTooltip(): HTMLDivElement {
  if (tooltip) return tooltip;
  tooltip = document.createElement('div');
  tooltip.id = 'tooltip-campo-editavel';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.setAttribute('aria-hidden', 'true');
  Object.assign(tooltip.style, {
    position: 'fixed',
    top: '0px',
    left: '0px',
    transform: 'translate3d(0, 0, 0)',
    pointerEvents: 'none',
    zIndex: '10000',
    display: 'none',
    alignItems: 'center',
    gap: '6px',
    padding: '5px 10px',
    background: '#18181b',
    color: '#f4f4f5',
    fontSize: '12px',
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontWeight: '500',
    lineHeight: '1.2',
    letterSpacing: '0.01em',
    borderRadius: '6px',
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.3), 0 1px 3px rgba(0, 0, 0, 0.2)',
    border: '1px solid rgba(255, 255, 255, 0.15)',
    whiteSpace: 'nowrap',
    transition: 'opacity 0.12s ease',
    opacity: '0',
  });
  document.body.appendChild(tooltip);
  return tooltip;
}

function obterDica(el: HTMLElement): string {
  return el.getAttribute('data-dica')
    || el.getAttribute('data-placeholder')
    || el.getAttribute('title')
    || '';
}

function reposicionar(): void {
  if (!elementoAtivo || !tooltip || tooltip.style.display === 'none') return;
  const rect = elementoAtivo.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    esconder();
    return;
  }
  const tipWidth = tooltip.offsetWidth;
  const tipHeight = tooltip.offsetHeight;
  const margem = 8;

  let top = rect.top - tipHeight - margem;
  let posicaoAbaixo = false;
  if (top < 10) {
    top = rect.bottom + margem;
    posicaoAbaixo = true;
  }
  let left = rect.left + (rect.width - tipWidth) / 2;
  left = Math.max(12, Math.min(window.innerWidth - tipWidth - 12, left));

  tooltip.style.left = `${Math.round(left)}px`;
  tooltip.style.top = `${Math.round(top)}px`;
  tooltip.dataset.posicao = posicaoAbaixo ? 'abaixo' : 'acima';
}

function mostrar(el: HTMLElement): void {
  if (raiz.dataset.pretextualDestaques !== 'todos') {
    esconder();
    return;
  }
  const dica = obterDica(el);
  if (!dica) {
    esconder();
    return;
  }
  elementoAtivo = el;
  const t = criarTooltip();
  t.innerHTML = `<span style="opacity: 0.75; font-size: 11px;">✏️ Preencher:</span> <strong>${escapeHtml(dica)}</strong>`;
  t.style.display = 'inline-flex';
  t.setAttribute('aria-hidden', 'false');
  reposicionar();
  requestAnimationFrame(() => {
    if (elementoAtivo === el) t.style.opacity = '1';
  });
}

function esconder(): void {
  if (!tooltip || tooltip.style.display === 'none') return;
  elementoAtivo = null;
  tooltip.style.opacity = '0';
  tooltip.setAttribute('aria-hidden', 'true');
  setTimeout(() => {
    if (!elementoAtivo && tooltip) tooltip.style.display = 'none';
  }, 120);
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function obterCampo(evento: Event): HTMLElement | null {
  const alvo = evento.target;
  return alvo instanceof Element
    ? alvo.closest<HTMLElement>('[data-pretextual-direct]')
    : null;
}

document.addEventListener('pointerover', (e: PointerEvent) => {
  const el = obterCampo(e);
  if (el) mostrar(el);
}, true);

document.addEventListener('pointerout', (e: PointerEvent) => {
  const el = obterCampo(e);
  if (el && el === elementoAtivo && document.activeElement !== el) {
    esconder();
  }
}, true);

document.addEventListener('focusin', (e: FocusEvent) => {
  const el = obterCampo(e);
  if (el) mostrar(el);
}, true);

document.addEventListener('focusout', (e: FocusEvent) => {
  const el = obterCampo(e);
  if (el && el === elementoAtivo) {
    esconder();
  }
}, true);

window.addEventListener('scroll', reposicionar, { capture: true, passive: true });
window.addEventListener('resize', reposicionar);

new MutationObserver(() => {
  if (raiz.dataset.pretextualDestaques !== 'todos') {
    esconder();
  } else {
    const ativo = document.activeElement;
    if (ativo instanceof HTMLElement && ativo.matches('[data-pretextual-direct]')) {
      mostrar(ativo);
    }
  }
}).observe(raiz, {
  attributes: true,
  attributeFilter: ['data-pretextual-destaques'],
});
