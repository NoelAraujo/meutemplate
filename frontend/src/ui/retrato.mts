// filepath: web/src/ui/retrato.mts
// ============================================================================
// O RETRATO DAS PRIMEIRAS FOLHAS — o que aparece enquanto o editor baixa.
//
// Ao reabrir, a folha só existe depois de baixar o motor e paginar. O retrato é
// o HTML já desenhado das primeiras folhas, guardado na visita anterior: entra
// por cima da área assim que a casca monta e sai quando a folha de verdade está
// pronta. É imagem, não documento — `inert`, e removido do DOM na troca.
//
// Regras que o mantêm honesto:
// - só aparece se o documento salvo for EXATAMENTE o que foi retratado (tamanho
//   e hash do texto gravado) e a janela tiver a mesma largura; na dúvida fica o
//   esqueleto;
// - mora no IndexedDB, não no localStorage: lá ele disputaria a cota com o
//   próprio documento, e quem perderia seria o documento;
// - qualquer falha aqui é silenciosa. O editor abre igual sem ele.
// ============================================================================

const BANCO = 'meutemplate-retrato';
const LOJA = 'retrato';
const CHAVE = 'atual';
const CHAVE_DOCUMENTO = 'artbook-doc-v2';        // a mesma do state.ts
const VERSAO = 1;
const ESPERA = 2000;                             // ms parado antes de retratar
const HTML_MAXIMO = 700_000;
const IMAGEM_EMBUTIDA_MAXIMA = 60_000;
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

/** Atributos do <html> que o CSS da folha consulta (ver app.ts e a bancada). */
const ATRIBUTOS = [
  'data-perfil-documento', 'data-composicao', 'data-familia-template', 'data-fontes-inline', 'data-tamanhos-inline',
  'data-folha-exercicios', 'data-pretextuais-empilhados', 'data-postextuais-empilhados', 'data-paginas-pares',
  'data-folha-unica',
  'data-frente-verso',
];
const VARIAVEIS = ['--zoom', '--altura-livro', '--altura-revista'];

export interface Retrato {
  versao: number;
  documento: { tamanho: number; hash: number };
  largura: number;
  raiz: Record<string, string>;
  css: string[];
  estilo: Record<string, string>;
  html: string;
}

/** FNV-1a de 32 bits: barato para texto grande, e o tamanho desempata. */
export function impressaoDoTexto(texto: string): { tamanho: number; hash: number } {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i += 1) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193);
  return { tamanho: texto.length, hash: h >>> 0 };
}

/** O retrato ainda é deste documento, nesta largura de janela? */
export function retratoServe(retrato: Retrato | null | undefined, texto: string | null, largura: number): retrato is Retrato {
  if (!retrato || retrato.versao !== VERSAO || !texto || retrato.largura !== largura) return false;
  if (retrato.documento.tamanho !== texto.length) return false;
  return retrato.documento.hash === impressaoDoTexto(texto).hash;
}

function naLoja<T>(modo: IDBTransactionMode, pedir: (loja: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const abrir = indexedDB.open(BANCO, 1);
    abrir.onupgradeneeded = () => { abrir.result.createObjectStore(LOJA); };
    abrir.onerror = () => reject(abrir.error);
    abrir.onsuccess = () => {
      const db = abrir.result;
      const transacao = db.transaction(LOJA, modo);
      const pedido = pedir(transacao.objectStore(LOJA));
      transacao.oncomplete = () => { db.close(); resolve(pedido.result); };
      transacao.onabort = transacao.onerror = () => { db.close(); reject(transacao.error); };
    };
  });
}

// ---------------------------------------------------------------------------
// Mostrar (casca Svelte, antes do motor)
// ---------------------------------------------------------------------------

/** Começa a leitura; chamada cedo para correr junto com a montagem da casca. */
export async function lerRetrato(): Promise<Retrato | null> {
  try {
    const retrato = await naLoja<Retrato | undefined>('readonly', (loja) => loja.get(CHAVE));
    return retratoServe(retrato, localStorage.getItem(CHAVE_DOCUMENTO), window.innerWidth) ? retrato : null;
  } catch { return null; }
}

function folhaCarregada(caminho: string): Promise<void> {
  const link = document.querySelector<HTMLLinkElement>(`link[data-perfil-css="${caminho}"]`);
  if (!link) return Promise.reject(new Error(`sem ${caminho}`));
  if (link.dataset.carregado === 'sim') return Promise.resolve();
  return new Promise((resolve, reject) => {
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => reject(new Error(caminho)), { once: true });
  });
}

/**
 * Põe o retrato na camada de carregamento. Chamar depois que os <link> dos
 * perfis existirem. Não faz nada se a folha de verdade chegar primeiro.
 */
export async function mostrarRetrato(camada: HTMLElement, leitura: Promise<Retrato | null>): Promise<void> {
  try {
    const retrato = await leitura;
    if (!retrato || camada.hidden) return;
    await Promise.all(retrato.css.map(folhaCarregada));
    if (camada.hidden) return;
    const raiz = document.documentElement;
    // Se o motor já escreveu os atributos, os dele valem.
    for (const [nome, valor] of Object.entries(retrato.raiz)) if (!raiz.hasAttribute(nome)) raiz.setAttribute(nome, valor);
    const quadro = document.createElement('div');
    quadro.className = 'folha-retrato';
    quadro.inert = true;
    quadro.setAttribute('aria-hidden', 'true');
    for (const [nome, valor] of Object.entries(retrato.estilo)) quadro.style.setProperty(nome, valor);
    quadro.innerHTML = `<div class="lupa"><div class="paginas">${retrato.html}</div></div>`;
    camada.append(quadro);
    camada.classList.add('com-retrato');
  } catch { /* fica o esqueleto */ }
}

/** Tira o retrato do DOM: ninguém pode achar um `.papel` que não é de verdade. */
export function tirarRetrato(camada: HTMLElement): void {
  camada.querySelector('.folha-retrato')?.remove();
  camada.classList.remove('com-retrato');
}

// ---------------------------------------------------------------------------
// Tirar (app.ts, com a folha parada)
// ---------------------------------------------------------------------------

/** Cópia de uma folha sem o que é da sessão, do editor ou pesado demais. */
function copiaDaFolha(folha: HTMLElement): HTMLElement {
  const copia = folha.cloneNode(true) as HTMLElement;
  const originais = folha.querySelectorAll<HTMLElement>('img, iframe, canvas, object, embed');
  copia.querySelectorAll<HTMLElement>('img, iframe, canvas, object, embed').forEach((el, i) => {
    const imagem = el instanceof HTMLImageElement ? el : null;
    const src = imagem?.getAttribute('src') ?? '';
    // `blob:` morre com a aba; `data:` grande encheria o banco.
    if (imagem && !src.startsWith('blob:') && !(src.startsWith('data:') && src.length > IMAGEM_EMBUTIDA_MAXIMA)) return;
    const vaga = document.createElement('img');
    vaga.className = `${el.className} retrato-vaga`;
    vaga.src = PIXEL;
    vaga.alt = '';
    vaga.style.cssText = `${el.style.cssText};width:${originais[i].offsetWidth}px;height:${originais[i].offsetHeight}px`;
    el.replaceWith(vaga);
  });
  for (const el of [copia, ...copia.querySelectorAll<HTMLElement>('*')]) {
    if (!(el instanceof SVGElement)) el.removeAttribute('id');   // no SVG, `url(#…)` depende dele
    el.removeAttribute('data-sel');
    el.removeAttribute('contenteditable');
  }
  return copia;
}

/** Monta o retrato do que está na tela, ou null se não há o que retratar. */
function retratar(area: HTMLElement, paginas: HTMLElement, texto: string, css: readonly string[]): Retrato | null {
  const lupa = paginas.parentElement;
  if (!lupa) return null;
  const inicio = paginas.getBoundingClientRect().top;
  const folhas: string[] = [];
  for (const folha of paginas.querySelectorAll<HTMLElement>(':scope > .papel')) {
    if (!folha.getClientRects().length) continue;                // recolhida na pilha
    if (folha.getBoundingClientRect().top - inicio > area.clientHeight) break;
    folhas.push(copiaDaFolha(folha).outerHTML);
  }
  const html = folhas.join('');
  if (!html || html.length > HTML_MAXIMO) return null;
  const raiz = document.documentElement;
  const a = area.getBoundingClientRect();
  const l = lupa.getBoundingClientRect();
  return {
    versao: VERSAO,
    documento: impressaoDoTexto(texto),
    largura: window.innerWidth,
    raiz: Object.fromEntries(ATRIBUTOS.filter((nome) => raiz.hasAttribute(nome)).map((nome) => [nome, raiz.getAttribute(nome)!])),
    css: css.filter((caminho) => caminho !== 'css/artbook.css'),  // a base já vem no CSS do app
    estilo: {
      left: `${l.left - a.left + area.scrollLeft}px`,
      top: `${l.top - a.top + area.scrollTop}px`,
      ...Object.fromEntries(VARIAVEIS.map((nome) => [nome, raiz.style.getPropertyValue(nome)])),
    },
    html,
  };
}

/**
 * Retrata a folha quando ela para de mudar (ou a aba vai para o fundo).
 * `textoSalvo` devolve o documento gravado se ele for o que está na tela.
 */
export function criarRetratista({ area, paginas, textoSalvo, permitido, css }: {
  area: HTMLElement;
  paginas: HTMLElement;
  textoSalvo: () => string | null;
  permitido: () => boolean;
  css: () => readonly string[];
}): void {
  if (typeof indexedDB === 'undefined') return;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function tirar(): void {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    try {
      const texto = permitido() ? textoSalvo() : null;
      const retrato = texto ? retratar(area, paginas, texto, css()) : null;
      // Sem retrato possível, o antigo sai: pode ser de um projeto já excluído.
      naLoja<unknown>('readwrite', (loja) => (retrato ? loja.put(retrato, CHAVE) : loja.delete(CHAVE)) as IDBRequest<unknown>)
        .catch(() => { /* sem espaço ou modo privado: abre com o esqueleto */ });
    } catch { /* idem */ }
  }
  function agendar(): void {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      const folga = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 0));
      folga(() => { if (timer !== null) tirar(); });
    }, ESPERA);
  }
  document.addEventListener('artbook:documento-renderizado', agendar);
  window.addEventListener('artbook:zoom', agendar);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && timer !== null) tirar();
  });
  agendar();
}
