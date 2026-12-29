import { catalogoPadrao } from './perfis/documento.mts';

/** Fontes locais do texto livre. IDs persistidos na marcação, nunca CSS arbitrário. */
export const FONTES_INLINE = [
  { id: 'padrao', nome: 'Fonte do modelo', familia: '', arquivo: '', bold: '', italic: '', boldItalic: '' },
  { id: 'heros', nome: 'TeX Gyre Heros', familia: 'TeX Gyre Heros', arquivo: 'texgyreheros-regular.otf', bold: 'texgyreheros-bold.otf', italic: 'texgyreheros-italic.otf', boldItalic: 'texgyreheros-bolditalic.otf' },
  { id: 'roman', nome: 'Latin Modern Roman', familia: 'MT Roman', arquivo: 'lmroman12-regular.otf', bold: 'lmroman12-bold.otf', italic: 'lmroman12-italic.otf', boldItalic: 'lmroman10-bolditalic.otf' },
  { id: 'sans', nome: 'Latin Modern Sans', familia: 'MT Sans', arquivo: 'lmsans10-regular.otf', bold: 'lmsans10-bold.otf', italic: 'lmsans10-regular.otf', boldItalic: 'lmsans10-bold.otf' },
] as const;
export type FonteInlineId = typeof FONTES_INLINE[number]['id'];
export function fonteInline(id: unknown) { return FONTES_INLINE.find(f => f.id === id); }
/** Tipografia normativa dos demais modelos é preservada. */
export function permiteFonteInline(perfil: unknown): boolean {
  return catalogoPadrao.find(p => p.id === perfil)?.fontesLivres === true;
}
/** O comando LaTeX que passa a usar a fonte, em qualquer motor. */
export function selecaoDeFonteTeX(id: FonteInlineId): string {
  const fonte = fonteInline(id);
  if (!fonte?.arquivo) return '';
  // O ramo pdfLaTeX usa as famílias equivalentes distribuídas com o TeX Live.
  const familia = id === 'heros' ? 'qhv' : id === 'roman' ? 'lmr' : 'lmss';
  const opcoes = `BoldFont=${fonte.bold},ItalicFont=${fonte.italic},BoldItalicFont=${fonte.boldItalic}`;
  // Nem todo pacote leva a pasta `fonts/`; sem ela, valem as mesmas do TeX Live.
  const otf = `\\IfFileExists{fonts/${fonte.arquivo}}{\\fontspec[Path=fonts/,${opcoes}]{${fonte.arquivo}}}{\\fontspec[${opcoes}]{${fonte.arquivo}}}`;
  return `\\ifdefined\\fontspec${otf}\\else\\fontfamily{${familia}}\\selectfont\\fi`;
}
export function fonteInlineParaTeX(id: FonteInlineId, texto: string): string {
  const selecao = selecaoDeFonteTeX(id);
  if (!selecao) return texto;
  // A exportação acadêmica não define o sinalizador: a seleção volta à fonte normativa.
  return `{\\ifdefined\\meutemplateFontesLivres${selecao}\\fi ${texto}}`;
}
