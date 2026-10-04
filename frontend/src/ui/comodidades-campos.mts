// filepath: web/src/ui/comodidades-campos.mts
// ============================================================================
// Comodidades para campos editáveis das folhas pré-textuais.
//
// Oferece menus suspensos (popovers / pickers) ancorados diretamente aos campos
// que possuem catálogo de opções predefinidas (ex: cursos oficiais do ITA),
// permitindo seleção com um clique ou digitação com filtro em tempo real,
// mantendo suporte a texto customizado e sincronizando via DOM e Yjs.
// ============================================================================

import { CURSOS_ITA } from '../perfis/pretextuais-ita.mts';
import { CURSOS_UNIP } from '../perfis/cursos-unip.mts';
import * as st from '../state.ts';

type Catalogo = { titulo: string; itens: readonly string[] };

const paginas = document.getElementById('paginas');
let menu: HTMLDivElement | null = null;
let campoAlvo: HTMLElement | null = null;
let indiceAtivo = -1;
let itensFiltrados: string[] = [];

function obterCatalogoParaCampo(el: Element | null): Catalogo | null {
  if (!el) return null;
  const comodidade = el.getAttribute('data-comodidade');
  const campo = el.getAttribute('data-campo');
  if (comodidade === 'curso-unip'
      || (campo === 'curso' && document.documentElement.dataset.perfilDocumento === 'tcc-unip')) {
    return {
      titulo: 'Cursos de Graduação · UNIP',
      itens: CURSOS_UNIP,
    };
  }
  if (comodidade === 'curso-ita' || campo === 'curso') {
    return {
      titulo: 'Cursos de Graduação · ITA',
      itens: CURSOS_ITA,
    };
  }
  return null;
}

function normalizarTexto(txt: string | null | undefined): string {
  return String(txt ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function criarMenu(): HTMLDivElement {
  if (menu) return menu;
  menu = document.createElement('div');
  menu.id = 'menu-comodidades-campo';
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', 'Sugestões de preenchimento');
  menu.setAttribute('aria-hidden', 'true');
  menu.tabIndex = -1;
  document.body.appendChild(menu);

  // Evita que o clique no menu desfoque o campo antes de registrar a seleção
  menu.addEventListener('mousedown', (e: MouseEvent) => {
    e.preventDefault();
  });

  menu.addEventListener('click', (e: MouseEvent) => {
    const target = e.target;
    if (!(target instanceof Element)) return;
    const itemEl = target.closest<HTMLElement>('[data-indice]');
    if (!itemEl) return;
    const indice = Number(itemEl.dataset.indice);
    if (!Number.isNaN(indice) && itensFiltrados[indice]) {
      selecionarOpcao(itensFiltrados[indice]);
    }
  });

  return menu;
}

function fecharMenu(): void {
  if (!menu || menu.style.display === 'none') return;
  menu.style.display = 'none';
  menu.setAttribute('aria-hidden', 'true');
  campoAlvo = null;
  indiceAtivo = -1;
  itensFiltrados = [];
}

function selecionarOpcao(valor: string): void {
  if (!campoAlvo) return;
  const blocoId = campoAlvo.dataset.id;
  const campo = campoAlvo.dataset.campo;
  campoAlvo.textContent = valor;
  campoAlvo.removeAttribute('data-pretextual-pendente');
  campoAlvo.removeAttribute('data-placeholder');

  if (blocoId && campo) {
    st.updateDados(blocoId, campo, valor);
  }

  // Dispara o evento 'input' para que editar.js, state.js e inspetor.js
  // sincronizem todas as folhas e pares colaborativos Yjs
  campoAlvo.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));

  // Coloca o cursor no final do texto preenchido
  try {
    const range = document.createRange();
    const sel = window.getSelection();
    range.selectNodeContents(campoAlvo);
    range.collapse(false);
    sel?.removeAllRanges();
    sel?.addRange(range);
  } catch {
    // ignora falha de seleção se o elemento não estiver mais montado
  }

  fecharMenu();
}

function reposicionar(): void {
  if (!campoAlvo || !menu || menu.style.display === 'none') return;
  const rect = campoAlvo.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    fecharMenu();
    return;
  }

  const menuWidth = Math.max(rect.width, 280);
  const margem = 6;
  let top = rect.bottom + margem;
  let left = rect.left;

  // Ajusta se ultrapassar a borda direita da tela
  if (left + menuWidth > window.innerWidth - 16) {
    left = window.innerWidth - menuWidth - 16;
  }
  if (left < 16) left = 16;

  // Se não couber embaixo, joga para cima
  const menuHeight = menu.offsetHeight || 220;
  if (top + menuHeight > window.innerHeight - 10 && rect.top - menuHeight - margem > 10) {
    top = rect.top - menuHeight - margem;
  }

  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
  menu.style.minWidth = `${Math.round(menuWidth)}px`;
}

function renderizarMenu(catalogo: Catalogo, filtro = ''): void {
  const m = criarMenu();
  const busca = normalizarTexto(filtro);

  itensFiltrados = catalogo.itens.filter((item: string) => {
    if (!busca) return true;
    return normalizarTexto(item).includes(busca);
  });

  if (indiceAtivo >= itensFiltrados.length) indiceAtivo = itensFiltrados.length - 1;
  if (indiceAtivo < 0 && itensFiltrados.length > 0) indiceAtivo = 0;

  let html = `<div class="menu-comodidades-cabecalho">`
    + `<span>${catalogo.titulo}</span>`
    + `<small>${itensFiltrados.length} opções</small>`
    + `</div>`;

  if (itensFiltrados.length === 0) {
    html += '<div class="menu-comodidades-vazio">Nenhum curso correspondente.<br><small>Você pode continuar digitando texto livre.</small></div>';
  } else {
    html += '<ul class="menu-comodidades-lista">';
    itensFiltrados.forEach((item, i) => {
      const ativo = i === indiceAtivo ? ' class="item-ativo"' : '';
      const ariaSelected = i === indiceAtivo ? ' aria-selected="true"' : ' aria-selected="false"';
      html += `<li${ativo} data-indice="${i}" role="option"${ariaSelected}>`
        + `<span class="item-icone" aria-hidden="true">🎓</span>`
        + `<span class="item-texto">${item}</span>`
        + `</li>`;
    });
    html += '</ul>';
  }

  m.innerHTML = html;
  m.style.display = 'flex';
  m.setAttribute('aria-hidden', 'false');
  reposicionar();

  const itemAtivoEl = m.querySelector('.item-ativo');
  if (itemAtivoEl) itemAtivoEl.scrollIntoView({ block: 'nearest' });
}

function abrirParaCampo(el: HTMLElement): void {
  const catalogo = obterCatalogoParaCampo(el);
  if (!catalogo) {
    fecharMenu();
    return;
  }
  campoAlvo = el;
  indiceAtivo = 0;
  const textoAtual = el.textContent?.trim() || '';
  // Se o campo já contiver o texto exato do placeholder, consideramos vazio para listar todas
  const placeholder = el.getAttribute('data-placeholder') || el.getAttribute('data-dica') || '';
  const filtro = (textoAtual && textoAtual !== placeholder) ? textoAtual : '';
  renderizarMenu(catalogo, filtro);
}

if (paginas) {
  paginas.addEventListener('focusin', (e: FocusEvent) => {
    const target = e.target;
    const el = target instanceof Element
      ? target.closest<HTMLElement>('[data-comodidade], [data-campo="curso"]')
      : null;
    if (el) abrirParaCampo(el);
    else fecharMenu();
  });

  paginas.addEventListener('click', (e: MouseEvent) => {
    const target = e.target;
    const el = target instanceof Element
      ? target.closest<HTMLElement>('[data-comodidade], [data-campo="curso"]')
      : null;
    if (el) abrirParaCampo(el);
  });

  paginas.addEventListener('input', (e: Event) => {
    const target = e.target;
    const el = target instanceof Element
      ? target.closest<HTMLElement>('[data-comodidade], [data-campo="curso"]')
      : null;
    if (!el) return;
    if (el !== campoAlvo) campoAlvo = el;
    const catalogo = obterCatalogoParaCampo(el);
    if (catalogo) {
      renderizarMenu(catalogo, el.textContent || '');
    }
  });
}

document.addEventListener('keydown', (e: KeyboardEvent) => {
  const ativo = document.activeElement;
  const alvo = campoAlvo || (ativo instanceof Element
    ? ativo.closest<HTMLElement>('[data-comodidade], [data-campo="curso"]')
    : null);
  if (!alvo || !menu || menu.style.display === 'none') return;

  if (e.key === 'ArrowDown') {
    if (!itensFiltrados.length) return;
    e.preventDefault();
    e.stopPropagation();
    indiceAtivo = (indiceAtivo + 1) % itensFiltrados.length;
    const catalogo = obterCatalogoParaCampo(alvo);
    if (catalogo) renderizarMenu(catalogo, alvo.textContent || '');
  } else if (e.key === 'ArrowUp') {
    if (!itensFiltrados.length) return;
    e.preventDefault();
    e.stopPropagation();
    indiceAtivo = (indiceAtivo - 1 + itensFiltrados.length) % itensFiltrados.length;
    const catalogo = obterCatalogoParaCampo(alvo);
    if (catalogo) renderizarMenu(catalogo, alvo.textContent || '');
  } else if (e.key === 'Enter') {
    if (itensFiltrados.length && indiceAtivo >= 0 && itensFiltrados[indiceAtivo]) {
      e.preventDefault();
      e.stopPropagation();
      selecionarOpcao(itensFiltrados[indiceAtivo]);
    }
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    fecharMenu();
  }
}, true);

document.addEventListener('click', (e: MouseEvent) => {
  if (!campoAlvo || !menu) return;
  const target = e.target;
  if (!(target instanceof Node)) return;
  if (menu.contains(target) || campoAlvo.contains(target)) return;
  fecharMenu();
});

window.addEventListener('resize', reposicionar);
document.addEventListener('scroll', reposicionar, true);

export function fecharComodidades(): void {
  fecharMenu();
}
