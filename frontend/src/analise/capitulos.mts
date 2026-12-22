// Palavras e páginas estimadas por capítulo, com percentual do total.
import { contarPalavras, type BlocoAnalise } from './comum.mts';

export interface OpcoesCapitulos {
  /** Palavras por página de texto corrido (padrão 350). */
  palavrasPorPagina?: number;
  /** Páginas somadas por objeto (figura, tabela, ...). */
  paginasPorObjeto?: Partial<Record<string, number>>;
}
export interface ResumoCapitulo {
  blocoId?: string; titulo: string; palavras: number; paginas: number;
  percentualPalavras: number; percentualPaginas: number;
}

const OBJETOS: Record<string, number> = { figura: 0.4, tabela: 0.3, equacao: 0.05, codigo: 0.3, prancha: 1 };
const CAMPOS_TEXTO = ['texto', 'legenda', 'titulo', 'descricao', 'itens', 'citacao'];

function palavrasDoBloco(b: BlocoAnalise): number {
  const d = b.dados ?? {};
  if (b.tipo === 'capitulo' || b.tipo === 'codigo' || b.tipo === 'equacao') return b.tipo === 'codigo' || b.tipo === 'equacao' ? 0 : contarPalavras(d.titulo);
  return CAMPOS_TEXTO.reduce((n, c) => n + (typeof d[c] === 'string' ? contarPalavras(d[c]) : Array.isArray(d[c]) ? contarPalavras((d[c] as unknown[]).join(' ')) : 0), 0);
}

/** Um capítulo vai do bloco `capitulo` até o próximo; pré/pós-textuais ficam de fora. Para na 1ª `referencia`. */
export function resumoPorCapitulo(blocos: readonly BlocoAnalise[], opcoes: OpcoesCapitulos = {}): ResumoCapitulo[] {
  const ppp = opcoes.palavrasPorPagina && opcoes.palavrasPorPagina > 0 ? opcoes.palavrasPorPagina : 350;
  const pesos = { ...OBJETOS, ...opcoes.paginasPorObjeto };
  const caps: ResumoCapitulo[] = [];
  let atual: ResumoCapitulo | null = null;
  for (const b of blocos) {
    if (b.tipo === 'capitulo') {
      atual = { blocoId: b.id, titulo: String(b.dados?.titulo ?? ''), palavras: 0, paginas: 0, percentualPalavras: 0, percentualPaginas: 0 };
      caps.push(atual);
      continue;
    }
    if (b.tipo === 'referencia') { atual = null; continue; }
    if (!atual) continue;
    atual.palavras += palavrasDoBloco(b);
    atual.paginas += pesos[b.tipo] ?? 0;
  }
  for (const c of caps) c.paginas = Math.round((c.palavras / ppp + c.paginas) * 10) / 10;
  const tp = caps.reduce((n, c) => n + c.palavras, 0);
  const tg = caps.reduce((n, c) => n + c.paginas, 0);
  for (const c of caps) {
    c.percentualPalavras = tp ? Math.round((c.palavras / tp) * 1000) / 10 : 0;
    c.percentualPaginas = tg ? Math.round((c.paginas / tg) * 1000) / 10 : 0;
  }
  return caps;
}
