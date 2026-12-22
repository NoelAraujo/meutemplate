// Mapa de símbolos das equações: 1ª ocorrência e conflitos entre capítulos distantes.
import { capitalizarInicio, type BlocoAnalise } from './comum.mts';

export interface Simbolo {
  /** LaTeX do símbolo, ex.: `\alpha`, `R_0`, `k`, `x^2`. */
  simbolo: string;
  primeiraOcorrencia: { blocoId?: string; indice: number; capitulo: number; capituloTitulo: string };
  capitulos: number[];
  ocorrencias: number;
  /** Descrição achada no texto ("onde $k$ é a constante..."), se houver. */
  descricao: string | null;
}
export interface ConflitoSimbolo { simbolo: string; capitulos: number[]; descricoes: (string | null)[]; motivo: string }

const COMANDOS_IGNORADOS = new Set(['frac', 'sqrt', 'left', 'right', 'sum', 'int', 'prod', 'lim', 'sin', 'cos', 'tan', 'log', 'ln', 'exp', 'min', 'max', 'text', 'mathrm', 'mathbf', 'mathcal', 'cdot', 'times', 'begin', 'end', 'quad', 'qquad', 'infty', 'partial', 'nabla', 'le', 'ge', 'leq', 'geq', 'neq', 'approx', 'to', 'rightarrow', 'ldots', 'dots', 'label', 'tag', 'operatorname', 'mathbb', 'hat', 'bar', 'vec', 'dot', 'in', 'notin', 'cup', 'cap', 'subset', 'subseteq', 'forall', 'exists', 'cdots', 'ne', 'pm', 'mp', 'sim', 'propto', 'equiv', 'mid', 'setminus', 'vert', 'Vert', 'langle', 'rangle', 'lfloor', 'rfloor', 'lceil', 'rceil', 'displaystyle', 'textstyle', 'mathit', 'mathsf', 'boldsymbol', 'bm', 'tilde', 'widehat', 'widetilde', 'overline', 'underline', 'cot', 'sec', 'csc', 'sinh', 'cosh', 'tanh', 'arg', 'det', 'dim', 'ker', 'sup', 'inf', 'gcd', 'Pr', 'Re', 'Im', 'tr', 'oplus', 'otimes', 'circ', 'prime', 'top', 'perp', 'mathrm', 'limits', 'Rightarrow', 'Leftrightarrow', 'leftarrow', 'mapsto', 'gets', 'cdotp', 'colon', 'bigl', 'bigr', 'Bigl', 'Bigr', 'big', 'Big', 'hspace', 'vspace', 'qed', 'emptyset', 'varnothing', 'lbrace', 'rbrace', 'll', 'gg', 'land', 'lor', 'neg', 'wedge', 'vee']);
// base (comando ou letra) + sub/sobrescritos simples
const RE_SIMBOLO = /(\\[A-Za-z]+|[A-Za-z])((?:_(?:\{[^{}]*\}|[A-Za-z0-9\\]+)|\^(?:\{[^{}]*\}|[A-Za-z0-9\\]+))*)/g;

/** Extrai os símbolos de uma expressão LaTeX, sem comandos de estrutura/funções. */
export function simbolosDaEquacao(latex: string): string[] {
  const fonte = latex.replace(/\\(?:text|mathrm|operatorname|mbox|label|tag|mathbb)\s*\{[^{}]*\}/g, ' ');
  const achados: string[] = [];
  for (const m of fonte.matchAll(RE_SIMBOLO)) {
    const base = m[1];
    if (base.startsWith('\\') && COMANDOS_IGNORADOS.has(base.slice(1))) continue;
    // letra que é parte de um comando ignorado já foi consumida; evita pegar "mathbb{R}" como R? (R sobra, é aceitável)
    // Expoente numérico simples (x^2) é potência, não símbolo novo.
    // Expoente com comandos/várias letras (e^{jkd\sin\theta}) é expressão, não parte do símbolo.
    const sufixo = (m[2] || '').replace(/\^\{?\d+\}?/g, '').replace(/\^(?:\{[^{}]*(?:\\|[A-Za-z]{2})[^{}]*\}|\\[A-Za-z]+)/g, '');
    achados.push(normalizarSimbolo(base + sufixo));
  }
  return [...new Set(achados)];
}

// ---------------------------------------------------------------------------
// Definições no texto
// ---------------------------------------------------------------------------
const MARCA = '\u0001';
const RE_MARCA = /\u0001(\d+)\u0001/g;
const ARTIGOS = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'the', 'an']);
const PREPOSICOES = new Set(['de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'por', 'pelo', 'pela', 'pelos', 'pelas', 'para', 'pra', 'com', 'sem', 'sob', 'sobre', 'entre', 'ao', 'aos', 'à', 'às', 'até', 'via', 'após', 'durante', 'segundo', 'conforme', 'como', 'of', 'in', 'on', 'by', 'to', 'for', 'with', 'from', 'at']);
const CONECTIVOS = new Set(['e', 'ou', 'que', 'se', 'mas', 'porém', 'pois', 'onde', 'quando', 'cujo', 'cuja', 'é', 'são', 'foi', 'and', 'or', 'is', 'are', 'that', 'which', 'where', 'não', 'também', 'já']);
const VERBO = '(?:é|são|denota|denotam|representa|representam|indica|indicam|designa|designam|significa|simboliza|expressa|mede|corresponde(?:m)?(?:\\s+(?:a|ao|à|aos|às))?|refere-se\\s+(?:a|ao|à)|is|are|denotes|represents|indicates|stands\\s+for|refers\\s+to)';
const INICIO_RUIM = /^(?:calculad|obtid|dad[oa]s?\b|definid|aplicad|usad|utilizad|feit|medid|realizad|escolhid|treinad|igual|iguais|maior|menor|proporcional|apenas|somente|sempre|também|não|muito|bem|então|já|ainda|computed|obtained|given|defined|applied|used|equal|only|always|not)/i;
const GENERICAS = new Set(['parâmetro', 'parâmetros', 'valor', 'valores', 'variável', 'variáveis', 'constante', 'constantes', 'função', 'funções', 'termo', 'termos', 'fator', 'fatores', 'coeficiente', 'coeficientes', 'número', 'números', 'quantidade', 'quantidades', 'grandeza', 'grandezas', 'parameter', 'value', 'variable', 'constant', 'function', 'term', 'factor', 'coefficient', 'number', 'quantity']);
// particípios/adjetivos verbais que abrem fragmentos ("reduzidos a duas dimensões…")
const NAO_PARTICIPIO = new Set(['dados', 'estados', 'resultados', 'lados', 'mercados', 'ruídos', 'sentidos', 'pedidos', 'partidos', 'fluidos', 'sólidos', 'líquidos', 'saídas', 'medidas', 'camadas', 'entradas', 'partidas', 'corridas', 'coordenadas', 'ordenadas', 'abscissas', 'candidatas', 'candidatos', 'unidos', 'vidas', 'idas']);
const PARTICIPIOS = new Set(['reduzido', 'reduzida', 'corrigido', 'corrigida', 'calculado', 'calculada', 'obtido', 'obtida', 'normalizado', 'normalizada', 'ajustado', 'ajustada', 'estimado', 'estimada', 'treinado', 'treinada', 'gerado', 'gerada', 'projetado', 'projetada', 'amostrado', 'amostrada', 'transformado', 'transformada', 'fixado', 'fixada', 'considerado', 'considerada', 'adotado', 'adotada', 'selecionado', 'selecionada', 'testado', 'testada', 'comparado', 'comparada', 'aplicado', 'aplicada', 'feito', 'feita', 'feitos', 'feitas', 'dito', 'dita', 'ditos', 'ditas', 'escrito', 'escrita', 'escritos', 'escritas', 'aberto', 'aberta', 'abertos', 'abertas', 'visto', 'vista', 'vistos', 'vistas', 'posto', 'posta', 'postos', 'postas', 'exposto', 'exposta', 'expostos', 'expostas']);
function ehParticipio(p: string): boolean {
  const l = p.toLowerCase();
  if (NAO_PARTICIPIO.has(l)) return false;
  return PARTICIPIOS.has(l) || /^\p{L}{3,}(?:ados|adas|idos|idas)$/u.test(l);
}
const ANAFORA = /\b(?:seu|sua|seus|suas|dele|dela|deles|delas|esse|essa|esses|essas|este|esta|estes|estas|isso|isto|aquele|aquela|seguinte|seguintes|abaixo|acima|anterior|its|their|this|these|those|following)\b|\b(?:Seç|Cap[ií]tulo|Figura|Tabela|Equaç|Eq\.|detalhad|descrit[oa]\s+(?:em|na|no))/i;
const ANTES_RUIM = /(?:^|\s)(?:se|quando|caso|enquanto|porque|pois|que|como|if|when|whether|since)\s*$/i;

/** Normaliza o símbolo: `x_{i}` → `x_i`, sem espaços, sem fontes (\mathbf{x} → x). */
export function normalizarSimbolo(s: string): string {
  return s.replace(/\\(?:mathbf|mathrm|mathit|boldsymbol|bm|vec|hat|bar|tilde|dot)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\s+/g, '')
    .replace(/([_^])\{([A-Za-z0-9]|\\[A-Za-z]+)\}/g, '$1$2');
}

/** Conteúdo de um `$…$` que é exatamente UM símbolo (com sub/sobrescritos simples)? */
function simboloUnico(latex: string): string | null {
  const t = normalizarSimbolo(latex.trim());
  if (!t) return null;
  const m = /^(\\[A-Za-z]+|[A-Za-z])((?:_(?:\{[^{}]*\}|[A-Za-z0-9]|\\[A-Za-z]+)|\^(?:\{[^{}]*\}|[A-Za-z0-9]|\\[A-Za-z]+))*)$/.exec(t);
  if (!m) return null;
  if (m[1].startsWith('\\') && COMANDOS_IGNORADOS.has(m[1].slice(1))) return null;
  return t;
}

/** Texto com a matemática em linha trocada por marcas (preserva `$…$` para depois) e sem marcação markdown. */
function prepararTexto(bruto: string): { texto: string; maths: string[] } {
  const maths: string[] = [];
  let t = String(bruto ?? '').replace(/\$\$[^$]*?\$\$/g, ' ');
  t = t.replace(/\$([^$\n]+?)\$/g, (_m, c: string) => `${MARCA}${maths.push(c) - 1}${MARCA}`);
  t = t.replace(/\\(?:citeonline|cite|eqref|ref|label)\{[^}]*\}/g, ' ')
    .replace(/~[^~]*~(?=[\s.,;]|$)/g, ' ')
    .replace(/\*\*(.*?)\*\*/gs, '$1').replace(/==(.+?)==/gs, '$1')
    .replace(/__(.*?)__/gs, '$1').replace(/~~(.*?)~~/gs, '$1')
    .replace(/`(.*?)`/gs, '$1').replace(/\*(.*?)\*/gs, '$1')
    .replace(/[ \t]+/g, ' ');
  return { texto: t, maths };
}

const VERBOS_COMUNS = new Set(['controla', 'controlam', 'define', 'definem', 'determina', 'determinam', 'depende', 'dependem', 'vale', 'valem', 'indica', 'representa', 'denota', 'mede', 'regula', 'ajusta', 'penaliza', 'pondera', 'assume', 'varia', 'limita', 'fixa', 'especifica', 'caracteriza', 'descreve', 'quantifica', 'is', 'are', 'controls', 'denotes', 'represents', 'determines', 'defines', 'é', 'são', 'foi']);
function ehVerbo(w: string): boolean { return VERBOS_COMUNS.has(w.toLowerCase()); }

/** Corta a descrição bruta no fim da oração. */
function cortarOracao(resto: string): { desc: string; porVirgula: boolean; sobra: string } {
  let depth = 0;
  let fim = resto.length; let porVirgula = false;
  for (let i = 0; i < resto.length; i++) {
    const c = resto[i];
    if (c === '(') { if (depth === 0) { fim = i; break; } depth++; continue; }
    if (c === ')') { depth = Math.max(0, depth - 1); continue; }
    if (c === '\n' || c === ';' || c === '!' || c === '?' || c === ':') { fim = i; break; }
    if (c === '.' && /^\.(?:\s|$)/.test(resto.slice(i)) && !/(?:\b(?:Fig|Eq|p|ex|etc|cf|Sec|vs)|\d)$/i.test(resto.slice(0, i))) { fim = i; break; }
    if (c === ',') { fim = i; porVirgula = true; break; }
  }
  let desc = resto.slice(0, fim);
  const sobra = resto.slice(fim + 1);
  const corte = new RegExp(`\\s(?:(?:e|ou)\\s+)?${MARCA}\\d+${MARCA}\\s+${VERBO}(?=\\s|$)|\\s[—–]\\s|\\s(?:onde|em\\s+que|sendo|que|cujo|cuja|ou\\s+seja|isto\\s+é|mas|porém|enquanto|dado\\s+que|pois|logo|portanto|então|where|which|so\\s+that)(?=\\s|$)`, 'i');
  const m = corte.exec(desc);
  if (m) { desc = desc.slice(0, m.index); porVirgula = true; }
  // definição encadeada: "função logística e $\gamma > 0$ controla …" → corta antes do " e $…$"
  const encad = new RegExp(`\\s(?:e|ou)\\s+${MARCA}\\d+${MARCA}\\s+(\\p{L}+)`, 'gu');
  for (const e of desc.matchAll(encad)) {
    if (ehVerbo(e[1])) { desc = desc.slice(0, e.index); porVirgula = true; break; }
  }
  return { desc: desc.trim(), porVirgula, sobra };
}

function palavras(s: string) { return s.replace(RE_MARCA, 'X').split(/\s+/).filter(Boolean); }

/** Valida/limpa a descrição; devolve null se não for confiável. */
function limparDescricao(bruta: string, simbolo: string, porVirgula: boolean, sobra: string, maths: string[]): string | null {
  let d = bruta.replace(/^[\s:–—-]+|[\s,:–—-]+$/g, '').trim();
  if (!d) return null;
  // enumeração "x, y e z": a vírgula não fechou a oração
  if (porVirgula) {
    const prox = sobra.split(/[,;.\n]/)[0] ?? '';
    const w = palavras(prox).slice(0, 6).map((x) => x.toLowerCase());
    const primeira = w[0] ?? '';
    const abre = /^(?:onde|que|em|sendo|com|para|cujo|cuja|dado|e|mas|enquanto|ou|quando|se|ou|where|which)$/.test(primeira);
    if (!abre && (w.includes('e') || w.includes('ou')) && !new RegExp(`${MARCA}\\d+${MARCA}`).test(prox.slice(0, 40))) return null;
  }
  // artigo inicial sai
  let w = d.split(/\s+/);
  if (w.length > 1 && ARTIGOS.has(w[0].toLowerCase())) { w = w.slice(1); d = w.join(' '); }
  const primeira = (w[0] ?? '').toLowerCase();
  // "i-ésima linha" sem o índice (o "$i$" virou marca) → reconstitui a partir do símbolo
  if (/^-?[eé]sim[ao]s?$/.test(primeira)) {
    const idx = /_(?:\{([A-Za-z])\}|([A-Za-z]))$/.exec(simbolo);
    if (!idx) return null;
    d = `$${idx[1] ?? idx[2]}$-${d.replace(/^-/, '')}`;
    w = d.split(/\s+/);
  }
  if (PREPOSICOES.has(primeira) || CONECTIVOS.has(primeira) || INICIO_RUIM.test(d)) return null;
  if (ehParticipio(primeira)) return null;
  if (w.length === 1 && GENERICAS.has(primeira)) return null;
  const ultima = (w[w.length - 1] ?? '').toLowerCase().replace(/[.,;:]+$/, '');
  if (PREPOSICOES.has(ultima) || CONECTIVOS.has(ultima) || ARTIGOS.has(ultima)) return null;
  if (ANAFORA.test(d)) return null;
  if (w.length > 12) return null;
  const textoSemMath = d.replace(RE_MARCA, ' ');
  if (!/\p{L}{3,}/u.test(textoSemMath) || /[\\$]/.test(textoSemMath)) return null;
  if (/[()[\]{}=<>]/.test(textoSemMath)) return null;
  const mats = [...d.matchAll(RE_MARCA)].map((x) => maths[Number(x[1])] ?? '');
  if (mats.some((c) => /\\(?:text|label|tag|begin|end)\b/.test(c) || c.length > 30)) return null;
  d = d.replace(RE_MARCA, (_m, n: string) => `$${(maths[Number(n)] ?? '').trim()}$`);
  if ((d.match(/\$/g) ?? []).length % 2) return null;
  return d;
}

/** Todas as definições achadas num texto: símbolo → descrição (1ª válida por símbolo). */
export function definicoesNoTexto(bruto: string): Map<string, string> {
  const { texto, maths } = prepararTexto(bruto);
  const saida = new Map<string, string>();
  const tokens = [...texto.matchAll(new RegExp(`${MARCA}(\\d+)${MARCA}`, 'g'))];
  for (const tk of tokens) {
    const sim = simboloUnico(maths[Number(tk[1])] ?? '');
    if (!sim || saida.has(sim)) continue;
    const ini = tk.index ?? 0; const fim = ini + tk[0].length;
    const antes = texto.slice(0, ini); const depois = texto.slice(fim);
    const tenta = (resto: string, ignorarVirgulaEmEnum = false): string | null => {
      const c = cortarOracao(resto);
      return limparDescricao(c.desc, sim, ignorarVirgulaEmEnum ? false : c.porVirgula, c.sobra, maths);
    };
    let d: string | null = null;
    if (!ANTES_RUIM.test(antes)) {
      // 1) "$x$ é/denota/representa …"
      const v = new RegExp(`^\\s*${VERBO}\\s+(.+)`, 'isu').exec(depois);
      if (v) d = tenta(v[1]);
    }
    // 2) "seja/sendo/com/onde $x$ o/a …"; "let $x$ be …"
    if (!d) {
      const v = /(?:\b(?:seja|sejam|sendo|com|onde|where)\s+|\blet\s+)$/i.exec(antes);
      const r = /^\s*(?:(?:o|a|os|as|um|uma)\s+(.+)|be\s+(.+)|,?\s*(?:o|a|os|as)\s+(.+))/is.exec(depois);
      if (v && r) d = tenta(r[1] ?? r[2] ?? r[3]);
    }
    // 3) "denotamos/chamamos … por $x$"
    if (!d) {
      const r = /\b(?:denotamos|denominamos|chamamos|representamos|indicamos|designamos|escrevemos|denote|call)\s+(?:de\s+)?([^.;\u0001]{3,80}?)\s+(?:por|de|by|as)\s*$/i.exec(antes);
      if (r) { const c = limparDescricao(r[1].trim(), sim, false, '', maths); if (c) d = c; }
    }
    // 4) lista: "$x$ : …", "$x$ – …" no início de linha/oração
    if (!d && /(?:^|\n|;\s*|[.:]\s+|\b(?:onde|where)\s*:?\s*)$/i.test(antes)) {
      const r = /^\s*(?::|[–—]|-\s)\s*(.+)/s.exec(depois);
      if (r) d = tenta(r[1]);
    }
    if (d) saida.set(sim, d);
  }
  // 5) aposto: "o número de onda $k$," (só se não houve definição explícita)
  for (const tk of tokens) {
    const sim = simboloUnico(maths[Number(tk[1])] ?? '');
    if (!sim || saida.has(sim)) continue;
    const ini = tk.index ?? 0; const fim = ini + tk[0].length;
    const antes = texto.slice(Math.max(0, ini - 70), ini);
    const depois = texto.slice(fim);
    if (!/^\s*(?:[,;.)]|\(|$)/.test(depois)) continue;
    const m = /(?:^|[\s(])(?:o|a|os|as)\s+([\p{L}-]+(?:\s+[\p{L}-]+)?)\s+$/u.exec(antes);
    if (!m) continue;
    const pal = m[1].split(/\s+/);
    if (pal.some((x) => PREPOSICOES.has(x.toLowerCase()) || CONECTIVOS.has(x.toLowerCase()) || ARTIGOS.has(x.toLowerCase()))) continue;
    const d = limparDescricao(m[1], sim, false, '', maths);
    if (d && !/(?:ado|ido|ada|ida|ados|idos)$/i.test(pal[0])) saida.set(sim, d);
  }
  return saida;
}

function descricaoNoTexto(simbolo: string, texto: string): string | null {
  return definicoesNoTexto(texto).get(normalizarSimbolo(simbolo)) ?? null;
}

// ---------------------------------------------------------------------------
// Símbolos efêmeros / padrão
// ---------------------------------------------------------------------------
const CONSTANTES = new Set(['e', 'i', 'j', '\\pi', '\\infty', '\\hbar', '\\emptyset', '\\varnothing', '\\forall', '\\exists', '\\in', '\\cup', '\\cap', '\\subset', '\\circ']);

/** Variáveis ligadas por somatório/produtório/limite e variável muda de integral. */
function efemerosDaEquacao(latex: string): Set<string> {
  const ef = new Set<string>();
  for (const m of latex.matchAll(/\\(?:sum|prod|bigcup|bigcap|lim|max|min|sup|inf)\s*_\s*\{?\s*([A-Za-z])\s*(?:=|\\in|\\to|\\rightarrow|<|\\le|\\leq)/g)) ef.add(m[1]);
  if (/\\int|\\oint/.test(latex)) {
    for (const m of latex.matchAll(/(?:^|[\s}\\)])d\s*(?:\\mathbf\{)?([A-Za-z]|\\[A-Za-z]+)(?![A-Za-z_])/g)) ef.add(m[1]);
    ef.add('d');
  }
  if (/\\frac\s*\{\s*d\b/.test(latex)) ef.add('d');
  return ef;
}

function ehPadrao(s: string): boolean { return CONSTANTES.has(s); }

function textoDoBloco(b: BlocoAnalise): string {
  if (b.tipo === 'paragrafo') return String(b.dados?.texto ?? '');
  if (b.tipo === 'lista') return String(b.dados?.itens ?? '');
  return '';
}

/**
 * Símbolos relevantes: DEFINIDOS no texto ("onde $x$ é …") ou reutilizados em ≥2 equações.
 * Ignora índices de somatório, variável muda de integral e constantes/funções padrão não definidas.
 */
export function mapaDeSimbolos(blocos: readonly BlocoAnalise[]): Simbolo[] {
  const mapa = new Map<string, Simbolo>();
  let capitulo = 0; let titulo = '';
  const defs = definicoesNoTexto(blocos.map(textoDoBloco).join('\n'));
  const registra = (s: string, b: BlocoAnalise, indice: number) => {
    const e = mapa.get(s);
    if (e) { e.ocorrencias++; if (!e.capitulos.includes(capitulo)) e.capitulos.push(capitulo); return; }
    mapa.set(s, { simbolo: s, ocorrencias: 1, capitulos: [capitulo], descricao: defs.get(s) ?? null, primeiraOcorrencia: { blocoId: b.id, indice, capitulo, capituloTitulo: titulo } });
  };
  blocos.forEach((b, indice) => {
    if (b.tipo === 'capitulo') { capitulo++; titulo = String(b.dados?.titulo ?? ''); return; }
    if (b.tipo === 'equacao') {
      const latex = String(b.dados?.latex ?? '');
      if (!latex) return;
      const ef = efemerosDaEquacao(latex);
      for (const s of simbolosDaEquacao(latex)) {
        if (ef.has(s) && !defs.has(s)) continue;
        registra(s, b, indice);
      }
      return;
    }
  });
  // símbolos definidos só no texto (ex.: "onde $G_0$ é …"), que não aparecem em equação
  capitulo = 0; titulo = '';
  blocos.forEach((b, indice) => {
    if (b.tipo === 'capitulo') { capitulo++; titulo = String(b.dados?.titulo ?? ''); return; }
    for (const m of textoDoBloco(b).matchAll(/\$([^$\n]+?)\$/g)) {
      const s = simboloUnico(m[1]);
      if (s && defs.has(s) && !mapa.has(s)) registra(s, b, indice);
    }
  });
  return [...mapa.values()].filter((s) => s.descricao || (!ehPadrao(s.simbolo) && s.ocorrencias >= 2));
}

/**
 * Heurística: a mesma letra usada em capítulos separados por ≥ `distancia` capítulos
 * (padrão 2) é candidata a significados diferentes; se há descrições distintas, o alerta é mais forte.
 */
export function conflitosDeSimbolos(blocos: readonly BlocoAnalise[], distancia = 2): ConflitoSimbolo[] {
  const saida: ConflitoSimbolo[] = [];
  const textoPorCapitulo = new Map<number, string>();
  let cap = 0;
  for (const b of blocos) {
    if (b.tipo === 'capitulo') { cap++; continue; }
    const t = textoDoBloco(b);
    if (t) textoPorCapitulo.set(cap, `${textoPorCapitulo.get(cap) ?? ''}\n${t}`);
  }
  for (const s of mapaDeSimbolos(blocos)) {
    const cs = [...s.capitulos].sort((a, b) => a - b);
    if (cs.length < 2 || cs[cs.length - 1] - cs[0] < distancia) continue;
    const descricoes = cs.map((c) => descricaoNoTexto(s.simbolo, textoPorCapitulo.get(c) ?? ''));
    const distintas = new Set(descricoes.filter(Boolean).map((d) => d!.toLowerCase()));
    saida.push({
      simbolo: s.simbolo, capitulos: cs, descricoes,
      motivo: distintas.size > 1 ? 'descrições diferentes em capítulos distintos' : 'mesmo símbolo em capítulos distantes; confirme se o significado é o mesmo',
    });
  }
  return saida;
}

/** Máximo de símbolos na lista gerada (a lista deve ser enxuta). */
const LIMITE_LISTA = 30;

/**
 * Texto do campo `simbolos`: "$símbolo$ — descrição", ordenado (gregas após latinas).
 * Só entram símbolos COM descrição (achada no texto ou digitada em `descricoes`); variantes
 * (`x_i`, `x_{ij}`) somem quando a base `x` já está na lista.
 */
export function gerarListaSimbolos(simbolos: readonly Simbolo[], descricoes: Readonly<Record<string, string>> = {}): string {
  const chave = (s: string) => (s.startsWith('\\') ? `\uffff${s}` : s);
  const base = (s: string) => s.replace(/[_^].*$/, '');
  const com = simbolos.map((s) => ({ s, manual: descricoes[s.simbolo] !== undefined, d: (descricoes[s.simbolo] ?? s.descricao ?? '').trim() })).filter((x) => x.d);
  const bases = new Set(com.map((x) => x.s.simbolo));
  const relevancia = (x: { s: Simbolo }) => x.s.ocorrencias + 2 * x.s.capitulos.length;
  const escolhidos = com.filter((x) => base(x.s.simbolo) === x.s.simbolo || !bases.has(base(x.s.simbolo)))
    .sort((a, b) => relevancia(b) - relevancia(a)).slice(0, LIMITE_LISTA);
  return escolhidos.sort((a, b) => chave(a.s.simbolo).localeCompare(chave(b.s.simbolo), 'en', { sensitivity: 'variant' }))
    .map((x) => `$${x.s.simbolo}$ — ${x.manual ? x.d : capitalizarInicio(x.d)}`).join('\n');
}
