// Funções puras de pré-processamento do código TikZ (sem DOM).

const ACCENTS: Record<string, string> = {
  '\u0301': "'", '\u0300': '`', '\u0302': '^', '\u0303': '~', '\u0308': '"'
};

/** O jsTeX do TikZJax não aceita UTF-8: converte letras acentuadas em comandos TeX. */
export function texAscii(text: string): string {
  return text
    .replace(/ç/g, '\\c{c}').replace(/Ç/g, '\\c{C}')
    .normalize('NFD')
    .replace(/([A-Za-z])([\u0300-\u0308])/g, (_m, c: string, a: string) =>
      ACCENTS[a] ? `\\${ACCENTS[a]}{${c === 'i' ? '\\i' : c}}` : c)
    .normalize('NFC');
}

function hex(color: string): string {
  return color.replace('#', '').toUpperCase();
}

export interface TikzColors {
  stroke?: string;
  text?: string;
  fill?: string;
}

/**
 * Define as cores ctraco/ctexto/cpreench e aplica traço e texto como padrão da figura,
 * logo após \begin{tikzpicture}. Cores explícitas no código continuam valendo.
 */
export function applyColors(code: string, { stroke = '#000000', text = '#000000', fill = '#bfdbfe' }: TikzColors = {}): string {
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
export function prepareTikz(code: string, colors?: TikzColors): string {
  return applyColors(texAscii(code.trim()), colors);
}
