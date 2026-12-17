/** Etiquetas (`\label`/`\ref`) aceitas pelo editor: nada que quebre o TeX gerado. */
const ROTULO_LATEX_SEGURO = /^[\p{L}\p{N}:._/-]+$/u;

export function rotuloLatexSeguro(valor: unknown): boolean {
  return typeof valor === 'string' && ROTULO_LATEX_SEGURO.test(valor);
}

/** Devolve a etiqueta já aparada, ou '' quando ela não é segura. */
export function normalizarRotuloLatex(valor: unknown): string {
  const rotulo = String(valor ?? '').trim();
  return rotuloLatexSeguro(rotulo) ? rotulo : '';
}

/**
 * Etiqueta importada com os caracteres não aceitos trocados por `-`. A mesma troca vale para
 * o `\label` e para o `\ref`, então "fig: uso da cpu" continua ligada ao seu alvo.
 */
export function adaptarRotuloLatex(valor: string): string {
  return valor.trim().replace(/[^\p{L}\p{N}:._/-]+/gu, '-');
}
