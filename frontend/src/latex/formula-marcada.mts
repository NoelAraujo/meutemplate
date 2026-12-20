/**
 * Fórmulas das páginas compiladas e o lugar exato de cada uma no `.tex`.
 *
 * O compilador marca cada fórmula do fonte (ver `public/busytex/marcas.js`), e as letras impressas
 * trazem `{arquivo, de, ate}`: o interior da fórmula, em posições UTF-16. O que se edita é sempre esse
 * LaTeX original, nunca os glifos da página, que não dizem se `cos` era `\cos`. Módulo puro.
 */
import { diferenca } from './linhas-impressas.mts';
import { pecasDoBloco, trocarTrecho, type PecaImpressa } from './paragrafo-impresso.mts';

type Bloco = Parameters<typeof pecasDoBloco>[0];
export interface OrigemFormula {
  arquivo: string; de: number; ate: number;
  /** O número da fórmula na compilação: não muda quando o arquivo é editado. */
  id?: number;
}
export interface FormulaDoFonte {
  arquivo: string;
  /** O trecho editável: sem os espaços e o `\label` das pontas, que ficam como estão. */
  de: number; ate: number; tex: string;
  exibicao: boolean;
  /** Ambiente em que o TeX alinha colunas ou linhas; o editor e a folha precisam de um equivalente interno. */
  alinhado?: string;
}

/** Projeto compilado antes das marcas guarda a origem por linha e ordem: não serve mais, é preciso recompilar. */
export const origemValida = (o: unknown): o is OrigemFormula => {
  const { arquivo, de, ate } = (o ?? {}) as Partial<OrigemFormula>;
  return typeof arquivo === 'string' && Number.isInteger(de) && Number.isInteger(ate) && de! >= 0 && ate! >= de!;
};
const mesma = (a: OrigemFormula, b: OrigemFormula): boolean => a.arquivo === b.arquivo && a.de === b.de && a.ate === b.ate;

const EXIBICAO = /\\begin\s*\{(equation\*?|displaymath)\}$/u;
const ALINHADO = /\\begin\s*\{((?:align|alignat|flalign|gather|multline|eqnarray)\*?)\}(?:\{[^{}]*\})?$/u;
const PONTA = String.raw`\s|\\label\s*\{[^{}]*\}|\\(?:nonumber|notag)(?![a-zA-Z])`;
const COMECO = new RegExp(`^(?:${PONTA}|%[^\\n]*\\n)*`, 'u');
const FIM = new RegExp(`(?:${PONTA})*$`, 'u');

/** Confere os delimitadores no texto atual. `null` quando o lugar já não é uma fórmula. */
export function lerFormula(texto: string, { arquivo, de, ate }: OrigemFormula): FormulaDoFonte | null {
  if (ate > texto.length) return null;
  const antes = texto.slice(Math.max(0, de - 80), de);
  const depois = texto.slice(ate, ate + 80);
  const ambiente = (EXIBICAO.exec(antes) ?? ALINHADO.exec(antes) ?? /\\begin\s*\{(math)\}$/u.exec(antes))?.[1];
  const cercas = [['$$', '$$', true], ['$', '$', false], ['\\[', '\\]', true], ['\\(', '\\)', false]] as const;
  const cerca = ambiente === undefined ? cercas.find(([a, f]) => antes.endsWith(a) && depois.startsWith(f)) : undefined;
  if (ambiente === undefined ? !cerca : !depois.startsWith(`\\end{${ambiente}}`)) return null;
  const interior = texto.slice(de, ate);
  const inicio = COMECO.exec(interior)![0].length;
  let final = inicio + interior.slice(inicio).replace(FIM, '').length;
  // `\ ` no fim é um espaço do autor: a barra não pode ficar sozinha.
  if (/(?<!\\)(?:\\\\)*\\$/u.test(interior.slice(inicio, final)) && final < interior.length) final += 1;
  return {
    arquivo, de: de + inicio, ate: de + final, tex: interior.slice(inicio, final),
    exibicao: cerca ? cerca[2] : ambiente !== 'math',
    ...(ambiente && ALINHADO.test(antes) ? { alinhado: ambiente } : {}),
  };
}

/** O que o editor de equações não saberia devolver igual, e por isso só se edita no código. */
export function soNoCodigo({ tex }: FormulaDoFonte): string | null {
  if (/(?<!\\)%/u.test(tex)) return 'tem um comentário no meio';
  if (/\\(?:label|tag|nonumber|notag|intertext|shortintertext)(?![a-zA-Z])/u.test(tex)) return 'tem rótulos ou números próprios em algumas linhas';
  if (/(?<!\\)\$/u.test(tex)) return 'tem outra fórmula dentro de um texto';
  return null;
}

const ENVELOPES: Record<string, [string, string]> = {
  gather: ['\\begin{gathered}', '\\end{gathered}'],
  multline: ['\\begin{gathered}', '\\end{gathered}'],
  eqnarray: ['\\begin{array}{rcl}', '\\end{array}'],
};
const envelope = (ambiente: string): [string, string] => ENVELOPES[ambiente.replace('*', '')] ?? ['\\begin{aligned}', '\\end{aligned}'];

/** O LaTeX como o editor de equações o abre: `&` e `\\` só valem dentro de um ambiente interno. */
export function paraOEditor({ tex, alinhado }: FormulaDoFonte): string {
  if (!alinhado || !/&|\\\\/u.test(tex)) return tex;
  const [abre, fecha] = envelope(alinhado);
  return `${abre}${tex}${fecha}`;
}

/** A volta: tira o ambiente interno. `null` quando o resultado quebraria o `.tex`. */
export function doEditor(formula: FormulaDoFonte, escrito: string): string | null {
  let tex = escrito.trim();
  if (formula.alinhado) {
    const [abre, fecha] = envelope(formula.alinhado);
    if (tex.startsWith(abre) && tex.endsWith(fecha)) tex = tex.slice(abre.length, -fecha.length).trim();
  }
  if (!tex || /(?<!\\)[$%]|\n\s*\n|(?<!\\)(?:\\\\)*\\$/u.test(tex)) return null;
  let nivel = 0;
  for (const [parte] of tex.matchAll(/\\[\s\S]|[{}]/gu)) {
    if (parte === '{') nivel += 1;
    else if (parte === '}' && --nivel < 0) return null;
  }
  return nivel ? null : tex;
}

/** A fórmula como a folha a desenha até a próxima compilação. `null` quando ela ainda não dá para desenhar. */
function paraAFolha(formula: FormulaDoFonte): string | null {
  const tex = paraOEditor(formula).replace(/(?<!\\)%[^\n]*/gu, '').replace(/\\label\s*\{[^{}]*\}|\\(?:nonumber|notag)(?![a-zA-Z])/gu, '')
    .replace(/\s+/gu, ' ').trim();
  if (/(?<!\\)\$/u.test(tex)) return null;
  return tex && `$${formula.exibicao ? '\\displaystyle ' : ''}${tex}$`;
}

/** O arquivo mudou: a fórmula anda junto, e cresce quando a mudança é dentro dela. */
export function deslocarOrigem(origem: OrigemFormula, arquivo: string, antes: string, depois: string): OrigemFormula {
  if (origem.arquivo !== arquivo) return origem;
  const { de, ateAntes, ateDepois } = diferenca(antes, depois);
  const saldo = ateDepois - ateAntes;
  if (de >= origem.de && ateAntes <= origem.ate) return saldo ? { ...origem, ate: origem.ate + saldo } : origem;
  if (de > origem.ate) return origem;
  if (ateAntes < origem.de) return saldo ? { ...origem, de: origem.de + saldo, ate: origem.ate + saldo } : origem;
  // A mudança levou um dos delimitadores: só a próxima compilação sabe o que ficou ali.
  return { ...origem, de: -1, ate: -1 };
}

/**
 * A fórmula que uma mudança no código atinge, já no lugar novo. `undefined` quando a mudança é em
 * prosa; `null` quando é numa matemática que a folha não conhece, para ninguém a procurar como texto.
 */
export function formulaTocada(blocos: readonly Bloco[], arquivo: string, antes: string, depois: string): OrigemFormula | null | undefined {
  const { de, ateAntes } = diferenca(antes, depois);
  for (const bloco of blocos) {
    for (const { pos: { origem } } of pecasDoBloco(bloco)) {
      if (origemValida(origem) && origem.arquivo === arquivo && de >= origem.de && ateAntes <= origem.ate) return deslocarOrigem(origem, arquivo, antes, depois);
    }
  }
  const inicio = antes.lastIndexOf('\n', de - 1) + 1;
  const fim = antes.indexOf('\n', de);
  for (const m of antes.slice(inicio, fim < 0 ? undefined : fim).matchAll(/(?<![\\$])\$(?!\$)[^$\n]+\$(?!\$)/gu)) {
    if (inicio + m.index < de && ateAntes < inicio + m.index + m[0].length) return null;
  }
  return undefined;
}

/**
 * Põe na folha o LaTeX novo de uma fórmula, em todas as aparições dela (a legenda também sai na lista
 * de figuras). Uma aparição são várias peças: a primeira recebe a fórmula inteira, e as outras esvaziam.
 */
export function atualizarFormula(blocos: readonly Bloco[], origem: OrigemFormula, texto: string): Array<{ id: string } & ReturnType<typeof trocarTrecho>> {
  const formula = lerFormula(texto, origem);
  const novo = formula && paraAFolha(formula);
  if (novo === null) return [];
  const pecas = blocos.flatMap((bloco) => pecasDoBloco(bloco).flatMap((peca, indice) => (
    origemValida(peca.pos.origem) && mesma(peca.pos.origem, origem) ? [{ bloco, peca, indice }] : [])));
  return [...Map.groupBy(pecas, ({ peca }) => peca.pos.formula ?? 0).values()].flatMap((aparicao) => {
    // Numa equação com fração ou expoente, quem dá a linha de base é a peça de corpo maior.
    const nota = ({ pos }: PecaImpressa): number => pos.size * 1e4 - pos.x;
    const umBloco = aparicao.every(({ bloco }) => bloco === aparicao[0].bloco);
    const dona = umBloco ? aparicao[0] : aparicao.reduce((a, b) => (nota(b.peca) > nota(a.peca) ? b : a));
    return [...Map.groupBy(aparicao, ({ bloco }) => bloco)].map(([bloco, partes]) => ({
      id: bloco.id, ...trocarTrecho(bloco, new Set(partes.map(({ indice }) => indice)), bloco === dona.bloco ? dona.indice : -1, novo),
    }));
  });
}
