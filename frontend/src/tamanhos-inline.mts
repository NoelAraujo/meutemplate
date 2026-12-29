import { catalogoPadrao } from './perfis/documento.mts';

/** Tamanhos oferecidos no menu, em pt. */
export const TAMANHOS_INLINE = [7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 60, 72] as const;
/** A entrelinha acompanha o corpo do trecho; é a proporção do Livro Editorial. */
const ENTRELINHA = 1.27;

/** Lê o tamanho persistido em `\\tamanho{14}{…}`: só número, de 5 a 96 pt. */
export function tamanhoInline(valor: unknown): number | undefined {
  if (!/^\d{1,2}(?:\.\d{1,2})?$/u.test(String(valor ?? ''))) return undefined;
  const pt = Number(valor);
  return pt >= 5 && pt <= 96 ? pt : undefined;
}

/** Modelos autorais. Nos normativos o tamanho é o da norma, e a marca não tem efeito. */
export function permiteTamanhoInline(perfil: unknown): boolean {
  return catalogoPadrao.some((p) => p.id === perfil && (p.fontesLivres === true || p.id.startsWith('rose-editorial-')));
}

const abertura = (pt: number): string => `\\fontsize{${pt}}{${Number((pt * ENTRELINHA).toFixed(2))}}\\selectfont `;

export function tamanhoInlineParaTeX(pt: number, texto: string): string {
  return `{${abertura(pt)}${texto}}`;
}

/** O conteúdo de um grupo escrito por `tamanhoInlineParaTeX`; null para qualquer outro. */
export function lerTamanhoInlineTeX(grupo: string): { pt: number; texto: string } | null {
  const pt = tamanhoInline(/^\\fontsize\{([\d.]+)\}/u.exec(grupo)?.[1]);
  if (!pt || !grupo.startsWith(abertura(pt))) return null;
  return { pt, texto: grupo.slice(abertura(pt).length).replace(/\\par\s*$/u, '') };
}
