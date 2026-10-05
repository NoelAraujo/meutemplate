// Funções puras de pré-processamento do código TikZ (sem DOM).

const ACCENTS = { '\u0301': "'", '\u0300': '`', '\u0302': '^', '\u0303': '~', '\u0308': '"' };

/** O jsTeX do TikZJax não aceita UTF-8: converte letras acentuadas em comandos TeX. */
export function texAscii(text) {
  return text
    .replace(/ç/g, '\\c{c}').replace(/Ç/g, '\\c{C}')
    .normalize('NFD')
    .replace(/([A-Za-z])([\u0300-\u0308])/g, (m, c, a) =>
      ACCENTS[a] ? `\\${ACCENTS[a]}{${c === 'i' ? '\\i' : c}}` : c)
    .normalize('NFC');
}

const hex = (color) => color.replace('#', '').toUpperCase();

/**
 * Define as cores ctraco/ctexto/cpreench e aplica traço e texto como padrão da figura,
 * logo após \begin{tikzpicture}. Cores explícitas no código continuam valendo.
 * @param {string} code
 * @param {{stroke?: string, text?: string, fill?: string}} colors  hex "#rrggbb"
 */
export function applyColors(code, { stroke = '#000000', text = '#000000', fill = '#bfdbfe' } = {}) {
  const preamble =
    `\\definecolor{ctraco}{HTML}{${hex(stroke)}}\n` +
    `\\definecolor{ctexto}{HTML}{${hex(text)}}\n` +
    `\\definecolor{cpreench}{HTML}{${hex(fill)}}\n` +
    `\\tikzset{every path/.append style={color=ctraco}, every node/.append style={text=ctexto}}\n`;
  return code.replace(
    /\\begin\{tikzpicture\}(\[(?:[^\[\]]|\[[^\]]*\])*\])?/,
    (m) => m + '\n' + preamble
  );
}

/** Pipeline completo: acentos + cores. */
export function prepareTikz(code, colors) {
  return applyColors(texAscii(code.trim()), colors);
}
