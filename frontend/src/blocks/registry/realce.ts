// filepath: web/src/blocks/registry/realce.ts
import { LINGUAGEM } from '../../constants.ts';
import { esc } from './comum.ts';

// ---------------------------------------------------------------------------
// Realce de código (mesmo vocabulário de cores do listings: l.467-487)
// ---------------------------------------------------------------------------
const PALAVRAS: Record<string, string[]> = {
  [LINGUAGEM.JULIA]: ['function', 'end', 'for', 'in', 'if', 'else', 'elseif', 'return', 'while', 'using', 'import', 'begin', 'let', 'local', 'global', 'const', 'struct', 'mutable', 'do', 'break', 'continue', 'module', 'true', 'false', 'nothing', 'macro', 'quote', 'try', 'catch', 'finally', 'where', '@threads', '@spawn', '@time', '@elapsed', '@btime', '@benchmark', '@views', '@inbounds', '@simd', '@assert', '@sync'],
  [LINGUAGEM.PYTHON]: ['def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'import', 'from', 'as', 'with', 'try', 'except', 'finally', 'raise', 'pass', 'break', 'continue', 'lambda', 'yield', 'global', 'nonlocal', 'assert', 'del', 'None', 'True', 'False', 'async', 'await'],
  [LINGUAGEM.C]: ['int', 'float', 'double', 'char', 'void', 'long', 'short', 'unsigned', 'signed', 'const', 'static', 'struct', 'typedef', 'enum', 'union', 'if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue', 'switch', 'case', 'default', 'sizeof', 'include', 'define', 'pragma', 'NULL', 'true', 'false', 'extern', 'register', 'volatile', 'goto'],
  [LINGUAGEM.SH]: ['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'do', 'done', 'case', 'esac', 'function', 'return', 'echo', 'export', 'local', 'set', 'unset', 'cd', 'read'],
  [LINGUAGEM.R]: ['function', 'if', 'else', 'for', 'while', 'repeat', 'break', 'next', 'return', 'in', 'TRUE', 'FALSE', 'NULL', 'NA', 'Inf', 'library', 'require'],
  [LINGUAGEM.MATLAB]: ['function', 'end', 'if', 'else', 'elseif', 'for', 'while', 'switch', 'case', 'otherwise', 'break', 'continue', 'return', 'try', 'catch', 'global', 'persistent', 'clc', 'clear', 'disp', 'zeros', 'ones', 'size', 'length'],
};
const COMENTARIO: Record<string, string[]> = {
  [LINGUAGEM.JULIA]: ['#'], [LINGUAGEM.PYTHON]: ['#'], [LINGUAGEM.SH]: ['#'], [LINGUAGEM.R]: ['#'],
  [LINGUAGEM.C]: ['//', '/*'], [LINGUAGEM.MATLAB]: ['%'],
};

/** Realça UMA linha de código e devolve HTML escapado. */
export function realcar(linha: string, linguagem: string): string {
  const palavrasChave = new Set(PALAVRAS[linguagem] || []);
  const comentarios = COMENTARIO[linguagem] || ['#'];
  let saida = '';
  let i = 0;
  const resto = (): string => linha.slice(i);
  while (i < linha.length) {
    const c = linha[i];
    // comentário até o fim da linha
    const marca = comentarios.find((m) => linha.startsWith(m, i));
    if (marca) { saida += `<span class="cm">${esc(resto())}</span>`; break; }
    // string
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < linha.length) {
        if (linha[j] === '\\') { j += 2; continue; }
        if (linha[j] === c) { j += 1; break; }
        j += 1;
      }
      saida += `<span class="st">${esc(linha.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    // palavra (o @ faz parte do nome em Julia: @threads)
    if (/[A-Za-z_@]/.test(c)) {
      let j = i + 1;
      while (j < linha.length && /[A-Za-z0-9_!@]/.test(linha[j])) j += 1;
      const p = linha.slice(i, j);
      saida += palavrasChave.has(p) ? `<span class="kw">${esc(p)}</span>` : esc(p);
      i = j;
      continue;
    }
    saida += esc(c);
    i += 1;
  }
  return saida;
}

/**
 * Linha de legenda na convenção do .cls (l.368-378): rótulo + travessão +
 * crédito, e o texto embaixo.
 *
 * O crédito é TEXTO MARCADO: aceita `**negrito**` e, principalmente,
 * `\citeonline{chave}` — que é o que o próprio `.cls` documenta
 * ("Adaptado de \citeonline{chave}"). Vazio, o travessão some junto: quem não
 * tem crédito não fica com um " -- " órfão na legenda.
 *
 * `textoEditavel: false` é para a legenda cujo texto NÃO se escreve ali: a
 * figura da equação usa o próprio desenho da equação como legenda, e ele é
 * editado no painel do MathLive (clicando nele), não a golpes de teclado dentro
 * da legenda. O crédito continua editável na folha, como no bloco Figura.
 */
