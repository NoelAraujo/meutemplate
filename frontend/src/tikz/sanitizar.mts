/**
 * Sanitização pura (sem DOM) de trechos TikZ importados de projetos LaTeX,
 * antes da compilação local em WebAssembly no navegador.
 */

const MAX_FONTE_TIKZ = 50_000;

const ACENTOS_TEX: Record<string, string> = {
  '\u0301': "'",  // agudo
  '\u0300': '`',  // grave
  '\u0302': '^',  // circunflexo
  '\u0303': '~',  // til
  '\u0308': '"',  // trema
};

const SIMBOLOS_TEX: Array<[RegExp, string]> = [
  [/\u2022/gu, '$\\bullet$'],
  [/\u00b7/gu, '$\\cdot$'],
  [/\u00d7/gu, '$\\times$'],
  [/\u00f7/gu, '$\\div$'],
  [/\u00b1/gu, '$\\pm$'],
  [/\u2264/gu, '$\\le$'],
  [/\u2265/gu, '$\\ge$'],
  [/\u2260/gu, '$\\neq$'],
  [/\u2248/gu, '$\\approx$'],
  [/\u2192/gu, '$\\to$'],
  [/\u2190/gu, '$\\leftarrow$'],
  [/\u2194/gu, '$\\leftrightarrow$'],
  [/\u00b0/gu, '$^\\circ$'],
  [/\u00aa/gu, '$^{\\mathrm{a}}$'],
  [/\u00ba/gu, '$^{\\mathrm{o}}$'],
  [/\u2013/gu, '--'],
  [/\u2014/gu, '---'],
  [/\u2018/gu, '`'],
  [/\u2019/gu, "'"],
  [/\u201c/gu, '``'],
  [/\u201d/gu, "''"],
  [/\u2026/gu, '\\ldots{}'],
  [/\u00a0/gu, '~'],
];

/**
 * Converte acentos e símbolos Unicode para comandos padrão do TeX (`\'{E}`, `\~{a}`, `\c{c}`, `$\bullet$`),
 * que o motor `@rod2ik/tikzjax` posiciona usando as métricas nativas da fonte ativa.
 */
export function textoUnicodeParaTex(texto: string): string {
  let saida = texto;
  for (const [padrao, troca] of SIMBOLOS_TEX) saida = saida.replace(padrao, troca);
  return saida
    .replace(/ç/gu, '{\\c{c}}')
    .replace(/Ç/gu, '{\\c{C}}')
    .normalize('NFD')
    .replace(/([A-Za-z])([\u0300-\u0308])/gu, (_m, letra: string, marca: string) => {
      const cmd = ACENTOS_TEX[marca];
      if (!cmd) return letra;
      const base = letra === 'i' ? '\\i' : letra === 'j' ? '\\j' : letra;
      return `{\\${cmd}{${base}}}`;
    })
    .normalize('NFC');
}

/** Primitivas TeX capazes de ler/escrever arquivos, executar comandos ou alterar parsing. */
const COMANDOS_PROIBIDOS = /\\(?:write18|write|immediate|openin|openout|closein|closeout|read|newwrite|newread|input|include|import|subimport|verbatiminput|lstinputlisting|catcode|special|pdfobj|directlua|ShellEscape|csname|endcsname|expandafter)(?![A-Za-z])/u;

const DEFINICAO_COR = /\\definecolor\s*\{\s*([A-Za-z0-9_-]+)\s*\}\s*\{\s*(HTML|RGB|rgb|gray|cmyk)\s*\}\s*\{\s*([0-9A-Fa-f.,\s]+)\s*\}/gu;

const BIBLIOTECAS_PERMITIDAS = new Set([
  'angles', 'arrows', 'arrows.meta', 'automata', 'backgrounds', 'bending', 'calc',
  'calendar', 'chains', 'circuits', 'circuits.ee', 'circuits.ee.IEC', 'circuits.logic',
  'circuits.logic.US', 'circuits.logic.IEC', 'datavisualization', 'decorations',
  'decorations.fractals', 'decorations.markings', 'decorations.pathmorphing',
  'decorations.pathreplacing', 'decorations.shapes', 'decorations.text', 'er',
  'fadings', 'fit', 'fixedpointarithmetic', 'fpu', 'graphs', 'intersections',
  'lindenmayersystems', 'math', 'matrix', 'mindmap', 'patterns', 'patterns.meta',
  'perspective', 'petri', 'plotmarks', 'positioning', 'quotes', 'scopes', 'shadings',
  'shadows', 'shadows.blur', 'shapes', 'shapes.arrows', 'shapes.callouts',
  'shapes.gates.logic.IEC', 'shapes.gates.logic.US', 'shapes.geometric', 'shapes.misc',
  'shapes.multipart', 'shapes.symbols', 'spy', 'svg.path', 'through', 'topaths',
  'trees', 'turtle', '3d',
]);

const PACOTES_PERMITIDOS = new Set([
  'amsmath', 'amssymb', 'circuitikz', 'pgfplots', 'tikz-cd', 'xcolor',
]);

export interface FonteTikzSanitizada {
  fonte: string;
  bibliotecas: string[];
  pacotes: string[];
}

export type ResultadoSanitizacaoTikz =
  | { ok: true; dados: FonteTikzSanitizada }
  | { ok: false; motivo: string };

/** Extrai declarações `\definecolor` seguras de um preâmbulo ou arquivo `.sty`/`.tex`. */
export function extrairDefinicoesCores(texto: string): Map<string, string> {
  const cores = new Map<string, string>();
  for (const m of texto.matchAll(DEFINICAO_COR)) {
    const [, nome, modelo, valor] = m;
    const limpo = valor.trim();
    if (modelo === 'HTML' && /^[0-9A-Fa-f]{6}$/u.test(limpo)) {
      const r = parseInt(limpo.slice(0, 2), 16);
      const g = parseInt(limpo.slice(2, 4), 16);
      const b = parseInt(limpo.slice(4, 6), 16);
      cores.set(nome, `\\definecolor{${nome}}{RGB}{${r},${g},${b}}`);
    } else {
      cores.set(nome, `\\definecolor{${nome}}{${modelo}}{${limpo}}`);
    }
  }
  return cores;
}

/** Extrai bibliotecas `\usetikzlibrary{...}` permitidas do preâmbulo/estilos. */
export function extrairBibliotecasTikz(texto: string): string[] {
  const encontradas = new Set<string>();
  for (const m of texto.matchAll(/\\usetikzlibrary\s*\{([^}]*)\}/gu)) {
    for (const nome of m[1].split(',').map((s) => s.trim()).filter(Boolean)) {
      if (BIBLIOTECAS_PERMITIDAS.has(nome)) encontradas.add(nome);
    }
  }
  return [...encontradas];
}

/** Sanitiza e normaliza um trecho TikZ para compilação segura no navegador. */
export function sanitizarFonteTikz(
  entrada: string,
  opcoes: { cores?: ReadonlyMap<string, string>; bibliotecas?: readonly string[] } = {},
): ResultadoSanitizacaoTikz {
  const original = entrada.trim();
  if (!original) return { ok: false, motivo: 'Trecho TikZ vazio.' };
  if (original.length > MAX_FONTE_TIKZ) {
    return { ok: false, motivo: 'O código TikZ excede o limite de 50 mil caracteres.' };
  }

  // Remove comentários TeX (`%` não escapado).
  let fonte = original.replace(/((?:^|[^\\])(?:\\\\)*)%[^\n]*/gu, '$1');

  const proibido = COMANDOS_PROIBIDOS.exec(fonte);
  if (proibido) {
    return { ok: false, motivo: `Comando TeX não permitido na compilação segura: ${proibido[0]}` };
  }

  const bibliotecas = new Set<string>();
  const pacotes = new Set<string>();
  for (const lib of opcoes.bibliotecas ?? []) {
    if (BIBLIOTECAS_PERMITIDAS.has(lib)) bibliotecas.add(lib);
  }

  fonte = fonte.replace(/\\usetikzlibrary\s*\{([^}]*)\}/gu, (_m, nomes: string) => {
    for (const nome of nomes.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (BIBLIOTECAS_PERMITIDAS.has(nome)) bibliotecas.add(nome);
    }
    return '';
  });
  fonte = fonte.replace(/\\usepackage(?:\[[^\]]*\])?\s*\{([^}]*)\}/gu, (_m, nomes: string) => {
    for (const nome of nomes.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (PACOTES_PERMITIDOS.has(nome)) pacotes.add(nome);
    }
    return '';
  });

  if (/\\begin\s*\{circuitikz\}/iu.test(fonte)) pacotes.add('circuitikz');
  if (/\\begin\s*\{(?:axis|semilogxaxis|semilogyaxis|loglogaxis|polaraxis|groupplot)\}/iu.test(fonte)) {
    pacotes.add('pgfplots');
  }
  if (/\\begin\s*\{tikzcd\}/iu.test(fonte)) pacotes.add('tikz-cd');

  if (!/\\begin\s*\{(?:tikzpicture|circuitikz|tikzcd)\}/iu.test(fonte)) {
    fonte = `\\begin{tikzpicture}\n${fonte}\n\\end{tikzpicture}`;
  }

  // Injeta apenas as cores definidas no projeto que são efetivamente citadas neste diagrama.
  const declaracoesCores: string[] = [];
  if (opcoes.cores?.size) {
    for (const [nome, declaracao] of opcoes.cores) {
      const escaped = nome.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
      if (new RegExp(`(?<![A-Za-z0-9_-])${escaped}(?![A-Za-z0-9_-])`, 'u').test(fonte)) {
        declaracoesCores.push(declaracao);
      }
    }
  }
  // No dvi2svg do TikZJax, `white` em modelo `gray` pode herdar o preenchimento do traço pai;
  // declarar `white` em RGB garante `#ffffff` explícito (ex.: `node[fill=white]`).
  if (/(?<![A-Za-z0-9_-])white(?![A-Za-z0-9_-])/u.test(fonte) && !opcoes.cores?.has('white')) {
    declaracoesCores.push('\\definecolor{white}{RGB}{255,255,255}');
  }

  const convertido = textoUnicodeParaTex(fonte);
  const preambulo = declaracoesCores.join('\n');

  return {
    ok: true,
    dados: {
      fonte: (preambulo ? `${preambulo}\n${convertido}` : convertido).trim(),
      bibliotecas: [...bibliotecas],
      pacotes: [...pacotes],
    },
  };
}
