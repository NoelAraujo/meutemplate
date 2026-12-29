/** Texto corrido do LaTeX → texto inline do editor, separando o que precisa de bloco próprio. */
import { lerTamanhoInlineTeX } from '../tamanhos-inline.mts';
import { avisar, descartar } from './tipos.mts';
import type { Contexto, DadosBloco, DadosFigura } from './tipos.mts';
import { encontrarAmbiente, lerArgumentos, lerGrupo } from './leitura.mts';
import type { Ambiente, ArgumentosLidos } from './leitura.mts';
import { converterEquacao, ehAmbienteDeEquacao, equacaoSemNumero } from './equacoes.mts';
import {
  finalizarMarcacao, italico, link, matematicaInline, monoespacado, negrito, riscado, sublinhado, textoDeProsa, textoLiteral,
} from './marcacao.mts';
import { lerSimbolo } from './simbolos.mts';
import { lerTabela, TABELA_INTERNA } from './tabular.mts';
import { adaptarRotuloLatex } from './rotulo.mts';

/** Texto inline ou um bloco que apareceu no meio do texto (equação, figura, nota). */
export type Segmento = string | DadosBloco;

interface Convertido { segmentos: Segmento[]; fim: number }
interface Comando { texto: string; inicio: number; nome: string; fimDoNome: number }

// ---------------------------------------------------------------------------
// Comandos conhecidos
// ---------------------------------------------------------------------------

type Marca = (texto: string) => string;

const roman: Marca = texto => '\\fonte{roman}{' + texto + '}';
const sans: Marca = texto => '\\fonte{sans}{' + texto + '}';

const MARCAS: Record<string, Marca> = {
  textrm: roman, textsf: sans,
  emph: italico, textit: italico, textsl: italico, textbf: negrito, mathbf: negrito, texttt: monoespacado,
  underline: sublinhado, uline: sublinhado, sout: riscado, st: riscado,
  enquote: (texto) => `“${texto}”`,
  textsuperscript: (texto) => matematicaInline(`^{\\text{${texto}}}`),
  textsubscript: (texto) => matematicaInline(`_{\\text{${texto}}}`),
};

/** `{\bf texto}`: a declaração vale até o fim do grupo. */
const DECLARACOES: Record<string, Marca> = {
  bf: negrito, bfseries: negrito, it: italico, itshape: italico, em: italico, sl: italico, slshape: italico,
  tt: monoespacado, ttfamily: monoespacado,
  rmfamily: roman, sffamily: sans,
};

/** Comandos em que só o último argumento é conteúdo: nome → quantidade de argumentos. */
const CONTEUDO_NO_ULTIMO: Record<string, number> = {
  reflectbox: 1, text: 1, textsc: 1, textmd: 1, textup: 1, textnormal: 1, mbox: 1, hbox: 1, fbox: 1, makebox: 1,
  framebox: 1, centerline: 1, uppercase: 1, MakeUppercase: 1, makecell: 1, thead: 1, shortstack: 1, hl: 1,
  textcolor: 2, colorbox: 2, parbox: 2, scalebox: 2, raisebox: 2, rotatebox: 2, foreignlanguage: 2, adjustbox: 2,
  resizebox: 3, fcolorbox: 3, multirow: 3, multicolumn: 3,
};

/** Aparência e controle, sem conteúdo: nome → quantidade de argumentos descartados. */
const APARENCIA: Record<string, number> = {
  nohyphenation: 0, ignorespaces: 0, unskip: 0, noindent: 0, indent: 0, centering: 0, raggedright: 0, raggedleft: 0, smallskip: 0, medskip: 0, bigskip: 0,
  raggedbottom: 0, flushbottom: 0, newpage: 0, clearpage: 0, cleardoublepage: 0, pagebreak: 0, nopagebreak: 0, hfill: 0, vfill: 0, dotfill: 0, hrulefill: 0,
  normalcolor: 0, normalfont: 0, normalsize: 0, tiny: 0, scriptsize: 0, footnotesize: 0, small: 0, large: 0, Large: 0,
  LARGE: 0, huge: 0, Huge: 0, sffamily: 0, rmfamily: 0, scshape: 0, upshape: 0, mdseries: 0, selectfont: 0, rm: 0, sf: 0, sc: 0,
  singlespacing: 0, onehalfspacing: 0, doublespacing: 0, sloppy: 0, fussy: 0, relax: 0, strut: 0, null: 0, item: 0,
  maketitle: 0, tableofcontents: 0, listoffigures: 0, listoftables: 0, printbibliography: 0, printindex: 0, makeindex: 0,
  appendix: 0, annex: 0, frontmatter: 0, mainmatter: 0, backmatter: 0, phantomsection: 0, FloatBarrier: 0, endgroup: 0, begingroup: 0,
  refstepcounter: 1, tablefirsthead: 1, tablehead: 1, tabletail: 1, tablelasttail: 1, justifying: 0,
  vspace: 1, hspace: 1, vskip: 0, index: 1, color: 1, cellcolor: 1, pagestyle: 1, thispagestyle: 1, pagenumbering: 1,
  bibliographystyle: 1, bibliography: 1, addbibresource: 1, graphicspath: 1, captionsetup: 1, hypersetup: 1, markright: 1,
  linespread: 1, lstset: 1, enlargethispage: 1, selectlanguage: 1, needspace: 1, hyphenation: 1, setstretch: 1, stepcounter: 1,
  setlength: 2, addtolength: 2, setcounter: 2, addtocounter: 2, markboth: 2, fontsize: 2, rule: 2,
  newcommand: 2, renewcommand: 2, providecommand: 2, addcontentsline: 3, definecolor: 3, providecolor: 3,
};

const ACHATA_AMBIENTE = /^(?:center|flushleft|flushright|minipage|small|footnotesize|threeparttable|tablenotes|adjustbox|spacing|landscape)$/u;

// ---------------------------------------------------------------------------
// Citações, referências e notas
// ---------------------------------------------------------------------------

const REFERENCIAS: Record<string, string> = { ref: 'ref', eqref: 'eqref', autoref: 'autoref', cref: 'autoref', Cref: 'autoref', vref: 'ref' };
const CITACAO = /^(?:[A-Za-z]*cite[A-Za-z]*|apud|apudonline)$/u;
const CITACAO_NO_TEXTO = /^(?:[Tt]extcite|citeonline|[Cc]itet|[Cc]iteauthor|citeauthoronline|apudonline)/u;
const CITACAO_PARCIAL = /^(?:[Cc]iteauthor|citeauthoronline|citeyear|citeyearpar|citetitle|citedate|citefield|citenum)$/u;
const NOTAS_LATERAIS = new Set(['marginpar', 'marginnote', 'sidenote', 'todo', 'sidenotetext']);

function converterReferencia(nome: string, argumento: string): string {
  const comando = REFERENCIAS[nome];
  return argumento.split(',').map((chave) => `\\${comando}{${adaptarRotuloLatex(chave)}}`).join(', ');
}

/** `\cite[ver][p. 10]{a,b}`: o editor cita só as chaves; prefixo e página seguem no texto. */
function converterCitacao({ texto, nome, inicio, fimDoNome }: Comando, ctx: Contexto): Convertido {
  const multiplo = nome.endsWith('cites') || nome.startsWith('apud');
  const citacoes: string[] = [];
  let fim = fimDoNome;
  do {
    const lido = lerArgumentos(texto, fim, 1);
    if (!lido.obrigatorios.length) break;
    const chaves = lido.obrigatorios[0].split(',').map((chave) => chave.trim()).filter(Boolean);
    chaves.forEach((chave) => ctx.citacoes.add(chave));
    const notas = lido.opcionais.map((nota) => textoDe(nota, ctx).trim());
    const pagina = notas.pop();
    const comando = CITACAO_NO_TEXTO.test(nome) ? 'citeonline' : 'cite';
    citacoes.push(`${notas[0] ? `${notas[0]} ` : ''}\\${comando}{${chaves.join(',')}}${pagina ? ` (${pagina})` : ''}`);
    fim = lido.fim;
  } while (multiplo && texto[fim] === '{');

  const bruto = texto.slice(inicio, fim);
  if (bruto.includes('[')) avisar(ctx, 'citacao_com_nota', 'A página ou o prefixo da citação foi mantido como texto ao lado dela.', bruto);
  if (CITACAO_PARCIAL.test(nome)) {
    avisar(ctx, 'citacao_aproximada', 'O editor cita autor e ano juntos; confira a frase em volta da citação.', bruto);
  }
  const saida = citacoes.join(nome.startsWith('apud') ? ' apud ' : '; ');
  return { segmentos: [nome === 'footcite' ? `\\footnote{${saida}}` : saida], fim };
}

const CENTIMETROS: Record<string, number> = { cm: 1, mm: 0.1, in: 2.54, pt: 2.54 / 72.27, bp: 2.54 / 72 };
/** Largura do texto numa página A4 com margens de 3 cm e 2 cm (ABNT). */
export const LARGURA_DO_TEXTO_CM = 16;

/**
 * Medida do LaTeX como fração da largura do texto da página; `null` quando não dá para saber.
 * `base` é a largura da caixa em volta: dentro de uma `minipage`, `\linewidth` é a da minipage.
 */
export function fracaoDaPagina(medida: string, base = 1): number | null {
  const relativa = /^\s*([\d.]*)\s*\\(?:text|line|column|paper|h)(?:width|size)/u.exec(medida);
  if (relativa) return Number(relativa[1] || 1) * base;
  const absoluta = /^\s*([\d.]+)\s*(cm|mm|in|pt|bp)\b/u.exec(medida);
  return absoluta ? Number(absoluta[1]) * CENTIMETROS[absoluta[2]] / LARGURA_DO_TEXTO_CM : null;
}

/** Percentual que vai para o bloco: '' quando a figura ocupa a largura toda ou não declara largura. */
export function percentualDaFracao(fracao: number | null): string {
  const percentual = fracao === null ? 100 : Math.round(fracao * 100);
  return percentual > 0 && percentual < 100 ? String(percentual) : '';
}

/** Só `width` vira largura do bloco; o resto da transformação é avisado. */
export function figuraDeImagem(imagem: string, opcoes: string, ctx: Contexto, base = 1): DadosFigura {
  // `trim={0.1\width 0 0.1\width 0}` (adjustbox) é o recorte que o editor escreve; é lido de volta.
  const recorte = recorteDoTrim(opcoes);
  if (/\b(?:angle|viewport)\b/u.test(opcoes) || (/\btrim\b/u.test(opcoes) && !recorte)) {
    avisar(ctx, 'imagem_transformada', 'O recorte ou a rotação da imagem não é aplicado; o arquivo entra inteiro.', opcoes);
  }
  const declarada = /(?:^|,)\s*width\s*=\s*([^,]+)/u.exec(opcoes);
  const largura = percentualDaFracao(declarada ? fracaoDaPagina(declarada[1], base) : null);
  return {
    tipo: 'figura', imagem: imagem.trim(), legenda: '', etiqueta: '', credito: '', largura,
    ...(recorte ? { recorte } : {}),
  };
}

/** O `trim` relativo (`<fração>\\width` nas laterais, `<fração>\\height` em cima e embaixo) como `esq;topo;dir;base` em %. */
function recorteDoTrim(opcoes: string): string {
  const achado = /(?:^|,)\s*trim\s*=\s*(?:\{([^}]*)\}|(\S+))/u.exec(opcoes);
  const partes = (achado?.[1] ?? achado?.[2] ?? '').trim().split(/\s+/u);
  if (partes.length !== 4) return '';
  const lidas = partes.map((p, i) => {
    const m = /^([0-9]*\.?[0-9]+)\\(width|height)$/u.exec(p);
    return m && m[2] === (i % 2 === 0 ? 'width' : 'height') ? Number(m[1]) * 100 : NaN;
  });
  if (lidas.some((n) => !Number.isFinite(n))) return '';
  const [e, b, d, c] = lidas;
  return [e, c, d, b].map((n) => String(Math.round(n * 100) / 100)).join(';');
}

// ---------------------------------------------------------------------------
// Conversão
// ---------------------------------------------------------------------------

/** Posição do `$` que fecha a matemática aberta, fora de chaves e de `\$`. */
function fimDaMatematica(texto: string, inicio: number, delimitador: string): number {
  let nivel = 0;
  for (let i = inicio; i < texto.length; i++) {
    if (texto[i] === '\\') { i++; continue; }
    if (texto[i] === '{') nivel++;
    else if (texto[i] === '}') nivel--;
    else if (nivel <= 0 && texto.startsWith(delimitador, i)) return i;
  }
  return texto.indexOf(delimitador, inicio);
}

function converterCifrao(texto: string, inicio: number): Convertido {
  const delimitador = texto.startsWith('$$', inicio) ? '$$' : '$';
  const abertura = inicio + delimitador.length;
  const fim = fimDaMatematica(texto, abertura, delimitador);
  if (fim < 0) return { segmentos: [textoLiteral('$')], fim: inicio + 1 };
  const latex = texto.slice(abertura, fim);
  return {
    segmentos: [delimitador === '$$' ? equacaoSemNumero(latex) : matematicaInline(latex)],
    fim: fim + delimitador.length,
  };
}

/** Chaves de agrupamento não aparecem no documento; declarações no começo valem para o grupo. */
function converterGrupo(conteudo: string, ctx: Contexto): Segmento[] {
  const marcas: Marca[] = [];
  const tamanho = lerTamanhoInlineTeX(conteudo);
  if (tamanho) marcas.push((texto) => `\\tamanho{${tamanho.pt}}{${texto}}`);
  let resto = tamanho?.texto ?? conteudo;
  for (;;) {
    const declaracao = /^\s*\\([A-Za-z]+)\s*/u.exec(resto);
    if (!declaracao) break;
    const marca = Object.hasOwn(DECLARACOES, declaracao[1]) ? DECLARACOES[declaracao[1]] : null;
    if (!marca && APARENCIA[declaracao[1]] !== 0) break;
    if (marca) marcas.push(marca);
    resto = resto.slice(declaracao[0].length);
  }
  return converterInline(resto, ctx).map((segmento) =>
    (typeof segmento === 'string' ? marcas.reduce((texto, marca) => marca(texto), segmento) : segmento));
}

function preservarAmbiente(ambiente: Ambiente, fonte: string, ctx: Contexto): Segmento[] {
  avisar(ctx, 'ambiente_nao_convertido',
    `O ambiente “${ambiente.nome}” não tem bloco equivalente; foi mantido como LaTeX editável e não será executado.`);
  return [{ tipo: 'latex', latex: fonte, ambiente: ambiente.nome }];
}

function converterAmbienteInline(texto: string, inicio: number, ctx: Contexto): Convertido | null {
  const ambiente = encontrarAmbiente(texto, inicio);
  if (!ambiente) return null;
  const { nome, corpo, fim } = ambiente;
  if (ehAmbienteDeEquacao(nome)) return { segmentos: [converterEquacao(ambiente, ctx)], fim };
  if (ACHATA_AMBIENTE.test(nome)) {
    const inicioDoConteudo = /^(?:minipage|adjustbox|spacing)$/u.test(nome) ? lerArgumentos(corpo, 0, 1).fim : 0;
    return { segmentos: converterInline(corpo.slice(inicioDoConteudo), ctx), fim };
  }
  if (TABELA_INTERNA.test(nome)) {
    const linhas = lerTabela(ambiente)?.linhas ?? [];
    return { segmentos: [linhas.map((linha) => linha.map((celula) => textoDe(celula, ctx)).join(' ')).join(' ')], fim };
  }
  return { segmentos: preservarAmbiente(ambiente, texto.slice(inicio, fim), ctx), fim };
}

/** `\verb|…|` e `\lstinline|…|` (ou `{…}`). */
function converterVerbatimInline({ texto, fimDoNome }: Comando): Convertido | null {
  const inicio = texto[fimDoNome] === '[' ? lerGrupo(texto, fimDoNome, '[', ']')?.fim ?? fimDoNome : fimDoNome;
  const grupo = lerGrupo(texto, inicio);
  if (grupo) return { segmentos: [monoespacado(textoLiteral(grupo.conteudo))], fim: grupo.fim };
  const fim = texto.indexOf(texto[inicio], inicio + 1);
  return fim < 0 ? null : { segmentos: [monoespacado(textoLiteral(texto.slice(inicio + 1, fim)))], fim: fim + 1 };
}

/** Comando sem tradução: continua visível, com o conteúdo dos argumentos convertido. */
function preservarComando({ texto, inicio, nome, fimDoNome }: Comando, ctx: Contexto): Convertido {
  let saida = textoLiteral(`\\${nome}`);
  let fim = fimDoNome;
  for (;;) {
    const grupo = lerGrupo(texto, fim);
    const opcional = grupo ? null : lerGrupo(texto, fim, '[', ']');
    if (!grupo && !opcional) break;
    saida += grupo ? `${textoLiteral('{')}${textoDe(grupo.conteudo, ctx)}}` : `[${textoDe(opcional!.conteudo, ctx)}]`;
    fim = (grupo ?? opcional)!.fim;
  }
  avisar(ctx, 'latex_literal_inline', 'Comando LaTeX literal preservado no texto; confira a aparência no editor.', texto.slice(inicio, fim));
  return { segmentos: [saida], fim };
}

/** Comandos que produzem conteúdo a partir dos argumentos; `null` quando o nome não é um deles. */
function converterComArgumentos(comando: Comando, ctx: Contexto): Convertido | null {
  const { texto, nome, fimDoNome } = comando;
  const ler = (quantidade: number): ArgumentosLidos | null => {
    const lido = lerArgumentos(texto, fimDoNome, quantidade);
    return lido.obrigatorios.length === quantidade ? lido : null;
  };
  const com = (quantidade: number, converter: (lido: ArgumentosLidos) => Segmento[]): Convertido | null => {
    const lido = ler(quantidade);
    return lido && { segmentos: converter(lido), fim: lido.fim };
  };
  const primeiro = ({ obrigatorios }: ArgumentosLidos): string => obrigatorios[0];

  if (Object.hasOwn(MARCAS, nome)) return com(1, (lido) => [MARCAS[nome](textoDe(primeiro(lido), ctx))]);
  if (Object.hasOwn(CONTEUDO_NO_ULTIMO, nome)) {
    return com(CONTEUDO_NO_ULTIMO[nome], ({ obrigatorios }) => converterInline(obrigatorios[obrigatorios.length - 1], ctx));
  }
  if (Object.hasOwn(REFERENCIAS, nome)) return com(1, (lido) => [converterReferencia(nome, primeiro(lido))]);
  if (NOTAS_LATERAIS.has(nome)) return com(1, (lido) => [{ tipo: 'nota', texto: textoInline(primeiro(lido), ctx) }]);
  switch (nome) {
    case 'unit': case 'qty': case 'SI': case 'si': {
      const par = nome === 'qty' || nome === 'SI';
      return com(par ? 2 : 1, ({ obrigatorios, opcionais }) => {
        const quantidade = par ? obrigatorios[0] : nome === 'unit' ? opcionais[0] : '';
        const unidade = obrigatorios[par ? 1 : 0];
        return converterInline(quantidade ? quantidade + ' ' + unidade : unidade, ctx);
      });
    }
    case 'nicefrac': case 'sfrac':
      return com(2, ({ obrigatorios: [a, b] }) => [matematicaInline('\\frac{' + a + '}{' + b + '}')]);
    case 'newthought': case 'smallcaps': case 'allcaps':
      return com(1, (lido) => converterInline(primeiro(lido), ctx));
    case 'footnote': case 'footnotetext': case 'thanks': return com(1, (lido) => [`\\footnote{${textoDe(primeiro(lido), ctx).trim()}}`]);
    case 'url': case 'nolinkurl': case 'path': return com(1, (lido) => [link(primeiro(lido), '')]);
    case 'href': return com(2, ({ obrigatorios: [url, rotulo] }) => [link(url, textoDe(rotulo, ctx).trim())]);
    case 'ensuremath': return com(1, (lido) => [matematicaInline(primeiro(lido))]);
    case 'includegraphics': return com(1, (lido) => [figuraDeImagem(primeiro(lido), lido.opcionais.join(','), ctx)]);
    case 'epigraph': return com(2, ({ obrigatorios: [citado, autor] }) =>
      [{ tipo: 'citacao', texto: textoInline(citado, ctx), autor: textoInline(autor, ctx) }]);
    case 'blockquote': return com(1, (lido) =>
      [{ tipo: 'citacao', texto: textoInline(primeiro(lido), ctx), autor: textoInline(lido.opcionais[0] ?? '', ctx) }]);
    default: return null;
  }
}

/** `\label` no texto corrido numera pelo título corrente, como no LaTeX. */
function registrarEtiquetaNoTitulo(etiqueta: string, ctx: Contexto): void {
  const titulo = ctx.tituloAtual;
  if (!titulo) avisar(ctx, 'etiqueta_sem_alvo', 'A etiqueta não está ligada a um título, figura, tabela ou equação.', etiqueta);
  else if (!titulo.etiqueta) titulo.etiqueta = etiqueta;
  else if (titulo.etiqueta !== etiqueta) ctx.etiquetasEquivalentes.set(etiqueta, titulo.etiqueta);
}

function converterComando(texto: string, inicio: number, ctx: Contexto): Convertido {
  const achado = /\\([A-Za-z@]+|[\s\S]|$)/uy;
  achado.lastIndex = inicio;
  const nome = achado.exec(texto)![1];
  const estrela = /[A-Za-z]$/u.test(nome) && texto[achado.lastIndex] === '*' ? 1 : 0;
  const comando: Comando = { texto, inicio, nome, fimDoNome: achado.lastIndex + estrela };

  if (nome === 'the' || nome === 'number') {
    const registro = /^\s*\\(year|month|day)(?![A-Za-z@])/u.exec(texto.slice(comando.fimDoNome));
    if (registro) {
      const hoje = new Date();
      const valores = { year: hoje.getFullYear(), month: hoje.getMonth() + 1, day: hoje.getDate() };
      const valor = valores[registro[1] as keyof typeof valores];
      return { segmentos: [String(valor)], fim: comando.fimDoNome + registro[0].length };
    }
  }
  if (ctx.meta && nome.startsWith('thankless')) {
    const campos = new Map([
      ['thanklesstitle', ctx.meta.titulo], ['thanklessauthor', ctx.meta.autores],
      ['thanklesspublisher', ctx.meta.editora], ['thanklessdate', ctx.meta.data],
    ]);
    const valor = campos.get(nome);
    if (valor) return { segmentos: [valor], fim: comando.fimDoNome };
  }

  if (nome === '(' || nome === '[') {
    const fim = texto.indexOf(nome === '(' ? '\\)' : '\\]', comando.fimDoNome);
    if (fim < 0) return { segmentos: [], fim: comando.fimDoNome };
    const latex = texto.slice(comando.fimDoNome, fim);
    return { segmentos: [nome === '(' ? matematicaInline(latex) : equacaoSemNumero(latex)], fim: fim + 2 };
  }
  const simbolo = lerSimbolo(texto, inicio);
  if (simbolo) {
    const quebra = nome === '\\' ? /\\\\\*?(?:\[[^\]]*\])?/uy : null;
    if (quebra) { quebra.lastIndex = inicio; quebra.exec(texto); }
    return { segmentos: [textoLiteral(simbolo.texto)], fim: quebra?.lastIndex || simbolo.fim };
  }
  if (nome === 'verb' || nome === 'Verb' || nome === 'lstinline') {
    const verbatim = converterVerbatimInline(comando);
    if (verbatim) return verbatim;
  }
  if (nome === 'begin') {
    const ambiente = converterAmbienteInline(texto, inicio, ctx);
    if (ambiente) return ambiente;
  }
  if (['parskip', 'parindent', 'kern', 'hskip', 'lower', 'raise'].includes(nome)) {
    const medida = /^\s*=?\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:pt|em|ex|mm|cm|in|pc|bp|sp)\b/u.exec(texto.slice(comando.fimDoNome));
    if (medida) {
      const fim = comando.fimDoNome + medida[0].length;
      descartar(ctx, texto.slice(inicio, fim));
      return { segmentos: [], fim };
    }
  }
  if (nome === 'label') {
    const lido = lerArgumentos(texto, comando.fimDoNome, 1);
    if (lido.obrigatorios.length) registrarEtiquetaNoTitulo(adaptarRotuloLatex(lido.obrigatorios[0]), ctx);
    return { segmentos: [], fim: lido.fim };
  }
  if (nome === 'nocite' || nome === 'end') {
    const { fim } = lerArgumentos(texto, comando.fimDoNome, 1);
    descartar(ctx, texto.slice(inicio, fim));
    return { segmentos: [], fim };
  }
  if (CITACAO.test(nome)) return converterCitacao(comando, ctx);
  if (Object.hasOwn(APARENCIA, nome) || Object.hasOwn(DECLARACOES, nome)) {
    const quantidade = APARENCIA[nome] ?? 0;
    const fim = quantidade ? lerArgumentos(texto, comando.fimDoNome, quantidade).fim : comando.fimDoNome;
    descartar(ctx, texto.slice(inicio, fim));
    return { segmentos: quantidade ? [] : [' '], fim };
  }
  return converterComArgumentos(comando, ctx) ?? preservarComando(comando, ctx);
}

/** Converte um trecho de texto LaTeX, ainda com os códigos de caractere literal. */
export function converterInline(texto: string, ctx: Contexto): Segmento[] {
  const saida: Segmento[] = [];
  const emitir = (segmento: Segmento): void => {
    const ultimo = saida.length - 1;
    if (typeof segmento === 'string' && typeof saida[ultimo] === 'string') saida[ultimo] += segmento;
    else if (segmento !== '') saida.push(segmento);
  };
  const especial = /[$\\{]/gu;
  let indice = 0;
  for (let achado = especial.exec(texto); achado; achado = especial.exec(texto)) {
    emitir(textoDeProsa(texto.slice(indice, achado.index)));
    let convertido: Convertido;
    if (achado[0] === '$') convertido = converterCifrao(texto, achado.index);
    else if (achado[0] === '\\') convertido = converterComando(texto, achado.index, ctx);
    else {
      const grupo = lerGrupo(texto, achado.index);
      convertido = grupo
        ? { segmentos: converterGrupo(grupo.conteudo, ctx), fim: grupo.fim }
        : { segmentos: [textoLiteral('{')], fim: achado.index + 1 };
    }
    convertido.segmentos.forEach(emitir);
    indice = convertido.fim;
    especial.lastIndex = indice;
  }
  emitir(textoDeProsa(texto.slice(indice)));
  return saida;
}

/** Onde só cabe texto: matemática e notas entram em linha; outros blocos saem logo depois. */
function segmentoParaTexto(segmento: Segmento, ctx: Contexto): string {
  if (typeof segmento === 'string') return segmento;
  if (segmento.tipo === 'nota') return `\\footnote{${segmento.texto}}`;
  if (segmento.tipo === 'equacao' && !segmento.etiqueta) return matematicaInline(`\\displaystyle ${segmento.latex}`);
  ctx.sobras.push(segmento);
  avisar(ctx, 'conteudo_movido', 'Um elemento que estava dentro de um item, célula ou legenda foi colocado logo depois do bloco.');
  return ' ';
}

const textoDe = (texto: string, ctx: Contexto): string =>
  converterInline(texto, ctx).map((segmento) => segmentoParaTexto(segmento, ctx)).join('');

/** Campo de texto completo, pronto para o editor. */
export const textoInline = (texto: string, ctx: Contexto): string => finalizarMarcacao(textoDe(texto, ctx));
