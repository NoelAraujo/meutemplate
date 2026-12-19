/**
 * Parágrafos das páginas compiladas.
 *
 * O PDF só conhece linhas. O compilador informa a que parágrafo cada uma pertence (ver
 * `backend/capture.lua`), e aqui elas voltam a ser um bloco só: o texto corre inteiro no bloco, e cada
 * trecho impresso fica como uma `Peca`, com a posição, a fonte e a origem no `.tex`. Sem edição, as
 * peças são desenhadas onde o PDF as pôs; editado, o parágrafo volta a correr na largura da coluna, até
 * recompilar.
 */
import type { FonteDaLinha } from './linhas-impressas.mts';

interface BlocoEstado { id: string; tipo: string; dados: Record<string, unknown> }

export interface Posicao {
  pagina: number; x: number; y: number; width: number; size: number;
  /** O texto que o PDF traz, quando o do bloco já é outro. */
  original?: string;
  /** Parágrafo e linha do LaTeX; peças da mesma `fila` estão na mesma linha. */
  par?: number; fila?: number;
  caixa?: [esquerda: number, direita: number, alinha: string, entrelinha: number];
  hifen?: boolean; fonte?: FonteDaLinha; glifos?: [number, number, number];
  font?: string; color?: string; formula?: number; latex?: string;
  /** Letra de fórmula: o interior dela no `.tex` (ver `formula-marcada.mts`). */
  origem?: unknown;
  bold?: boolean; italico?: boolean; mono?: boolean; smallcaps?: boolean;
}
/** `de` e `ate` são o lugar da peça no texto atual do bloco. */
export interface Peca extends Posicao { original: string; de: number; ate: number }
interface PosicaoDoBloco extends Posicao { pecas?: Peca[] }
export interface PecaImpressa { id: string; texto: string; pos: Peca }

const posicao = (dados: Record<string, unknown>): PosicaoDoBloco | undefined => dados.posLatex as PosicaoDoBloco | undefined;

/** O id de uma peça aponta o bloco e a ordem dela nele. */
export const blocoDaPeca = (id: string): string => id.split('#', 1)[0];

/** As peças de um bloco compilado. Linha sozinha (título, célula) é uma peça só, com o id do bloco. */
export function pecasDoBloco({ id, tipo, dados }: BlocoEstado): PecaImpressa[] {
  const pos = posicao(dados);
  if (!pos || tipo !== 'paragrafo') return [];
  const texto = String(dados.texto ?? '');
  if (!pos.pecas) return [{ id, texto, pos: { ...pos, original: pos.original ?? texto, de: 0, ate: texto.length } }];
  return pos.pecas.map((peca, i) => ({ id: `${id}#${i}`, texto: texto.slice(peca.de, peca.ate), pos: peca }));
}

const editada = ({ texto, pos }: PecaImpressa): boolean => pos.original !== texto;
const fim = ({ pos }: PecaImpressa): number => pos.x + pos.width;

/** As linhas impressas, de cima para baixo, cada uma com as suas peças da esquerda para a direita. */
function filasDe(pecas: readonly PecaImpressa[]): Array<{ partes: PecaImpressa[]; y: number; size: number; caixa: Posicao['caixa'] }> {
  return [...Map.groupBy(pecas, ({ pos }) => pos.fila ?? 0)].sort((a, b) => a[0] - b[0]).map(([, partes]) => {
    const maior = partes.reduce((a, b) => (b.pos.size > a.pos.size ? b : a));
    return { partes: partes.sort((a, b) => a.pos.x - b.pos.x || a.pos.y - b.pos.y), y: maior.pos.y, size: maior.pos.size, caixa: maior.pos.caixa };
  });
}

/** Junta num bloco só as linhas de cada parágrafo. Devolve a própria lista quando não há o que juntar. */
export function reunirParagrafos<B extends BlocoEstado>(blocos: B[]): B[] {
  const linhas = new Set(blocos.filter(({ tipo, dados }) => tipo === 'paragrafo' && posicao(dados)?.par && !posicao(dados)!.pecas));
  const grupos = Map.groupBy(linhas, ({ dados }) => posicao(dados)!.par!);
  if (grupos.size === linhas.size) return blocos;
  return blocos.flatMap((bloco) => {
    const grupo = linhas.has(bloco) ? grupos.get(posicao(bloco.dados)!.par!)! : [bloco];
    if (grupo.length === 1) return [bloco];
    if (grupo[0] !== bloco) return [];
    let texto = '';
    const pecas: Peca[] = [];
    let anterior: PecaImpressa | undefined;
    for (const { partes, size } of filasDe(grupo.flatMap(pecasDoBloco))) {
      for (const [i, peca] of partes.entries()) {
        // Entre linhas há espaço, salvo palavra partida; na mesma linha, quem diz é o vão impresso.
        if (anterior && (i ? peca.pos.x - fim(anterior) > size * 0.15 : !anterior.pos.hifen && !/-\s*$/u.test(anterior.pos.original))) texto += ' ';
        pecas.push({ ...peca.pos, de: texto.length, ate: texto.length + peca.texto.length });
        texto += peca.texto;
        anterior = peca;
      }
    }
    const { pagina, x, y, width, size, par } = pecas[0];
    return [{ ...bloco, dados: { ...bloco.dados, texto, posLatex: { pagina, x, y, width, size, par, pecas } } }];
  });
}

/** O texto do bloco mudou: cada peça continua dona do seu pedaço, e o que é novo fica com a que estava ali. */
export function acompanharTexto(pos: PosicaoDoBloco, antes: string, depois: string): PosicaoDoBloco {
  if (!pos.pecas) return { original: antes, ...pos };
  const max = Math.min(antes.length, depois.length);
  let de = 0;
  while (de < max && antes[de] === depois[de]) de += 1;
  let sobra = 0;
  while (sobra < max - de && antes[antes.length - 1 - sobra] === depois[depois.length - 1 - sobra]) sobra += 1;
  const ateAntes = antes.length - sobra;
  const ateDepois = depois.length - sobra;
  let cursor = 0;
  return { ...pos, pecas: pos.pecas.map((peca) => {
    const inicio = Math.max(cursor, peca.de < ateAntes || peca.de === de ? Math.min(peca.de, de) : peca.de + ateDepois - ateAntes);
    // Quem contém o começo da mudança fica com ela; as seguintes recomeçam depois.
    const final = Math.max(inicio, peca.ate < de ? peca.ate : peca.ate < ateAntes ? ateDepois : peca.ate + ateDepois - ateAntes);
    cursor = final;
    return { ...peca, de: inicio, ate: final };
  }) };
}

/** Troca o texto de algumas peças de um bloco e devolve os dados dele. */
export function trocarPecas(bloco: BlocoEstado, novos: ReadonlyMap<string, string>): { texto: string; posLatex: PosicaoDoBloco } {
  const antes = String(bloco.dados.texto ?? '');
  const pos = posicao(bloco.dados)!;
  if (!pos.pecas) {
    const texto = novos.get(bloco.id) ?? antes;
    return { texto, posLatex: texto === antes ? pos : { original: antes, ...pos } };
  }
  let texto = '';
  let cursor = 0;
  const pecas = pecasDoBloco(bloco).map(({ id, texto: atual, pos: peca }) => {
    texto += antes.slice(cursor, peca.de);
    cursor = peca.ate;
    const de = texto.length;
    texto += novos.get(id) ?? atual;
    return { ...peca, de, ate: texto.length };
  });
  return { texto: texto + antes.slice(cursor), posLatex: { ...pos, pecas } };
}

/** Junta num texto só várias peças que são uma coisa só (os pedaços de uma fórmula): a `dona` fica com ele. */
export function trocarTrecho(bloco: BlocoEstado, pecas: ReadonlySet<number>, dona: number, novo: string): { texto: string; posLatex: PosicaoDoBloco } {
  const antes = String(bloco.dados.texto ?? '');
  const pos = posicao(bloco.dados)!;
  if (!pos.pecas) return { texto: dona < 0 ? '' : novo, posLatex: { original: antes, ...pos } };
  let texto = '';
  let cursor = 0;
  const novas = pos.pecas.map((peca, i) => {
    // O espaço entre dois pedaços da fórmula sai junto com eles.
    if (!(pecas.has(i) && pecas.has(i - 1))) texto += antes.slice(cursor, peca.de);
    cursor = peca.ate;
    const de = texto.length;
    texto += i === dona ? novo : pecas.has(i) ? '' : antes.slice(peca.de, peca.ate);
    return { ...peca, de, ate: texto.length };
  });
  return { texto: texto + antes.slice(cursor), posLatex: { ...pos, pecas: novas } };
}

export interface PedacoImpresso {
  pagina: number;
  partes: Array<PecaImpressa & { antes: string; depois: string; sobe: number }>;
  /** O que separa este pedaço do anterior no texto do bloco; ausente no primeiro. */
  continua?: string;
  /** Foi editado: corre na coluna em vez de ficar nas posições do PDF. */
  corre: boolean;
  /** A peça que dá a fonte e o corpo. */
  base: Peca;
  x: number; y: number; largura: number; recuo: number; entrelinha: number; linhas: number; fim: number;
  alinhamento: 'left' | 'justify' | 'center' | 'right';
}

const ALINHAMENTO = { l: 'left', c: 'center', r: 'right', j: 'justify' } as const;
const maisComum = (valores: readonly number[]): number | undefined => {
  const vezes = new Map<number, number>();
  for (const v of valores) vezes.set(v, (vezes.get(v) ?? 0) + 1);
  return [...vezes].sort((a, b) => b[1] - a[1])[0]?.[0];
};

/** Os pedaços de um parágrafo na folha: um só, ou um por página e coluna que ele atravessa. */
export function pedacosDoBloco(bloco: BlocoEstado): PedacoImpresso[] {
  const texto = String(bloco.dados.texto ?? '');
  const pecas = pecasDoBloco(bloco).filter(({ pos }) => [pos.pagina, pos.x, pos.y, pos.size].every(Number.isFinite));
  const grupos: Array<ReturnType<typeof filasDe>> = [];
  for (const fila of filasDe(pecas)) {
    const ultima = grupos.at(-1)?.at(-1);
    if (ultima && fila.partes[0].pos.pagina === ultima.partes[0].pos.pagina && fila.y > ultima.y) grupos.at(-1)!.push(fila);
    else grupos.push([fila]);
  }
  let cursor = 0;
  return grupos.map((filas, g): PedacoImpresso => {
    const primeiras = filas[0].partes;
    const base = primeiras.reduce((a, b) => (b.pos.size > a.pos.size || (b.pos.size === a.pos.size && b.pos.width > a.pos.width) ? b : a)).pos;
    const continua = g ? texto.slice(cursor, primeiras[0].pos.de) : undefined;
    if (g) cursor = primeiras[0].pos.de;
    const partes = filas.flatMap((fila) => fila.partes.map((peca) => {
      const antes = texto.slice(cursor, peca.pos.de);
      cursor = peca.pos.ate;
      return { ...peca, antes, depois: '', sobe: Math.abs(fila.y - peca.pos.y) > 1 ? fila.y - peca.pos.y : 0 };
    }));
    if (g === grupos.length - 1) partes.at(-1)!.depois = texto.slice(cursor);
    // Texto numa caixa que não quebra (\hbox, célula simples): no LaTeX ele também só cresce para a direita.
    const [x, direita, alinha, entrelinha] = (filas[1] ?? filas[0]).caixa ?? [primeiras[0].pos.x, Infinity, 'l', base.size * 1.2];
    const passos = filas.slice(1).map((fila, i) => Math.round((fila.y - filas[i].y) * 100) / 100);
    return {
      pagina: base.pagina, partes, continua, base, corre: partes.some(editada), x, y: filas[0].y,
      largura: Math.min(direita - x, 4000), recuo: alinha === 'l' || alinha === 'j' ? primeiras[0].pos.x - x : 0,
      entrelinha: maisComum(passos) ?? Math.max(entrelinha, base.size), linhas: filas.length, fim: filas.at(-1)!.y,
      alinhamento: ALINHAMENTO[alinha as keyof typeof ALINHAMENTO] ?? 'left',
    };
  });
}
