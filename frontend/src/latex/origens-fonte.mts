/**
 * Origens no fonte: acha cada comando LaTeX com seus argumentos e devolve o
 * intervalo semiaberto [de, ate) (unidades UTF-16, as do CodeMirror) do
 * conteúdo INTERNO de cada argumento, sem os delimitadores `{}`/`[]`.
 * Módulo puro. Não reaproveita leitura.mts: ele devolve substrings, sem posições.
 */

export interface ArgumentoFonte { indice: number; opcional: boolean; de: number; ate: number }
export interface OcorrenciaComando { comando: string; argumentos: ArgumentoFonte[]; de: number; ate: number }

const LITERAIS = new Set(['verbatim', 'verbatim*', 'lstlisting', 'minted', 'Verbatim', 'comment']);
const LETRA = /[A-Za-z@]/;

/** Pula espaços, quebras de linha e comentários; para em linha em branco (fim de parágrafo). */
function pularBrancos(t: string, i: number): number {
  let quebras = 0;
  while (i < t.length) {
    const c = t[i];
    if (c === '\n') { if (++quebras > 1) return i; i++; }
    else if (c === ' ' || c === '\t' || c === '\r') i++;
    else if (c === '%') { while (i < t.length && t[i] !== '\n') i++; }
    else break;
  }
  return i;
}

/** Fim (índice do fecho) do grupo que abre em `abre`, ou -1. Respeita `\x` e comentários. */
function fecharGrupo(t: string, abre: number, a: string, f: string): number {
  let prof = 0;
  for (let i = abre; i < t.length; i++) {
    const c = t[i];
    if (c === '\\') { i++; continue; }
    if (c === '%') { while (i < t.length && t[i] !== '\n') i++; continue; }
    if (i === abre) prof++;
    else if (c === '{' && a === '[') {
      const fim = fecharGrupo(t, i, '{', '}');
      if (fim < 0) return -1;
      i = fim;
    } else if (c === a && a === '{') prof++;
    else if (c === f && --prof === 0) return i;
  }
  return -1;
}

export function lerOrigensFonte(t: string): OcorrenciaComando[] {
  const saida: OcorrenciaComando[] = [];
  let i = 0;
  while (i < t.length) {
    const c = t[i];
    if (c === '%') { while (i < t.length && t[i] !== '\n') i++; continue; }
    if (c !== '\\') { i++; continue; }
    const ini = i;
    i++;
    if (i >= t.length) break;
    if (!LETRA.test(t[i])) {
      // símbolo de controle (\%, \{, \\ ...): sem argumentos; consome um code point.
      i += t.codePointAt(i)! > 0xffff ? 2 : 1;
      continue;
    }
    let j = i;
    while (j < t.length && LETRA.test(t[j])) j++;
    if (t[j] === '*') j++;
    const nome = t.slice(i, j);
    const nomeFim = j;
    // \verb|...|: o conteúdo é literal.
    if (nome === 'verb' || nome === 'verb*' || nome === 'lstinline') {
      const d = t[nomeFim];
      if (d && d !== '{' && d !== '\n') {
        const fim = t.indexOf(d, nomeFim + 1);
        i = fim < 0 ? t.length : fim + 1;
        continue;
      }
    }
    const argumentos: ArgumentoFonte[] = [];
    let p = nomeFim;
    for (;;) {
      p = pularBrancos(t, p);
      const ch = t[p];
      if (ch === '{' || ch === '[') {
        const fecha = fecharGrupo(t, p, ch, ch === '{' ? '}' : ']');
        if (fecha < 0) break;
        argumentos.push({ indice: argumentos.length, opcional: ch === '[', de: p + 1, ate: fecha });
        p = fecha + 1;
      } else break;
    }
    const fimCmd = argumentos.length ? argumentos[argumentos.length - 1].ate + 1 : nomeFim;
    saida.push({ comando: nome, argumentos, de: ini, ate: fimCmd });
    i = nomeFim; // continua dentro dos argumentos: comandos aninhados também são ocorrências
    if (nome === 'begin' && argumentos[0] && LITERAIS.has(t.slice(argumentos[0].de, argumentos[0].ate))) {
      const amb = t.slice(argumentos[0].de, argumentos[0].ate);
      const fim = t.indexOf(`\\end{${amb}}`, fimCmd);
      i = fim < 0 ? t.length : fim;
    }
  }
  return saida;
}
