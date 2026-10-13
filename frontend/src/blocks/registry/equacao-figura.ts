// filepath: web/src/blocks/registry/equacao-figura.ts
import { paraLaTeX } from '../../inline.ts';
import { htmlMatematica } from '../../matematica.ts';
import { htmlDoQuadro } from '../../math/figuras.ts';
import { attr, attrEtiqueta, creditoDe, esc } from './comum.ts';
import type { BlocoComum, ContextoBloco, DefinicaoBloco } from './comum.ts';
import { fonteTeX, identificacaoAcima, identificacaoTeX, perfilAbnt } from './legenda-tex.ts';
import { legendaHTML, identificacaoIlustracaoUnipHTML, fonteIlustracaoUnipHTML } from './desenho.ts';

// ===========================================================================
// A equação COM figura (o bloco Equação quando tem `dados.figura`)
// ===========================================================================
/**
 * O gráfico toma o lugar da equação, e a EQUAÇÃO VIRA A LEGENDA da figura.
 *
 * A legenda é a MESMA das outras figuras (`legendaHTML`): rótulo "Figura N" em
 * negrito-itálico sublinhado, travessão, crédito editável na folha, e o texto
 * embaixo recuado 0,5cm. O que muda é o TEXTO: em vez de uma legenda escrita à
 * mão, é o desenho da equação — por isso ele não é editável ali (quem edita é o
 * painel do MathLive, clicando nele) e não leva o número da equação, que agora
 * é o número da figura.
 *
 * O quadro (`htmlDoQuadro`) é um espaço de altura fixa: quem desenha o Plotly
 * dentro dele é o satélite `ui/figura-plot.mjs`, DEPOIS da paginação — um
 * componente interativo não pode ser medido nem reconstruído pelo paginador.
 */
export function htmlDaEquacaoComFigura({ bloco, ctx, tex, figura, def }: {
  bloco: BlocoComum;
  ctx: ContextoBloco;
  tex: string;
  figura: { tipo?: unknown; altura?: unknown };
  def: DefinicaoBloco;
}): string {
  const equacao = htmlMatematica(tex, {
    exibicao: true,
    bloco: false,
    atributos: `${attr(bloco, def)} data-campo="latex"`,
    numero: '',
  });
  const legenda = legendaHTML({ bloco, ctx, rotulo: esc(ctx.numeros?.get(bloco.id) || 'Figura'),
    texto: equacao, campoLegenda: 'latex', textoEditavel: false });
  if (ctx.documento?.estilo?.id === 'tcc-unip') {
    const rotulo = esc(ctx.numeros?.get(bloco.id) || 'Figura');
    return `<figure class="equacao-figura"${attr(bloco, def)}${attrEtiqueta(bloco)}>`
      + identificacaoIlustracaoUnipHTML({ bloco, ctx, rotulo, texto: equacao, campoLegenda: 'latex', textoEditavel: false })
      + htmlDoQuadro({ id: bloco.id, tipo: figura.tipo, tex, altura: figura.altura })
      + fonteIlustracaoUnipHTML({ bloco, ctx })
      + '</figure>';
  }
  return `<figure class="equacao-figura"${attr(bloco, def)}${attrEtiqueta(bloco)}>`
    + htmlDoQuadro({ id: bloco.id, tipo: figura.tipo, tex, altura: figura.altura })
    + legenda
    + '</figure>';
}

/**
 * Ambiente de VÁRIAS LINHAS cujo irmão INTERNO é quem vive dentro de outro modo
 * matemático.
 *
 * `align*` e companhia são ambientes de EXIBIÇÃO: aninhá-los noutro ambiente de
 * equação — ou dentro de `$…$` — o amsmath recusa ("Erroneous nesting of equation
 * structures", "\begin{align*} allowed only in paragraph mode"). E é justamente
 * o que a legenda da figura (`$…$`) e o `\sideequation` (que embrulha em
 * `$\displaystyle …$`) fazem. O próprio amsmath aponta a saída: o ambiente vira
 * o seu irmão interno, `aligned`/`gathered`.
 */
const IRMAO_INTERNO: Record<string, string> = {
  align: 'aligned', 'align*': 'aligned',
  alignat: 'alignedat', 'alignat*': 'alignedat',
  flalign: 'aligned', 'flalign*': 'aligned',
  eqnarray: 'aligned', 'eqnarray*': 'aligned',
  equation: 'aligned', 'equation*': 'aligned',
  gather: 'gathered', 'gather*': 'gathered',
  multline: 'gathered', 'multline*': 'gathered',
};

/** O ambiente que envolve TODO o tex, ou null (`\begin{matrix}` NÃO conta: ele
 *  já vive em modo matemático e pode ser aninhado). */
function ambienteDeExibicao(tex: string): { nome: string; corpo: string } | null {
  const m = /^\s*\\begin\{([a-zA-Z]+\*?)\}([\s\S]*)\\end\{\1\}\s*$/.exec(tex);
  if (!m || !IRMAO_INTERNO[m[1]]) return null;
  return { nome: m[1], corpo: m[2] };
}

/**
 * O tex pronto para ir DENTRO de outro modo matemático (`$…$`, `\sideequation`).
 * Fórmula solta sai como está; ambiente de exibição vira o irmão interno.
 */
export function equacaoEmModoMatematico(tex: string): string {
  const env = ambienteDeExibicao(tex);
  if (!env) return tex;
  const interno = IRMAO_INTERNO[env.nome];
  return `\\begin{${interno}}${env.corpo}\\end{${interno}}`;
}

/**
 * O tex da equação como BLOCO (o caminho sem figura). Ambiente de várias linhas
 * já é display por si: sai como está, sem `\[ … \]` em volta (que o aninharia).
 * Se o autor numerou e o ambiente é uma variante com `*`, o `*` sai — é ele que
 * impede a numeração — e a etiqueta entra logo depois do `\begin`.
 */
export function equacaoComoBloco(tex: string, { numerada, etiqueta }: { numerada: boolean; etiqueta: string }): string {
  const env = ambienteDeExibicao(tex);
  if (env) {
    const nome = numerada && env.nome.endsWith('*') ? env.nome.slice(0, -1) : env.nome;
    const corpo = nome === env.nome ? tex : `\\begin{${nome}}${env.corpo}\\end{${nome}}`;
    if (!numerada || !etiqueta) return corpo;
    return corpo.replace(`\\begin{${nome}}`, `\\begin{${nome}}\\label{${etiqueta}}`);
  }
  // Numerada: ambiente `equation` do amsmath, que é quem numera e resolve o
  // `\eqref{}`. Sem número: `\[ … \]`, como o `$$…$$`.
  if (!numerada) return `\\[ ${tex} \\]`;
  return `\\begin{equation}${etiqueta ? `\\label{${etiqueta}}` : ''}\n  ${tex}\n\\end{equation}`;
}
/**
 * O `.tex` do bloco Equação COM figura: o PNG no lugar da equação, a equação na
 * legenda e o bloco na contagem das FIGURAS — a mesma convenção que a folha
 * desenha (e a mesma do bloco Figura: `sidefigure` + `\sidecaption`).
 *
 * A equação entra na legenda como `$\displaystyle …$` porque é assim que ela
 * aparece embaixo do gráfico na folha (display math, mas dentro do texto da
 * legenda). E, enquanto houver figura, `numerada` não vale: quem numera é a
 * figura — é a assimetria que existia entre a tela e o PDF que deixou de
 * existir aqui.
 */
export function toTeXDaEquacaoComFigura({ bloco, tex, etiqueta, png, perfil }: {
  bloco: BlocoComum;
  tex: string;
  etiqueta: string;
  png: string;
  perfil?: unknown;
}): string {
  const credito = creditoDe(bloco);
  const legenda = `$\\displaystyle ${equacaoEmModoMatematico(tex)}$`;
  if (perfilAbnt(perfil)) {
    // Mesma identificação ABNT do bloco Figura (ver `blocos/figura.ts`).
    const identificacao = identificacaoTeX({ perfil, bloco, tipo: 'figura', rotulo: 'Figura~\\thefigure', titulo: legenda });
    const acima = identificacaoAcima(perfil, 'figura');
    const fonte = fonteTeX(perfil, bloco, 'figura');
    return '\\begin{sidefigure}\n'
      + '  \\refstepcounter{figure}' + (etiqueta ? `\\label{${etiqueta}}` : '') + '\n'
      + '  \\begin{minipage}{\\linewidth}\n'
      + (acima ? `  ${identificacao}\n` : '')
      + `  {\\centering\\includegraphics[width=\\linewidth]{${png}}\\par}\n`
      + (acima ? '' : `  ${identificacao}\n`)
      + (fonte ? `  ${fonte}\n` : '')
      + '  \\end{minipage}\n'
      + '\\end{sidefigure}';
  }
  const linha = credito
    ? `  \\renewcommand{\\sidecaptioncredit}{${paraLaTeX(credito)}}\n`
      + `  \\sidecaption[Figura \\thefigure]{${legenda}}\n`
    : '  {\\justifying\\footnotesize\\color{notegray}%\n'
      + '   \\noindent\\textbf{\\textit{\\uline{Figura \\thefigure}}}\\par\n'
      + `   \\vspace{2pt}\\leftskip=\\captionlegendindent\\relax ${legenda}\\par}\n`;
  return `\\begin{sidefigure}\n`
    + '  \\refstepcounter{figure}' + (etiqueta ? `\\label{${etiqueta}}` : '') + '\n'
    + `  \\includegraphics[width=\\linewidth]{${png}}\n`
    + linha
    + '\\end{sidefigure}';
}
