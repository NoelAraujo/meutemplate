/** Acentos e símbolos escritos como comando (`\'a`, `\c{c}`, `\ldots`) → caracteres. */

const DIACRITICOS: Record<string, string> = {
  "'": '́', '`': '̀', '^': '̂', '"': '̈', '~': '̃', '=': '̄', '.': '̇',
  c: '̧', v: '̌', u: '̆', H: '̋', k: '̨', r: '̊',
};

const ACENTO = /\\(?:(['`^"~=.])|([cvuHkr])(?![A-Za-z]))\s*(?:\{\s*(\\[ij]|[A-Za-z])?\s*\}|(\\[ij](?![A-Za-z])|[A-Za-z]))/uy;

const SIMBOLOS: Record<string, string> = {
  ldots: '…', dots: '…', textellipsis: '…', textbackslash: '\\', textasciitilde: '~', textasciicircum: '^',
  textunderscore: '_', textbar: '|', textless: '<', textgreater: '>', textasteriskcentered: '*', textdollar: '$',
  S: '§', P: '¶', copyright: '©', textcopyright: '©', textregistered: '®', texttrademark: '™',
  textdegree: '°', degree: '°', textordfeminine: 'ª', textordmasculine: 'º', textbullet: '•', textperiodcentered: '·',
  textendash: '–', textemdash: '—', textquotedblleft: '“', textquotedblright: '”', textquoteleft: '‘',
  textquoteright: '’', guillemotleft: '«', guillemotright: '»', euro: '€', texteuro: '€', pounds: '£',
  ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ',
  LaTeX: 'LaTeX', LaTeXe: 'LaTeX2e', TeX: 'TeX', BibTeX: 'BibTeX', XeLaTeX: 'XeLaTeX', slash: '/',
  '%': '%', '&': '&', _: '_', '#': '#', $: '$', '{': '{', '}': '}',
  ' ': ' ', '\n': ' ', ',': ' ', ';': ' ', ':': ' ', '\\': ' ', quad: ' ', qquad: ' ', enspace: ' ', space: ' ',
  thinspace: ' ', newline: ' ', linebreak: ' ', par: ' ', tabularnewline: ' ',
  '!': '', '/': '', '-': '', '@': '', xspace: '', protect: '',
};

export interface SimboloLido { texto: string; fim: number }

/** Caractere escrito como comando em `inicio`; `null` quando o comando não é um símbolo. */
export function lerSimbolo(texto: string, inicio: number): SimboloLido | null {
  // \symbol{'134}, \symbol{"5C} e \symbol{92} em macros de documentação.
  const simbolo = /\\symbol\s*\{\s*('[0-7]+|"[0-9a-fA-F]+|\d+)\s*\}/uy;
  simbolo.lastIndex = inicio;
  const numero = simbolo.exec(texto)?.[1];
  if (numero) {
    const base = numero.startsWith("'") ? 8 : numero.startsWith('"') ? 16 : 10;
    const codigo = Number.parseInt(base === 10 ? numero : numero.slice(1), base);
    if (codigo >= 32 && codigo <= 126) return { texto: String.fromCharCode(codigo), fim: simbolo.lastIndex };
  }
  ACENTO.lastIndex = inicio;
  const acento = ACENTO.exec(texto);
  if (acento) {
    const marca = acento[1] ?? acento[2];
    const base = (acento[3] ?? acento[4] ?? '').replace('\\', '');
    return { texto: base ? (base + DIACRITICOS[marca]).normalize('NFC') : marca, fim: ACENTO.lastIndex };
  }
  const nome = /\\([A-Za-z]+|[\s\S])/uy;
  nome.lastIndex = inicio;
  const achado = nome.exec(texto);
  if (!achado || !Object.hasOwn(SIMBOLOS, achado[1])) return null;
  // `\ldots{}`: o grupo vazio só separa o comando do texto seguinte.
  const fim = texto.startsWith('{}', nome.lastIndex) ? nome.lastIndex + 2 : nome.lastIndex;
  return { texto: SIMBOLOS[achado[1]], fim };
}
