// filepath: web/src/app/selecao.ts
// ============================================================================
// SELEÇÃO, REALCE E ROLAGEM NA FOLHA.
//
// Onde o bloco está desenhado, qual célula de prancha está escolhida, o realce
// da seleção, a piscada de "achei" e as rolagens que trazem o bloco para a
// vista. Nada aqui redesenha as páginas: quem chama o render é o orquestrador.
// ============================================================================

import { elArea, elPaginas } from './dom.ts';
import { estado } from './estado.ts';
import type { CelulaPrancha } from './estado.ts';
import * as st from '../state.ts';
import { TIPO_LINHA_PRANCHA } from '../constants.ts';
import { escaparSeletor } from '../ui/seletores.mts';
import { trazerFolhaDe, trechoAMostra } from '../ui/folha-unica.mts';

function elementoDaCelulaPrancha() {
  if (!estado.celulaPrancha) return null;
  return elPaginas.querySelector(`[data-celula-tipo="${estado.celulaPrancha.tipo}"]`
    + `[data-celula-linha="${estado.celulaPrancha.linha}"]`);
}

/** O elemento está DENTRO de outro que também carrega o id deste bloco? */
function dentroDoMesmoBloco(el: Element, id: string | null | undefined) {
  for (let pai = el.parentElement; pai; pai = pai.parentElement) {
    if (pai.dataset?.id === id) return true;
  }
  return false;
}

/**
 * Os elementos da folha que representam um bloco — UM por bloco.
 *
 * Dentro de uma PRANCHA o `data-id` se repete de propósito: o editor, cada
 * linha e cada célula levam o id da prancha, porque é ele que diz a qual bloco
 * elas pertencem. Marcar todos acendia a página inteira (era o "destaque
 * amarelo em todos os objetos"): o realce do bloco é do elemento MAIS EXTERNO.
 *
 * E quando o autor escolheu uma CÉLULA (clique na figura ou no código, na folha
 * ou na lista da esquerda), quem acende é ela — não a página toda.
 */
function alvosDoBloco(id: string | null | undefined) {
  if (!id) return [];
  const celula = estado.celulaPrancha?.id === id ? elementoDaCelulaPrancha() : null;
  if (celula) return [celula];
  // O seletor já filtra pelo id: varrer todos os blocos da folha e filtrar em JS
  // custava ~7 ms por chamada num documento de 170 páginas.
  return [...elPaginas.querySelectorAll(`[data-id="${escaparSeletor(id)}"][data-nome]`)]
    .filter((el) => !dentroDoMesmoBloco(el, id));
}

let alvoDeArrasto: { id: string; linha: string | null } | null = null;

/** Realce contínuo: sobrevive à troca dos nós na prévia do arrasto. */
function pintarArrastoNaFolha(): void {
  elPaginas.querySelectorAll('[data-arrasto]').forEach(el => el.removeAttribute('data-arrasto'));
  if (!alvoDeArrasto) return;
  elPaginas.querySelectorAll('[data-sel], [data-celula-sel]').forEach(el => { el.removeAttribute('data-sel'); el.removeAttribute('data-celula-sel'); });
  elPaginas.querySelectorAll('.piscando').forEach(el => el.classList.remove('piscando'));
  const { id, linha } = alvoDeArrasto;
  const alvos = linha
    ? [...elPaginas.querySelectorAll<HTMLElement>('[data-celula-linha][data-celula-tipo]')]
      .filter(el => el.dataset.celulaLinha === linha && el.closest<HTMLElement>('[data-id]')?.dataset.id === id)
    : [...elPaginas.querySelectorAll<HTMLElement>('[data-id][data-nome]')]
      .filter(el => el.dataset.id === id && !dentroDoMesmoBloco(el, id));
  // Um bloco composto pode ter títulos, descrições e continuações com o mesmo
  // id. O gesto acende apenas seu componente principal, nunca todos os trechos.
  const principais = alvos.filter(el => el.matches('.cronograma, .prancha-editor, .tabela, .figura'));
  const candidatos = principais.length ? principais : alvos;
  const area = elArea.getBoundingClientRect();
  const visivel = candidatos.find(el => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > area.top && r.top < area.bottom; });
  const alvo = visivel ?? candidatos[0];
  const unico = linha ? alvo?.closest<HTMLElement>('.prancha-linha') ?? alvo : alvo;
  unico?.setAttribute('data-arrasto', '1');
}

function destacarArrastoNaFolha(id: string | null, linha: string | null = null): void {
  alvoDeArrasto = id ? { id, linha } : null;
  document.documentElement.toggleAttribute('data-arrasto-na-folha', !!id);
  if (id) estado.piscada = null;
  pintarArrastoNaFolha();
  if (!id) marcarSelecao();
  const primeiro = elPaginas.querySelector('[data-arrasto]');
  if (primeiro) garantirNaVista(primeiro);
}

/** Realce do bloco selecionado na folha, sem reconstruir as páginas. */
function marcarSelecao() {
  if (alvoDeArrasto) { pintarArrastoNaFolha(); return; }
  elPaginas.querySelectorAll('[data-sel]').forEach((el: { removeAttribute: (arg0: string) => any; }) => el.removeAttribute('data-sel'));
  // A célula também se solta quando não há mais bloco selecionado.
  marcarCelulasPrancha();
  for (const el of alvosDoBloco(st.selecao)) el.setAttribute('data-sel', '1');
}

/** Traduz o `data-celula-tipo` do DOM na célula tipada, ou null. */
function celulaPranchaDe(id: string | null | undefined, linha: string | null | undefined, tipo: string | null | undefined): CelulaPrancha | null {
  if (!id || !linha) return null;
  if (tipo !== TIPO_LINHA_PRANCHA.FIGURA && tipo !== TIPO_LINHA_PRANCHA.CODIGO) return null;
  return { id, linha, tipo };
}

/** Duas células são a mesma? (o `undefined` da lista vale como "nenhuma") */
function mesmaCelula(a: CelulaPrancha | null | undefined, b: CelulaPrancha | null | undefined) {
  if (!a || !b) return !a && !b;
  return a.id === b.id && a.linha === b.linha && a.tipo === b.tipo;
}

/** Troca a célula escolhida. Devolve `true` se algo mudou. */
function definirCelulaPrancha(nova: CelulaPrancha | null | undefined) {
  if (mesmaCelula(estado.celulaPrancha, nova)) return false;
  estado.celulaPrancha = nova ?? null;
  return true;
}

/**
 * Realce da célula escolhida. A célula some quando o bloco selecionado deixa de
 * ser a prancha dela (é o que evita o painel da célula voltar sozinho depois).
 */
function marcarCelulasPrancha() {
  elPaginas.querySelectorAll('[data-celula-sel]')
    .forEach((el) => el.removeAttribute('data-celula-sel'));
  if (estado.celulaPrancha && estado.celulaPrancha.id !== st.selecao) estado.celulaPrancha = null;
  if (!estado.celulaPrancha) return;
  elementoDaCelulaPrancha()?.setAttribute('data-celula-sel', '1');
}


/** Pede ao empilhamento que abra a pilha em que a folha do elemento está escondida (se estiver). */
function revelarFolhaEmpilhada(el: Element | null | undefined) {
  const folha = el?.closest('.papel');
  if (!folha || !/(?:pretextual|capitulo|postextual)-empilhada-oculta|folha-unica-oculta/.test(folha.className)) return;
  document.dispatchEvent(new CustomEvent('artbook:revelar-folha', { detail: folha }));
}

function destacarNaFolha(id: string | null | undefined) {
  if (!id) return;
  estado.piscada = { id, ate: Date.now() + 1900 };
  const primeiro = trechoAMostra(alvosDoBloco(id));
  if (primeiro) {
    // Folha escondida numa pilha (pré/pós-textuais, capítulo): abre a pilha antes de rolar.
    revelarFolhaEmpilhada(primeiro);
    levarBlocoAVista(trechoAMostra(alvosDoBloco(id)) ?? primeiro);
  }
  pintarPiscada();
}

/** O bloco está inteiro dentro da área visível do papel? */
function visivelNaArea(el: Element) {
  const r = el.getBoundingClientRect();
  const a = elArea.getBoundingClientRect();
  return r.top >= a.top - 2 && r.bottom <= a.bottom + 2;
}

/**
 * Rola a área do papel até o bloco ficar no meio dela.
 *
 * A conta é feita à mão, com retângulos, em vez de `scrollIntoView`: assim o
 * alvo é só a área do papel (o `scrollIntoView` mexe em todo ancestral que
 * rola) e o `transform: scale` do zoom entra sozinho, porque os retângulos já
 * vêm na escala da tela.
 */
function rolarAteBloco(el: Element, comportamento: ScrollBehavior = 'smooth') {
  if (trazerFolhaDe(el)) comportamento = 'auto';
  const a = elArea.getBoundingClientRect();
  let r = el.getBoundingClientRect();
  const folha = el.closest('.papel');
  // Com content-visibility: auto, folhas fora da vista podem pular layout interno:
  // traz a folha primeiro para o bloco ganhar geometria real antes de centralizar.
  if (folha && r.height === 0 && r.width === 0) {
    const fp = folha.getBoundingClientRect();
    elArea.scrollTo({ top: Math.max(0, elArea.scrollTop + fp.top - a.top - 20), behavior: 'auto' });
    r = el.getBoundingClientRect();
  }
  const alvo = elArea.scrollTop + (r.top - a.top) + r.height / 2 - a.height / 2;
  elArea.scrollTo({ top: Math.max(0, alvo), behavior: comportamento });
}

/**
 * Selecionar outro bloco só rola quando precisa, e o mínimo:
 *  - já inteiro na vista (com folga): não mexe;
 *  - maior que a vista e com o início visível: não mexe;
 *  - cortado por uma borda: desliza só o que falta, com folga;
 *  - fora da vista: centraliza, deslizando se estiver perto e saltando se estiver longe
 *    (deslizar por vários milhares de pixels seria só demora).
 */
const FOLGA_DA_VISTA = 28;
function levarBlocoAVista(el: Element) {
  trazerFolhaDe(el);
  const a = elArea.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.height === 0 && r.width === 0) { rolarAteBloco(el, 'auto'); return; }
  const topo = a.top + FOLGA_DA_VISTA;
  const base = a.bottom - FOLGA_DA_VISTA;
  const dentro = r.bottom > a.top && r.top < a.bottom;
  const cabe = r.height <= base - topo;
  if (dentro) {
    if (r.top >= topo && r.bottom <= base) return;
    if (!cabe && r.top >= topo && r.top < base) return; // bloco gigante: basta o começo à vista
    const delta = !cabe || r.top < topo ? r.top - topo : r.bottom - base;
    elArea.scrollTo({ top: Math.max(0, elArea.scrollTop + delta), behavior: 'smooth' });
    return;
  }
  const distancia = r.bottom <= a.top ? a.top - r.bottom : r.top - a.bottom;
  rolarAteBloco(el, distancia > a.height * 2 ? 'auto' : 'smooth');
}

/** Mostra o bloco recém-criado sem recentralizar a folha quando ele já cabe na vista. */
function revelarBloco(el: Element) {
  trazerFolhaDe(el);
  const r = el.getBoundingClientRect();
  const a = elArea.getBoundingClientRect();
  let deslocamento = 0;
  if (r.top < a.top) deslocamento = r.top - a.top;
  else if (r.bottom > a.bottom) {
    // Um componente maior que a vista precisa mostrar seu início, não o fim.
    deslocamento = r.height > a.height ? r.top - a.top : r.bottom - a.bottom;
  }
  if (deslocamento) {
    elArea.scrollTo({ top: Math.max(0, elArea.scrollTop + deslocamento), behavior: 'auto' });
  }
}

/**
 * A FOLHA ACOMPANHA O ARRASTO: traz para a vista o bloco que está na mão do
 * autor — e, com ele, a página em que ele vai cair.
 *
 * A prévia redesenha as folhas a cada passo do gesto, mas o desenho sozinho não
 * bastava: quem arrastava uma figura da prancha para outra página continuava
 * olhando a página de origem, e só via o resultado depois de soltar. Seguir o
 * bloco pelo CENTRO a cada passo seria pior — ele anda junto com o ponteiro e a
 * folha viveria escorregando; por isso só se mexe quando ele sai de vista, e a
 * página inteira (quando cabe na área) é que entra: é a unidade que o autor
 * perde de vista. Num zoom em que a página não cabe, centra-se o bloco.
 *
 * Idempotente de propósito: com o alvo já visível não há rolagem, e repetir a
 * chamada com o desenho parado não move nada.
 */
function garantirNaVista(el: Element) {
  trazerFolhaDe(el);
  if (visivelNaArea(el)) return;
  const a = elArea.getBoundingClientRect();
  const pagina = el.closest('.papel')?.getBoundingClientRect();
  if (pagina && pagina.height <= a.height) {
    elArea.scrollTo({ top: Math.max(0, elArea.scrollTop + pagina.top - a.top - 8), behavior: 'auto' });
    return;
  }
  rolarAteBloco(el, 'auto');
}

/** Rola a área do papel até o topo da folha `numero` (cabeçalho da lista). */
function rolarAtePagina(numero: number | string) {
  let folha = elPaginas.querySelector<HTMLElement>(`.papel[data-pagina="${numero}"]`);
  if (!folha) return;
  revelarFolhaEmpilhada(folha);
  folha = elPaginas.querySelector<HTMLElement>(`.papel[data-pagina="${numero}"]`) ?? folha;
  const r = folha.getBoundingClientRect();
  const a = elArea.getBoundingClientRect();
  const top = Math.max(0, elArea.scrollTop + r.top - a.top - 20);
  const foraHorizontal = r.left < a.left || r.right > a.right;
  const left = foraHorizontal ? Math.max(0, elArea.scrollLeft + r.left - a.left - 20) : elArea.scrollLeft;
  elArea.scrollTo({ top, left, behavior: 'smooth' });
}

/**
 * (Re)aplica a piscada nos nós atuais. Chamada também a cada desenho, porque o
 * redesenho troca os elementos: sem isso, qualquer desenho pendente (o atraso
 * de 450 ms da digitação, por exemplo) apagaria a piscada no meio dela.
 */
function pintarPiscada() {
  if (!estado.piscada) return;
  if (Date.now() > estado.piscada.ate) { estado.piscada = null; return; }
  const alvos = alvosDoBloco(estado.piscada.id);
  // O desenho troca os nós e cancela a rolagem suave que estava em curso
  // (a animação perde o alvo). Se o bloco saiu de vista, rola de novo — sem
  // animação, para não brigar com o que já andou.
  const alvo = trechoAMostra(alvos);
  if (alvo && !visivelNaArea(alvo)) levarBlocoAVista(alvo);
  for (const el of alvos) {
    if (el.classList.contains('piscando')) continue;
    el.classList.add('piscando');
    el.addEventListener('animationend', () => el.classList.remove('piscando'), { once: true });
  }
}

/**
 * Seleção vinda do foco na folha: mexe só na lista, no inspetor e no realce.
 * Nada de `renderizar()` — as páginas não podem ser trocadas agora.
 */

export {
  alvosDoBloco,
  marcarSelecao,
  destacarArrastoNaFolha,
  pintarArrastoNaFolha,
  celulaPranchaDe,
  definirCelulaPrancha,
  marcarCelulasPrancha,
  destacarNaFolha,
  rolarAteBloco,
  revelarBloco,
  garantirNaVista,
  rolarAtePagina,
  pintarPiscada,
};
