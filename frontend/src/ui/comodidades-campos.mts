// filepath: web/src/ui/comodidades-campos.mts
// ============================================================================
// Comodidades para campos editáveis das folhas pré-textuais.
//
// Oferece um menu suspenso (popover) ancorado aos campos que têm CATÁLOGO
// OFICIAL de opções — os cursos de graduação e os programas/áreas de
// pós-graduação de cada template. A lista vem de `perfis/cursos.mts`, resolvida
// pelo par (perfil do documento, `data-campo` do campo): o mesmo mecanismo vale
// para TODOS os templates, e não só para a UNIP.
//
// O menu mostra no rodapé a FONTE da lista e a data da última conferência —
// curso abre e fecha, e o autor precisa saber de quando é aquela lista.
// ============================================================================

import { catalogoDeCurso, itensVisiveis, valorDoFiltro } from '../perfis/cursos.mts';
import type { CatalogoDeCursos } from '../perfis/cursos.mts';
import * as st from '../state.ts';

type Catalogo = CatalogoDeCursos;

const paginas = document.getElementById('paginas');
let menu: HTMLDivElement | null = null;
let campoAlvo: HTMLElement | null = null;
let indiceAtivo = -1;
let itensFiltrados: string[] = [];

/** O perfil do documento é quem decide QUAL catálogo vale para o campo. */
function perfilAtual(): string {
  return document.documentElement.dataset.perfilDocumento ?? '';
}

/**
 * O catálogo do campo — pelo PERFIL do documento e pelo `data-campo`, e não por
 * uma lista de perfis fixa aqui. Era esse o defeito: o `campo === 'curso'` caía
 * no catálogo do ITA para QUALQUER perfil, então um projeto da UNIFESP oferecia
 * os cursos do ITA no menu.
 */
function obterCatalogoParaCampo(el: Element | null): Catalogo | null {
  const campo = el?.getAttribute('data-campo');
  if (!campo) return null;
  return catalogoDeCurso(perfilAtual(), campo);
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

/**
 * O valor atual do campo que FILTRA o catálogo (na UNIFESP, a cidade), lido do
 * próprio bloco do documento. Vazio quando o catálogo não tem filtro ou quando o
 * campo ainda não foi preenchido — e aí a lista sai inteira.
 */
function valorDoFiltroDoCampo(catalogo: Catalogo): string {
  const blocoId = campoAlvo?.getAttribute('data-id');
  if (!blocoId) return '';
  return valorDoFiltro(catalogo, st.blocoPorId(blocoId)?.dados);
}

function renderizarMenu(catalogo: Catalogo, textoDigitado = ''): void {
  const m = criarMenu();
  const busca = normalizarTexto(textoDigitado);

  // Duas peneiras, nesta ordem: primeiro a CASCATA (a cidade escolhida), depois
  // o que a pessoa digitou. Sem cidade, a cascata não tira nada.
  itensFiltrados = itensVisiveis(catalogo, valorDoFiltroDoCampo(catalogo))
    .filter((item: string) => !busca || normalizarTexto(item).includes(busca));

  if (indiceAtivo >= itensFiltrados.length) indiceAtivo = itensFiltrados.length - 1;
  if (indiceAtivo < 0 && itensFiltrados.length > 0) indiceAtivo = 0;

  // A PROCEDÊNCIA (unidade, cidade, fonte e data da conferência) NÃO aparece
  // aqui de propósito: ela é registro nosso, mora no catálogo
  // (`perfis/cursos.mts`) e em `docs/arquitetura/CURSOS-E-PROGRAMAS.md`, e não é
  // informação para o autor do trabalho ler no meio da escrita.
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

/**
 * O campo editável da folha que TEM catálogo, a partir do alvo do evento. O
 * seletor é o do campo editável (`data-pretextual-direct`) e quem decide se há
 * menu é o catálogo do par (perfil, campo) — não uma lista de perfis nem o nome
 * do campo solto.
 */
function campoComCatalogo(alvo: EventTarget | null): HTMLElement | null {
  if (!(alvo instanceof Element)) return null;
  const el = alvo.closest<HTMLElement>('[data-pretextual-direct]');
  return el && obterCatalogoParaCampo(el) ? el : null;
}

if (paginas) {
  paginas.addEventListener('focusin', (e: FocusEvent) => {
    const el = campoComCatalogo(e.target);
    if (el) abrirParaCampo(el);
    else fecharMenu();
  });

  paginas.addEventListener('click', (e: MouseEvent) => {
    const el = campoComCatalogo(e.target);
    if (el) abrirParaCampo(el);
  });

  paginas.addEventListener('input', (e: Event) => {
    const el = campoComCatalogo(e.target);
    if (!el) return;
    if (el !== campoAlvo) campoAlvo = el;
    const catalogo = obterCatalogoParaCampo(el);
    if (catalogo) {
      renderizarMenu(catalogo, el.textContent || '');
    }
  });
}

document.addEventListener('keydown', (e: KeyboardEvent) => {
  const alvo = campoAlvo || campoComCatalogo(document.activeElement);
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
