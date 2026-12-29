// ============================================================================
// UMA FOLHA POR VEZ — só a folha de interesse na bancada, as demais empilhadas
// atrás dela. A rolagem fica presa à folha: trocar de folha é sempre um gesto
// explícito (navegador de páginas, Estrutura, seleção de um bloco) ou o cursor
// que passou para a folha seguinte ao digitar.
//
// É preferência de TELA: o documento, a paginação e a impressão não mudam. As
// folhas de trás ganham `folha-unica-oculta`; o monte é desenhado no `.paginas`
// (bancada.css), sem nó novo dentro da folha.
//
// Quem leva a vista a um elemento chama `trazerFolhaDe(el)` ANTES de medir ou
// focar: elemento em folha oculta não tem retângulo nem aceita foco.
//
// Eventos no `window`:
//   artbook:folha-unica-modo   ligou/desligou (pilhas e lado a lado se ajustam)
//   artbook:folha-unica        a folha de interesse mudou
// ============================================================================

const CHAVE = 'meutemplate-folha-unica-v1';
export const CLASSE_OCULTA = 'folha-unica-oculta';

const temDom = typeof document !== 'undefined' && typeof window !== 'undefined';
const raiz = temDom ? document.documentElement : null;
const paginas = temDom ? document.getElementById('paginas') : null;
const botao = temDom ? document.getElementById('folha-unica') as HTMLButtonElement | null : null;

let preferida = false;
try { preferida = localStorage.getItem(CHAVE) === 'sim'; } catch { /* preferência só nesta sessão */ }

let indice = 0;
/** Bloco que abre a folha de interesse: reencontra a folha quando entram ou saem folhas antes dela. */
let ancora: string | null = null;

/**
 * Qual folha continua em foco depois de um redesenho. Fica no mesmo número
 * enquanto a âncora estiver lá; se ela mudou de folha, vai para a mais próxima
 * que a contém (um parágrafo partido aparece em duas).
 */
export function indiceDepoisDoDesenho(idsPorFolha: readonly (readonly string[])[], anterior: number, id: string | null): number {
  const preso = Math.min(Math.max(0, anterior), Math.max(0, idsPorFolha.length - 1));
  if (!id || idsPorFolha[preso]?.includes(id)) return preso;
  let melhor = -1;
  idsPorFolha.forEach((ids, i) => {
    if (ids.includes(id) && (melhor < 0 || Math.abs(i - preso) < Math.abs(melhor - preso))) melhor = i;
  });
  return melhor < 0 ? preso : melhor;
}

/** O celular já mostra uma folha por vez, e a comparação precisa das duas colunas inteiras. */
function suspensa(): boolean {
  return raiz?.dataset.mobileMode !== undefined || raiz?.dataset.compararVersoes !== undefined;
}

export function folhaUnicaLigada(): boolean {
  return !!paginas && preferida && !suspensa();
}

/** Índice (0-based) da folha de interesse, ou null com o modo desligado. */
export function indiceDaFolhaUnica(): number | null {
  return folhaUnicaLigada() ? indice : null;
}

function folhasDaTela(): HTMLElement[] {
  return paginas ? [...paginas.querySelectorAll<HTMLElement>(':scope > .papel')] : [];
}

function idsDaFolha(folha: HTMLElement | undefined): string[] {
  return folha ? [...folha.querySelectorAll<HTMLElement>('[data-id]')].map((el) => el.dataset.id || '').filter(Boolean) : [];
}

function pintarBotao(ligada: boolean): void {
  if (!botao) return;
  botao.setAttribute('aria-checked', String(ligada));
  botao.setAttribute('aria-pressed', String(ligada));
  botao.disabled = suspensa();
  botao.title = ligada
    ? 'Voltar a mostrar todas as páginas em sequência'
    : 'Mostra só a página de interesse, com as demais empilhadas atrás. Para trocar de página, use o navegador no canto da folha ou a Estrutura.';
  const valor = document.getElementById('valor-folha-unica');
  if (valor) valor.textContent = ligada ? 'Ligado' : 'Desligado';
}

function marcar(folhas: HTMLElement[]): void {
  folhas.forEach((folha, i) => folha.classList.toggle(CLASSE_OCULTA, i !== indice));
}

/**
 * Reaplica o modo às folhas atuais. O empilhamento chama a cada desenho, antes
 * de medir a altura da bancada.
 */
export function atualizarFolhaUnica(): void {
  if (!raiz || !paginas) return;
  const ligada = folhaUnicaLigada();
  const folhas = folhasDaTela();
  pintarBotao(ligada);
  if (!ligada) {
    raiz.removeAttribute('data-folha-unica');
    for (const folha of folhas) folha.classList.remove(CLASSE_OCULTA);
    return;
  }
  // O desenho repõe o foco (figura selecionada) antes daqui: se a folha focada é
  // nova na tela, é nela que o autor está.
  const foco = document.activeElement?.closest<HTMLElement>('#paginas > .papel');
  indice = foco && !foco.classList.contains(CLASSE_OCULTA) && folhas.includes(foco)
    ? folhas.indexOf(foco)
    : indiceDepoisDoDesenho(folhas.map(idsDaFolha), indice, ancora);
  ancora = idsDaFolha(folhas[indice])[0] ?? null;
  marcar(folhas);
  raiz.dataset.folhaUnica = folhas.length > 2 ? 'monte' : folhas.length === 2 ? 'par' : 'so';
}

/** Põe a folha em foco. Devolve `true` se trocou. */
export function mostrarFolha(folha: Element | null | undefined): boolean {
  if (!folhaUnicaLigada() || !(folha instanceof HTMLElement)) return false;
  const folhas = folhasDaTela();
  const novo = folhas.indexOf(folha);
  if (novo < 0 || (novo === indice && !folha.classList.contains(CLASSE_OCULTA))) return false;
  // Esconder o campo em edição não garante o `blur` que grava o texto.
  const foco = document.activeElement;
  if (foco instanceof HTMLElement && folhas[indice]?.contains(foco)) foco.blur();
  indice = novo;
  ancora = idsDaFolha(folha)[0] ?? null;
  marcar(folhasDaTela());
  const area = paginas!.closest('.area');
  if (area) {
    area.scrollTop = 0;
    // Com as duas folhas no topo não há evento nativo, e barra de rolagem,
    // painéis ancorados e código sincronizado dependem dele.
    area.dispatchEvent(new Event('scroll'));
  }
  window.dispatchEvent(new Event('artbook:folha-unica'));
  return true;
}

/** Traz para a frente a folha que contém o elemento. Devolve `true` se trocou. */
export function trazerFolhaDe(el: Element | null | undefined): boolean {
  return mostrarFolha(el?.closest('#paginas > .papel'));
}

/** Entre os trechos de um bloco, prefere o que já está à mostra: escolher outro trocaria de folha à toa. */
export function trechoAMostra<T extends Element>(trechos: readonly T[]): T | undefined {
  return trechos.find((el) => !el.closest(`.${CLASSE_OCULTA}`)) ?? trechos[0];
}

/** A folha que o leitor está vendo: a de centro mais próximo do centro da área. */
function folhaNaVista(folhas: HTMLElement[]): number {
  const area = paginas?.closest('.area')?.getBoundingClientRect();
  if (!area) return 0;
  const x = (area.left + area.right) / 2;
  const y = (area.top + area.bottom) / 2;
  let melhor = { indice: 0, distancia: Infinity };
  folhas.forEach((folha, i) => {
    const r = folha.getBoundingClientRect();
    if (!r.height) return;   // recolhida numa pilha
    const distancia = Math.hypot(Math.max(r.left - x, x - r.right, 0), Math.max(r.top - y, y - r.bottom, 0));
    if (distancia < melhor.distancia) melhor = { indice: i, distancia };
  });
  return melhor.indice;
}

/** Lado a lado, o centro da tela cai entre duas folhas: desempata a que tem o cursor ou a seleção. */
function folhaDeInteresse(folhas: HTMLElement[]): number {
  const area = paginas?.closest('.area')?.getBoundingClientRect();
  const marcados = [document.activeElement, ...(paginas?.querySelectorAll('[data-sel]') ?? [])];
  for (const el of marcados) {
    const i = folhas.indexOf(el?.closest('#paginas > .papel') as HTMLElement);
    const r = i >= 0 ? el!.getBoundingClientRect() : null;
    if (area && r && r.height > 0 && r.bottom > area.top && r.top < area.bottom) return i;
  }
  return folhaNaVista(folhas);
}

export function definirFolhaUnica(ligar: boolean): void {
  if (!paginas || suspensa() || ligar === preferida) return;
  if (ligar) {
    const folhas = folhasDaTela();
    indice = folhaDeInteresse(folhas);
    ancora = idsDaFolha(folhas[indice])[0] ?? null;
  }
  preferida = ligar;
  try { localStorage.setItem(CHAVE, ligar ? 'sim' : 'nao'); } catch { /* preferência só nesta sessão */ }
  const mantida = indice;
  window.dispatchEvent(new Event('artbook:folha-unica-modo'));
  // Ao sair, a mesma folha continua na tela em vez de voltar ao topo do livro.
  // Se ela mora numa pilha fechada, a vista para na capa da pilha.
  const folhas = folhasDaTela();
  let i = Math.min(mantida, folhas.length - 1);
  while (i > 0 && !folhas[i].getClientRects().length) i -= 1;
  const folha = folhas[i];
  const area = paginas.closest('.area');
  if (area && folha) area.scrollTop += folha.getBoundingClientRect().top - area.getBoundingClientRect().top - 20;
  window.dispatchEvent(new Event('artbook:folha-unica'));
}

if (paginas && raiz) {
  botao?.addEventListener('click', () => definirFolhaUnica(!preferida));
  document.addEventListener('artbook:revelar-folha', (e) => { mostrarFolha((e as CustomEvent<Element>).detail); });
  new MutationObserver(() => {
    if (preferida) window.dispatchEvent(new Event('artbook:folha-unica-modo'));
    else pintarBotao(false);
  }).observe(raiz, { attributes: true, attributeFilter: ['data-mobile-mode', 'data-comparar-versoes'] });
}
