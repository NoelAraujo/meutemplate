// filepath: web/src/test-dom.mjs
// ============================================================================
// DOM falso para os testes de `paginar.js` rodarem no Node.
//
// `paginar.js` é puro em relação ao documento, mas mede altura com um
// `#medidor` invisível — e importa o MathLive (via `blocks/registry.js`), que
// exige `HTMLElement` só para carregar. Este arquivo supre os dois.
//
// A altura é FALSA, mas determinística e realista: estima as linhas de texto a
// partir da largura da coluna, como o navegador faria. As medidas (mm/pt) vêm
// do `:root` do `artbook.css` — o teste nunca diverge do CSS de verdade.
//
// Importe este módulo ANTES de importar `paginar.js`:
//
//   import { instalarDomFalso } from './test-dom.mts';
//   instalarDomFalso();
//   const { paginar } = await import('./paginar.ts');
// ============================================================================

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const AQUI = dirname(fileURLToPath(import.meta.url));

/** Altura de uma linha de texto em px: `pxDe('12.24pt')` = `--entrelinha`. */
const LINHA_PX = 16.32;

/** Largura média de um caractere em px (corpo de 10pt na TeX Gyre Heros). */
const CHAR_PX = 6.2;

const ENTIDADES = /&(?:[a-z]+|#\d+);/gi;

/**
 * Variáveis do bloco `:root` de um CSS do `web/`, em texto cru (sem converter
 * para px) — é o que `getComputedStyle().getPropertyValue()` devolveria.
 *
 * Os comentários saem antes da busca de propósito: `:root` aparece citado num
 * comentário do cabeçalho do artbook.css, e uma chave dentro de comentário
 * desbalancearia a contagem que delimita o bloco.
 */
export function variaveisDoCss(arquivo = '../css/artbook.css') {
  const css = readFileSync(join(AQUI, arquivo), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const regra = /:root\s*\{/.exec(css);
  if (!regra) return new Map();
  const abre = regra.index + regra[0].length - 1;
  let nivel = 0;
  let fecha = css.length;
  for (let i = abre; i < css.length; i += 1) {
    if (css[i] === '{') nivel += 1;
    else if (css[i] === '}') { nivel -= 1; if (nivel === 0) { fecha = i; break; } }
  }
  const vars = new Map();
  for (const m of css.slice(abre + 1, fecha).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    vars.set(m[1], m[2].trim());
  }
  return vars;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Texto visível do HTML, para estimar quantas linhas ele ocupa. */
function textoVisivel(html: string) {
  return String(html)
    .replace(/<sup class="fnmark">.*?<\/sup>/g, 'n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(ENTIDADES, 'x');
}

/**
 * Fator aplicado à entrelinha. Existe para os testes conseguirem variar quantas
 * linhas cabem numa coluna — e ele vale para os DOIS lados: a altura medida e o
 * `--entrelinha` que o app lê. Sem essa coerência, `linhaAltura` (usado na
 * regra de viúva/órfã) divergiria da altura medida e o teste mediria mentira.
 */
let escalaDeLinha = 1;

export function definirEscalaDeLinha(fator = 1) { escalaDeLinha = fator; }

/**
 * Altura falsa em px: linhas estimadas × entrelinha, mais um ruído
 * determinístico de ±3px. O ruído é de propósito — é o que exercita o laço de
 * correção sub-pixel de `fatiaDePalavras` e garante que os testes não dependem
 * de uma medida perfeitamente monotônica.
 */
export function alturaDe(html: unknown, larguraPx: number) {
  const bruto = String(html);
  const porLinha = Math.max(8, (larguraPx || 1) / CHAR_PX);
  let linhas = 0;
  for (const linha of textoVisivel(bruto).split('\n')) {
    linhas += Math.max(1, Math.ceil(linha.length / porLinha));
  }
  return linhas * LINHA_PX * escalaDeLinha + (hash(bruto) % 7) - 3;
}

/** Aplica a escala ao valor cru de uma variável do CSS, quando for a entrelinha. */
function valorDaVariavel(vars: Map<string, string>, nome: string) {
  const cru = vars.get(nome) || '';
  if (nome !== '--entrelinha' && nome !== '--nota-ent') return cru;
  const n = parseFloat(cru);
  return Number.isFinite(n) ? `${n * escalaDeLinha}pt` : cru;
}

class El {
  _html: string;
  classList: { add: () => void; remove: () => void; toggle: () => void; contains: () => boolean };
  firstElementChild: { getBoundingClientRect: () => { height: number } } | null;
  style: Record<string, string>;
  tagName: string;
  constructor(tag = 'div') {
    this.tagName = tag;
    this.style = {};
    this._html = '';
    this.firstElementChild = null;
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }

  set innerHTML(v) {
    this._html = String(v);
    const h = this._html;
    const w = parseFloat(this.style.width) || 0;
    this.firstElementChild = h ? { getBoundingClientRect: () => ({ height: alturaDe(h, w) }) } : null;
  }

  get innerHTML() { return this._html; }

  getBoundingClientRect() { return { height: alturaDe(this._html, parseFloat(this.style.width) || 0) }; }

  appendChild() {}
  setAttribute() {}
  addEventListener() {}
  remove() {}
}

let instalado = false;

/**
 * Instala o DOM falso nos globais. Idempotente.
 *
 * @param {object|null} overrides medidas do livro a FIXAR, no lugar das lidas do
 *   `artbook.css`. Serve para o retrato de paginação não ficar vermelho quando o
 *   CSS visual muda: quem quer testar `paginar()` fixa as medidas; quem quer
 *   testar o contrato com o CSS não passa nada e lê o arquivo de verdade.
 * @returns {Map<string,string>} as variáveis do `:root` do artbook.css
 */
export function instalarDomFalso(overrides: object | null = null) {
  const vars = variaveisDoCss();
  if (overrides) for (const [nome, valor] of Object.entries(overrides)) vars.set(nome, valor);
  if (!instalado) {
    // @ts-expect-error TS(2322): Type 'typeof El' is not assignable to type '{ new ... Remove this comment to see the full error message
    globalThis.HTMLElement = El;
    globalThis.document = {
      // @ts-expect-error TS(2740): Type 'El' is missing the following properties from... Remove this comment to see the full error message
      documentElement: new El('html'),
      // @ts-expect-error TS(2740): Type 'El' is missing the following properties from... Remove this comment to see the full error message
      body: new El('body'),
      getElementById: () => null,
      // @ts-expect-error TS(2322): Type '(t: string | undefined) => El' is not assign... Remove this comment to see the full error message
      createElement: (t: string | undefined) => new El(t),
    };
    instalado = true;
  }
  // @ts-expect-error TS(2740): Type '{ getPropertyValue: (nome: string) => any; }... Remove this comment to see the full error message
  globalThis.getComputedStyle = () => ({
    getPropertyValue: (nome) => valorDaVariavel(vars, nome),
  });
  return vars;
}

export { LINHA_PX };
