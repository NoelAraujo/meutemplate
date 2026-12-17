/** Caminhos POSIX dentro do ZIP e leitura de texto das entradas. */

export const diretorioDe = (caminho: string): string => caminho.split('/').slice(0, -1).join('/');

export const extensaoDe = (caminho: string): string => /\.[^./]+$/u.exec(caminho)?.[0].toLowerCase() ?? '';

/** Junta e normaliza caminhos POSIX; `null` quando o resultado sai da raiz do ZIP. */
export function juntarCaminho(...partes: string[]): string | null {
  const pilha: string[] = [];
  for (const segmento of partes.join('/').split('/')) {
    if (!segmento || segmento === '.') continue;
    if (segmento === '..') { if (pilha.pop() === undefined) return null; continue; }
    pilha.push(segmento);
  }
  return pilha.join('/');
}

export function decodificarTexto(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try { return new TextDecoder('windows-1252', { fatal: true }).decode(bytes); }
    catch { return new TextDecoder('iso-8859-1').decode(bytes); }
  }
}
