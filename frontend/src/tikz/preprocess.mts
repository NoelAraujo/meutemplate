// Funções puras de pré-processamento do código TikZ (sem DOM).
//
// Por que não usar os macros de acento do LaTeX (\'{a}, \c{c}, \~{a}):
// o jsTeX do TikZJax compila com a codificação OT1 do cmr10, que NÃO tem
// glifos compostos para as vogais acentuadas minúsculas. O motor até aceita
// \'{a}, mas o dvi2html desenha o acento como um <text> separado, na mesma
// linha de base — o resultado é "C´ırculo" (acento solto depois da letra).
// A composição manual abaixo usa \raise (e \lower, para a cedilha) mais um
// \rlap, que o dvi2html respeita, e devolve o acento em cima da letra.

// O cmr10 só tem esses quatro acentos utilizáveis; o trema (¨) existe na
// tabela do motor mas o TFM não tem métrica para a posição, e a compilação
// inteira falha. Por isso "ë"/"ï" não entram aqui — melhor um erro visível
// do que uma figura errada.
const ACCENTS: Record<string, string> = {
  '\u0301': 'aA', // agudo
  '\u0300': 'aG', // grave
  '\u0302': 'aX', // circunflexo
  '\u0303': 'aT'  // tilde
};

/**
 * Caracteres que o jsTeX não aceita em UTF-8 (a fonte de entrada é gravada com
 * btoa, que só cobre Latin-1) ou que o cmr10 não tem. Trocados pelo equivalente
 * em ASCII/TeX — assim nenhum byte fora de Latin-1 chega ao motor.
 */
const SUBSTITUICOES: Array<[RegExp, string]> = [
  [/\u00aa/g, 'a.'],            // ª
  [/\u00ba/g, 'o.'],            // º
  [/[\u2018\u2019]/g, "'"],     // aspas simples curvas
  [/[\u201c\u201d]/g, '"'],     // aspas duplas curvas
  [/[\u2013\u2014]/g, '---'],   // travessão
  [/\u2026/g, '...'],           // reticências
  [/\u00a0/g, ' '],             // espaço inquebrável
];

/** Traço, texto e preenchimento padrão da figura; `fill` é o amarelo do tema. */
export interface TikzColors {
  stroke?: string;
  text?: string;
  fill?: string;
}

/** Amarelo claro derivado do `--mustard` (#C68A1E) do tema do site. */
export const AMARELO_TEMA = '#F8EBCF';

function hex(color: string): string {
  return color.replace('#', '').toUpperCase();
}

/**
 * Converte acentos e demais caracteres fora do Latin-1 para ASCII/TeX.
 *
 * As vogais acentuadas viram `\aA{a}`, `\aT{a}`, ... — macros definidas por
 * `macrosDeAcento()`, porque o motor do TikZJax não compõe acentos sozinho.
 */
export function texAscii(text: string): string {
  let saida = text;
  for (const [padrao, troca] of SUBSTITUICOES) saida = saida.replace(padrao, troca);
  return saida
    .replace(/ç/g, '\\cC{c}').replace(/Ç/g, '\\cC{C}')
    .normalize('NFD')
    // O `\s*` engole o espaço que o usuário digitou entre o acento e a letra
    // (fonte decomposta) para não sobrar vão dentro do grupo.
    .replace(/([A-Za-z])([\u0300-\u0308])\s*/g, (_m, c: string, a: string) => {
      const macro = ACCENTS[a];
      if (!macro) return c;
      const base = c === 'i' ? '\\i ' : c === 'j' ? '\\j ' : c;
      return `\\${macro}{${base}}`;
    })
    .normalize('NFC');
}

/**
 * Definições dos acentos, inseridas uma única vez no início do documento.
 *
 * `\hbox to 0pt` tira a largura do acento do fluxo (não empurra a letra
 * seguinte) e o `\rlap` deixa o glifo com largura zero, para que o `\hss`
 * centralize a caixa exatamente na origem da letra seguinte; o `\raise` sobe o
 * acento até a altura (valores conferidos no SVG gerado pelo motor).
 */
export function macrosDeAcento(): string {
  const marcas: Array<[string, number, string]> = [
    ['aA', 19, '\\raise.72em'],  // agudo
    ['aG', 18, '\\raise.72em'],  // grave
    ['aX', 94, '\\raise.72em'],  // circunflexo
    ['aT', 126, '\\raise.72em'], // tilde
  ];
  const defs = marcas.map(([nome, codigo, posicao]) =>
    `\\def\\${nome}#1{\\hbox to 0pt{\\hss${posicao}\\rlap{\\char${codigo}}\\hss}#1}`
  );
  // A cedilha fica pendurada abaixo da linha de base.
  defs.push('\\def\\cC#1{\\hbox to 0pt{\\hss\\lower.09em\\rlap{\\char24}\\hss}#1}');
  return defs.join('\n') + '\n';
}

/**
 * Aplica o amarelo do tema como preenchimento padrão das regiões fechadas.
 *
 * Por que não usar `every path/.append style={fill=cpreench}`: com `fill` no
 * estilo, o PGF emite um grupo `<g fill="#000">` extra para os `\draw`, e a
 * curva/linha sai com um preenchimento preto por cima. Em vez disso, o
 * preenchimento é injetado comando a comando, e só quando o caminho desenha
 * uma região fechada (`circle`, `ellipse`, `rectangle`, `-- cycle`) — um eixo,
 * uma grade ou uma curva continuam só traço, como se espera.
 *
 * Opções explícitas do usuário (`fill=...`, inclusive `fill=none`) sempre
 * vencem; a cor também pode ser trocada pelo parâmetro `fill` de applyColors.
 */
function separarOpcoes(codigo: string, fim: number): { opcoes: string; fim: number } {
  let i = fim;
  while (i < codigo.length && /\s/.test(codigo[i])) i++;
  if (codigo[i] !== '[') return { opcoes: '', fim: i };
  let nivel = 0;
  const inicio = i;
  for (; i < codigo.length; i++) {
    const c = codigo[i];
    if (c === '[') nivel++;
    else if (c === ']' && --nivel === 0) return { opcoes: codigo.slice(inicio + 1, i), fim: i + 1 };
  }
  return { opcoes: '', fim: inicio };
}

function fimDoComando(codigo: string, inicio: number): number {
  let nivel = 0;
  for (let i = inicio; i < codigo.length; i++) {
    const c = codigo[i];
    if (c === '\\') { i++; continue; }
    if (c === '{') nivel++;
    else if (c === '}') { if (nivel === 0) return i; nivel--; }
    else if (nivel === 0 && c === ';') return i + 1;
  }
  return codigo.length;
}

function ehRegiaoFechada(caminho: string): boolean {
  return /\b(circle|ellipse|rectangle)\b/.test(caminho) || /cycle\b/.test(caminho);
}

/**
 * Injeta `fill=cpreench` nas regiões fechadas sem `fill=` explícito.
 *
 * Quando `stroke` é informado, o mesmo comando recebe `draw=` na cor do tema —
 * traço e preenchimento da região saem juntos, e um `draw=` escrito pelo
 * usuário continua vencendo.
 */
export function preencherRegioes(codigo: string, stroke?: string): string {
  const cor = stroke ? `, draw=ctraco` : '';
  let saida = '';
  let i = 0;
  while (i < codigo.length) {
    const m = /^\\(draw|fill|filldraw|shade)\b/.exec(codigo.slice(i));
    if (!m) { saida += codigo[i++]; continue; }
    const nome = m[1];
    const comando = codigo.slice(i, i + m[0].length);
    const posOpcoes = i + m[0].length;
    const lido = separarOpcoes(codigo, posOpcoes);
    const fim = fimDoComando(codigo, lido.fim);
    const opcoes = lido.opcoes;
    const corpo = codigo.slice(lido.fim, fim);
    const temFill = /(^|,)\s*fill\s*=/.test(opcoes);
    const temDraw = /(^|,)\s*draw\s*=/.test(opcoes);
    const precisa = !temFill && (nome === 'fill' || nome === 'filldraw'
      || (nome === 'draw' && ehRegiaoFechada(corpo)));
    saida += comando;
    if (!precisa) saida += codigo.slice(posOpcoes, lido.fim);
    else {
      const extras = `${opcoes ? `${opcoes}, ` : ''}fill=cpreench${!temDraw ? cor : ''}`;
      saida += `[${extras}] `;
    }
    saida += corpo;
    i = fim;
  }
  return saida;
}

/**
 * Define ctraco/ctexto/cpreench e deixa o texto no tom do tema.
 *
 * O preenchimento entra por comando (ver preencherRegioes), e não pelo estilo
 * `every path`: além de o PGF criar um preenchimento preto extra sob os
 * `\draw`, um `fill`/`draw` no estilo atropelaria as cores que o usuário
 * escreveu na figura. Assim, `fill=` e `draw=` explícitos sempre vencem.
 */
export function applyColors(code: string, { stroke = '#000000', text = '#000000', fill = AMARELO_TEMA }: TikzColors = {}): string {
  const preamble =
    `\\definecolor{ctraco}{HTML}{${hex(stroke)}}\n` +
    `\\definecolor{ctexto}{HTML}{${hex(text)}}\n` +
    `\\definecolor{cpreench}{HTML}{${hex(fill)}}\n` +
    `\\tikzset{every node/.append style={text=ctexto}}\n`;
  return code.replace(
    /\\begin\{tikzpicture\}(\[(?:[^\[\]]|\[[^\]]*\])*\])?/,
    (m) => m + '\n' + preamble
  );
}

/** Pipeline completo: macros de acento + acentos/caracteres + cores. */
export function prepareTikz(code: string, colors?: TikzColors): string {
  // `stroke` só vira `draw=` quando o chamador escolhe uma cor de traço; sem
  // isso o padrão do TikZ (preto) segue valendo e o `\draw` fica intacto.
  const limpo = preencherRegioes(texAscii(code.trim()), colors?.stroke);
  return applyColors(macrosDeAcento() + limpo, colors);
}
