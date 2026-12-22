// Utilitários puros compartilhados pelas análises (sem DOM).
export interface BlocoAnalise { id?: string; tipo: string; dados?: Record<string, unknown> }

/** Texto de leitura: remove a marcação inline (mesmas regras de ui/inspetor-stats). */
export function textoPlano(valor: unknown): string {
  return String(valor ?? '')
    .replace(/\\(?:citeonline|cite|eqref|ref)\{[^}]*\}/g, ' ')
    .replace(/\$\$[^$]*?\$\$/g, ' ')
    .replace(/\$[^$\n]*?\$/g, ' ')
    .replace(/\*\*(.*?)\*\*/gs, '$1').replace(/==(.+?)==/gs, '$1')
    .replace(/__(.*?)__/gs, '$1').replace(/~~(.*?)~~/gs, '$1')
    .replace(/`(.*?)`/gs, '$1').replace(/\*(.*?)\*/gs, '$1').replace(/~(.*?)~/gs, '$1')
    .trim();
}

export function contarPalavras(valor: unknown): number {
  return [...textoPlano(valor).matchAll(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)].length;
}
