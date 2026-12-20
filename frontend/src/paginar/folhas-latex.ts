/** As folhas de um projeto LaTeX compilado: cada texto, traço e imagem onde o PDF o pôs. */
import { attr, editavel, meio } from '../blocks/registry/comum.ts';
import { esc } from '../esc.ts';
import { analisar, html } from '../inline.ts';
import { origemValida } from '../latex/formula-marcada.mts';
import { pretextuaisGerados } from '../latex/pretextuais-gerados.mts';
import { pedacosDoBloco, type PedacoImpresso, type Peca } from '../latex/paragrafo-impresso.mts';
import type { BlocoEstado } from '../state.ts';

const finitos = (...n: unknown[]): boolean => n.every(Number.isFinite);

function tracos(json: unknown, total: number): string[] {
  let folhas: unknown;
  try { folhas = typeof json === 'string' ? JSON.parse(json) : []; } catch { folhas = []; }
  return Array.from({ length: total }, (_, i) => {
    const linhas: unknown = Array.isArray(folhas) ? folhas[i] : undefined;
    return (Array.isArray(linhas) ? linhas : []).filter((l) => Array.isArray(l) && l.length === 4 && finitos(...l)).map(([x, y, w, h]) =>
      `<span aria-hidden="true" style="position:absolute;pointer-events:none;background:currentColor;left:${x}pt;top:${y}pt;width:${w}pt;height:${h}pt"></span>`).join('');
  });
}

function familiaDe({ font, mono }: Peca): string {
  const fonte = typeof font === 'string' ? font : '';
  return /cursor/i.test(fonte) ? 'cursor'
    : mono || /(?:mono|cmtt|lmtt)/i.test(fonte) ? 'mono'
    : /(?:palladio|palatino|pagella|ppl|qpl|pazo)/i.test(fonte) ? 'palatino'
    : /(?:nimbussan|helvetica|heros|phv|qhv)/i.test(fonte) ? 'sans'
    : /(?:cmr|lmr|latinmodernroman)/i.test(fonte) ? 'romana' : '';
}
const corpoDe = (size: number): string => `font-size:calc(var(--corpo) * ${size / 9.9626});`;
const estiloDe = ({ size, color, italico, bold, smallcaps, font }: Peca): string => corpoDe(size)
  + (typeof color === 'string' && /^[a-f0-9]{6}$/i.test(color) ? `color:#${color};` : '')
  + (italico ? 'font-style:italic;' : '') + (bold ? 'font-weight:700;' : '')
  + (smallcaps ? 'font-variant-caps:small-caps;' : '')
  + (typeof font === 'string' && font.includes('+onum') ? 'font-variant-numeric:oldstyle-nums;' : '');

/** Distância do alto da caixa do parágrafo à primeira linha de base. */
const ALTURA = 0.83;

function paragrafoHtml(bloco: BlocoEstado, pedaco: PedacoImpresso, inline: (texto: string) => string, atributos: string): string {
  const { base, partes, corre, x, y, linhas, entrelinha, continua } = pedaco;
  const topo = y - base.size * ALTURA;
  const esquerda = corre ? x : Math.min(...partes.map(({ pos }) => pos.x));
  const largura = corre ? pedaco.largura : Math.max(...partes.map(({ pos }) => pos.x + (pos.width || 0))) - esquerda;
  const miolo = partes.map(({ id, texto, pos, antes, depois, sobe }) => {
    // Os espaços das pontas ficam fora do trecho: dentro, entrariam na largura medida.
    const [, frente, meioDoTexto, tras] = /^(\s*)([\s\S]*?)(\s*)$/u.exec(texto)!;
    const lugar = corre ? (sobe ? `vertical-align:${sobe}pt;` : '')
      : `left:${pos.x - esquerda}pt;--base-latex:${pos.y - topo}pt;--altura-base-latex:${pos.size * ALTURA}pt;line-height:${Math.max(entrelinha, pos.size)}pt;`;
    return esc(antes + frente) + (meioDoTexto || partes.length === 1
      ? `<span class="linha-latex" data-peca="${esc(id)}" data-fonte-latex="${familiaDe(pos)}"`
        // Fórmula não se digita letra a letra: o clique abre o LaTeX dela no editor de equações.
        // O lugar no arquivo fica fora do HTML: ele muda a cada tecla, e a folha igual não é redesenhada.
        + (origemValida(pos.origem) ? ` data-formula-latex="${pos.formula ?? 0}-${pos.origem.id ?? 0}" contenteditable="false"` : '')
        + (pos.width > 0 ? ` data-largura-latex="${pos.width}"` : '')
        + (corre ? ` data-original-latex="${esc(pos.original)}"` : pos.hifen ? ' data-hifen' : '')
        + ` style="${lugar}${estiloDe(pos)}">${inline(meioDoTexto)}</span>` : '') + esc(tras + depois);
  }).join('');
  return `<p class="par par-latex"${atributos} data-fonte-latex="${familiaDe(base)}"`
    + (continua === undefined ? '' : ` data-continuacao-de="${encodeURIComponent(continua)}"`)
    + (corre ? ` data-corre data-altura-latex="${linhas * entrelinha}"` : '')
    + ` data-fim-latex="${pedaco.fim}" style="left:${esquerda}pt;--base-latex:${y}pt;--altura-base-latex:${base.size * ALTURA}pt;width:${largura}pt;`
    + (corre ? `text-indent:${pedaco.recuo}pt;line-height:${entrelinha}pt;text-align:${pedaco.alinhamento};${corpoDe(base.size)}`
      : `height:${pedaco.fim - topo + base.size * 0.3}pt;`) + `">${miolo}</p>`;
}

function figuraHtml({ id, dados }: BlocoEstado): string {
  const { x, y, w, h } = dados.posLatex as Record<string, number>;
  if (!finitos(x, y, w, h) || !/^imagens\/[a-zA-Z0-9_.-]+$/u.test(String(dados.imagem))) return '';
  return `<figure class="figura" data-id="${esc(id)}" style="position:absolute;margin:0;left:${x}pt;top:${y}pt;width:${w}pt;height:${h}pt">`
    + `<img style="width:100%;height:100%" src="${esc(dados.imagem)}" alt="${esc(dados.legenda)}"></figure>`;
}

/** O HTML de cada folha, na ordem. */
export function htmlDasFolhasLatex(blocos: readonly BlocoEstado[], total: number, tracosJson: unknown, ctx: any, registry: any): string[] {
  const folhas = tracos(tracosJson, total);
  const gerados = pretextuaisGerados(blocos);
  for (const bloco of blocos) {
    if (!bloco.dados?.posLatex) continue;
    if (bloco.tipo === 'figura') {
      const { pagina } = bloco.dados.posLatex as { pagina: number };
      if (folhas[pagina] !== undefined) folhas[pagina] += figuraHtml(bloco);
      continue;
    }
    const contadorMat = { prox: 0 };
    const contexto = meio(ctx, bloco, 'texto');
    const inline = (texto: string): string => texto.split(/\n\s*\n/u)
      .map((t) => html(analisar(t, ctx.contadorNotas, contadorMat, ctx.contadorLacunas).pedacos, contexto)).join('<br><br>');
    const atributos = attr(bloco, registry.paragrafo) + (gerados.has(bloco.id)
      ? ' data-gerado-latex contenteditable="false" aria-readonly="true"'
      : editavel(bloco, 'texto'));
    for (const pedaco of pedacosDoBloco(bloco)) {
      if (folhas[pedaco.pagina] !== undefined) folhas[pedaco.pagina] += paragrafoHtml(bloco, pedaco, inline, atributos);
    }
  }
  return folhas;
}
