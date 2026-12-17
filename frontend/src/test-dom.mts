// filepath: web/src/test-dom.mts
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
//   const { paginar } = await import('./paginar.js');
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
export function variaveisDoCss(arquivo = '../css/artbook.css'): Map<string, string> {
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
  const vars = new Map<string, string>();
  for (const m of css.slice(abre + 1, fecha).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    vars.set(m[1], m[2].trim());
  }
  return vars;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Texto visível do HTML, para estimar quantas linhas ele ocupa. */
function textoVisivel(html: unknown): string {
  return String(html)
    .replace(/<sup class="fnmark">.*?<\/sup>/g, 'n')
    .replace(/<br\s*\/?>/gi, '\n')
    // Cada `<li>` é uma LINHA da lista. Sem isto o medidor falso lia o texto
    // corrido das entradas e uma lista de 25 itens cabia em três linhas — o
    // índice de 80 termos cabia numa folha só, e o caso de CONTINUAÇÃO (§6.8)
    // não tinha como ser provado.
    .replace(/<\/li>/gi, '\n')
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

export function definirEscalaDeLinha(fator = 1): void { escalaDeLinha = fator; }

/**
 * Altura falsa em px: linhas estimadas × entrelinha, mais um ruído
 * determinístico de ±3px. O ruído é de propósito — é o que exercita o laço de
 * correção sub-pixel de `fatiaDePalavras` e garante que os testes não dependem
 * de uma medida perfeitamente monotônica.
 */
export function alturaDe(html: unknown, larguraPx: number): number {
  const bruto = String(html);
  const porLinha = Math.max(8, (larguraPx || 1) / CHAR_PX);
  let linhas = 0;
  for (const linha of textoVisivel(bruto).split('\n')) {
    linhas += Math.max(1, Math.ceil(linha.length / porLinha));
  }
  return linhas * LINHA_PX * escalaDeLinha + (hash(bruto) % 7) - 3;
}

/** Aplica a escala ao valor cru de uma variável do CSS, quando for a entrelinha. */
function valorDaVariavel(vars: ReadonlyMap<string, string>, nome: string): string {
  const cru = vars.get(nome) || '';
  if (nome !== '--entrelinha' && nome !== '--nota-ent') return cru;
  const n = parseFloat(cru);
  return Number.isFinite(n) ? `${n * escalaDeLinha}pt` : cru;
}

/** O envelope em que `medirLote` põe cada item. Mudou lá, muda aqui. */
const ENVELOPE_DO_LOTE = '<div style="display:flow-root">';

class El {
  tagName: string;
  style: Record<string, string>;
  _html: string;
  firstElementChild: { getBoundingClientRect(): { height: number } } | null;
  classList: { add(): void; remove(): void; toggle(): void; contains(): boolean };

  constructor(tag = 'div') {
    this.tagName = tag;
    this.style = {};
    this._html = '';
    this.firstElementChild = null;
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }

  set innerHTML(v: string) {
    this._html = String(v);
    const h = this._html;
    const w = parseFloat(this.style.width) || 0;
    this.firstElementChild = h ? { getBoundingClientRect: () => ({ height: alturaDe(h, w) }) } : null;
  }

  get innerHTML(): string { return this._html; }

  /**
   * Só os envelopes do `medirLote` (paginar/medidas.ts): cada filho mede o HTML
   * que embrulha, com a mesma altura falsa que `medir` daria para ele sozinho.
   */
  get children(): Array<{ firstElementChild: El['firstElementChild'] }> {
    const w = parseFloat(this.style.width) || 0;
    return this._html.split(ENVELOPE_DO_LOTE).slice(1).map((parte) => {
      const html = parte.slice(0, -'</div>'.length);
      return { firstElementChild: html ? { getBoundingClientRect: () => ({ height: alturaDe(html, w) }) } : null };
    });
  }

  getBoundingClientRect(): { height: number } { return { height: alturaDe(this._html, parseFloat(this.style.width) || 0) }; }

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
export function instalarDomFalso(overrides: Readonly<Record<string, string>> | null = null): Map<string, string> {
  const vars = variaveisDoCss();
  if (overrides) for (const [nome, valor] of Object.entries(overrides)) vars.set(nome, valor);
  if (!instalado) {
    const globals = globalThis as unknown as {
      HTMLElement: typeof El;
      document: {
        documentElement: El;
        body: El;
        getElementById(id: string): null;
        createElement(tag: string): El;
      };
      // Os módulos de WIRING (`ui/*.js`/`.mts`) observam o DOM na importação.
      // Sem um `MutationObserver` mínimo eles nem carregam no Node, e a lógica
      // que não depende do DOM (como o padrão do empilhamento das pré-textuais)
      // ficava sem teste.
      MutationObserver: new (callback: (registros: unknown[], observador: unknown) => void) => {
        observe(alvo: unknown, opcoes?: unknown): void; disconnect(): void; takeRecords(): unknown[];
      };
    };
    globals.HTMLElement = El;
    globals.document = {
      documentElement: new El('html'),
      body: new El('body'),
      getElementById: () => null,
      createElement: (t: string) => new El(t),
    };
    globals.MutationObserver = class {
      observe(_alvo: unknown, _opcoes?: unknown): void { /* nada a observar no DOM falso */ }
      disconnect(): void { /* idem */ }
      takeRecords(): unknown[] { return []; }
    } as unknown as typeof MutationObserver;
    instalado = true;
  }
  const globals = globalThis as unknown as {
    getComputedStyle(element: unknown): { getPropertyValue(nome: string): string };
  };
  globals.getComputedStyle = () => ({
    getPropertyValue: (nome) => valorDaVariavel(vars, nome),
  });
  return vars;
}

export { LINHA_PX };
