/** Expansão limitada de macros textuais (`\newcommand`, `\def` simples, `\DeclareMathOperator`). */
import { lerGrupo, pularEspacos } from './leitura.mts';

const LIMITE_TEXTO_EXPANDIDO = 5_000_000;
const PASSADAS_DE_MACROS = 8;
const ERRO_LIMITE = 'A expansão de macros excede o limite de 5 MB (macro recursiva?).';

export type Parametro = { tipo: 'm' | 's' } | { tipo: 'o'; padrao?: string };
export interface Macro { parametros: Parametro[]; corpo: string }
interface MacroLida { nome: string; macro: Macro; fim: number }
interface Definicao extends MacroLida { inicio: number; somenteSeAusente: boolean }
type Intervalo = [inicio: number, fim: number];

/**
 * Espaço que fica no lugar do comentário nas DEFINIÇÕES. Distinto do espaço comum porque, no TeX,
 * o `%` no fim da linha anula a quebra: `\texttt{#1}%` não deixa nem espaço depois do comando.
 */
export const ESPACO_DE_COMENTARIO = '\u2003';

/**
 * As quebras do corpo de uma definição como o TeX as lê: depois de `%`, nada; quebra simples, um
 * espaço; linha em branco, parágrafo. Sem isso, juntar os pedaços de um condicional criava
 * linhas em branco, e a chamada da macro partia a frase em dois parágrafos.
 */
export function quebrasDoCorpo(corpo: string): string {
  return corpo
    .replace(/(\\[A-Za-z@]+)?\u2003+\r?\n[^\S\n]*(\n?)/gu, (_, comando: string | undefined, vazia: string) =>
      (comando ?? '') + (vazia ? '\n\n' : comando ? ' ' : ''))
    .replace(/\u2003/gu, ' ')
    .replace(/[^\S\n]*\n\s*/gu, (quebra) => (quebra.split('\n').length > 2 ? '\n\n' : ' '));
}

const DEFINICAO = /\\((?:new|renew|provide)commandx?|(?:New|Renew|Provide|Declare)DocumentCommand|DeclareRobustCommand|DeclareMathOperator|g?def)(\*?)(?![A-Za-z])/gu;

/** Nome da macro, escrito como `{\nome}` ou `\nome`. */
function lerNome(texto: string, inicio: number): { nome: string; fim: number } | null {
  const grupo = lerGrupo(texto, inicio);
  if (grupo) return { nome: grupo.conteudo.trim().replace(/^\\/u, ''), fim: grupo.fim };
  const direto = /^\\([A-Za-z@]+)/u.exec(texto.slice(inicio, inicio + 64));
  return direto && { nome: direto[1], fim: inicio + direto[0].length };
}

function obrigatorios(total: number): Parametro[] {
  return Array.from({ length: total }, () => ({ tipo: 'm' }));
}

// xargs permite um padrão diferente em cada posição, inclusive depois de um argumento obrigatório.
function aplicarPadroes(parametros: Parametro[], lista: string): boolean {
  let pos = 0;
  while (pos < lista.length) {
    const chave = /^\s*([1-9])\s*=\s*/u.exec(lista.slice(pos));
    if (!chave || Number(chave[1]) > parametros.length) return false;
    pos += chave[0].length;
    const grupo = lerGrupo(lista, pos);
    const virgula = lista.indexOf(',', pos);
    const fim = virgula < 0 ? lista.length : virgula;
    parametros[Number(chave[1]) - 1] = { tipo: 'o', padrao: grupo?.conteudo ?? lista.slice(pos, fim).trim() };
    pos = grupo ? pularEspacos(lista, grupo.fim) : fim;
    if (pos < lista.length && lista[pos] !== ',') return false;
    pos++;
  }
  return true;
}

function lerNewcommand(texto: string, nome: string, inicio: number, xargs: boolean): MacroLida | null {
  let fim = pularEspacos(texto, inicio);
  const grupoQuantidade = lerGrupo(texto, fim, '[', ']');
  const total = grupoQuantidade?.conteudo.trim() ?? '0';
  if (!/^\d$/u.test(total)) return null;
  const parametros = obrigatorios(Number(total));
  if (grupoQuantidade) fim = pularEspacos(texto, grupoQuantidade.fim);
  const padrao = parametros.length ? lerGrupo(texto, fim, '[', ']') : null;
  if (padrao) {
    if (!xargs) parametros[0] = { tipo: 'o', padrao: padrao.conteudo };
    else if (!aplicarPadroes(parametros, padrao.conteudo)) return null;
    fim = pularEspacos(texto, padrao.fim);
  }
  const corpo = lerGrupo(texto, fim);
  return corpo && { nome, macro: { parametros, corpo: corpo.conteudo }, fim: corpo.fim };
}

/** Assinaturas textuais de xparse. Não consumir parcialmente uma assinatura desconhecida. */
function lerDocumentCommand(texto: string, nome: string, inicio: number): MacroLida | null {
  const assinatura = lerGrupo(texto, pularEspacos(texto, inicio));
  if (!assinatura) return null;
  const parametros: Parametro[] = [];
  const spec = assinatura.conteudo;
  for (let pos = 0; pos < spec.length; pos++) {
    const tipo = spec[pos];
    if (/\s/u.test(tipo) || tipo === '+') continue;
    if (parametros.length >= 9) return null;
    if (tipo === 'm' || tipo === 'o' || tipo === 's') parametros.push({ tipo });
    else if (tipo === 'O') {
      const grupo = lerGrupo(spec, pularEspacos(spec, pos + 1));
      if (!grupo) return null;
      parametros.push({ tipo: 'o', padrao: grupo.conteudo });
      pos = grupo.fim - 1;
    } else return null;
  }
  const corpo = lerGrupo(texto, pularEspacos(texto, assinatura.fim));
  return corpo && { nome, macro: { parametros, corpo: corpo.conteudo }, fim: corpo.fim };
}

/** `\def\nome#1#2{corpo}`: só parâmetros simples, sem delimitadores. */
function lerDef(texto: string, nome: string, inicio: number): MacroLida | null {
  inicio = pularEspacos(texto, inicio);
  const parametros = /^(?:#\d)*/u.exec(texto.slice(inicio, inicio + 32))![0];
  if (!'#1#2#3#4#5#6#7#8#9'.startsWith(parametros)) return null;
  const corpo = lerGrupo(texto, pularEspacos(texto, inicio + parametros.length));
  return corpo && { nome, macro: { parametros: obrigatorios(parametros.length / 2), corpo: corpo.conteudo }, fim: corpo.fim };
}

function lerOperador(texto: string, nome: string, inicio: number, estrela: string): MacroLida | null {
  const corpo = lerGrupo(texto, pularEspacos(texto, inicio));
  return corpo && { nome, macro: { parametros: [], corpo: `\\operatorname${estrela}{${corpo.conteudo}}` }, fim: corpo.fim };
}

/**
 * Comandos que fazem do corpo da macro uma IMPLEMENTAÇÃO, e não um texto: atribuições e
 * olhadas à frente do TeX. Expandir `\cite` do abntcite.sty
 * (`\let\@cite\ABCI@cite\@ifnextchar[{…}{…}`) punha esse código no lugar de cada citação.
 */
const PRIMITIVA = /\\(?:let|futurelet|[gex]?def|global|long|csname|expandafter|noexpand|begingroup|endgroup)(?![A-Za-z@])/u;

// Não escolher um ramo de condicional TeX sem interpretar a semântica do pacote,
// exceto `\ifstrequal{a}{b}{sim}{nao}` (etoolbox), que é comparação pura de strings.
const CONDICIONAL = /\\(?:(?!ifstrequal(?![A-Za-z@]))if[A-Za-z@]*|else|fi)(?![A-Za-z@])/u;

/** Traduz apenas comparações de parâmetros cujos dois ramos conhecemos. */
function normalizarTestes(corpo: string): string {
  return corpo.replace(/\\ifthenelse\s*\{\s*\\isempty\s*\{(#[1-9])\}\s*\}/gu, '\\ifstrequal{$1}{}')
    .replace(/\\If(Boolean|NoValue|Value)TF\s*(?:\{(#[1-9])\}|(#[1-9]))/gu,
      (_, tipo: string, grupo: string, direto: string) => {
        const parametro = grupo || direto;
        if (tipo === 'Boolean') return '\\ifstrequal{' + parametro + '}{\\BooleanTrue}';
        return (tipo === 'Value' ? '\\mtIfDifferent' : '\\ifstrequal') + '{' + parametro + '}{-NoValue-}';
      });
}

function listarDefinicoes(texto: string): Definicao[] {
  const definicoes: Definicao[] = [];
  const definicao = new RegExp(DEFINICAO);
  for (let achado = definicao.exec(texto); achado; achado = definicao.exec(texto)) {
    const [, comando, estrela] = achado;
    const alvo = lerNome(texto, pularEspacos(texto, definicao.lastIndex));
    if (!alvo) continue;
    let lida: MacroLida | null;
    if (comando === 'def' || comando === 'gdef') lida = lerDef(texto, alvo.nome, alvo.fim);
    else if (comando === 'DeclareMathOperator') lida = lerOperador(texto, alvo.nome, alvo.fim, estrela);
    else if (comando.endsWith('DocumentCommand')) lida = lerDocumentCommand(texto, alvo.nome, alvo.fim);
    else lida = lerNewcommand(texto, alvo.nome, alvo.fim, comando.endsWith('commandx'));
    if (!lida) continue;
    lida.macro.corpo = normalizarTestes(quebrasDoCorpo(lida.macro.corpo));
    definicoes.push({ ...lida, inicio: achado.index, somenteSeAusente: /^provide/iu.test(comando) });
    definicao.lastIndex = lida.fim;
  }
  return definicoes;
}

/**
 * Definições feitas no CORPO (`\newcommand{\perfil}[3]{\begin{figure}…}` no alto de um
 * capítulo). Só as que valem para o documento todo: definidas uma vez e sem
 * correspondente no preâmbulo. A redefinida no meio do texto depende da posição, e fica como está.
 */
function definicoesDoCorpo(corpo: string, doPreambulo: Definicao[]): Definicao[] {
  const todas = listarDefinicoes(corpo);
  if (!todas.length) return [];
  const vezes = new Map<string, number>();
  for (const { nome } of [...doPreambulo, ...todas]) vezes.set(nome, (vezes.get(nome) ?? 0) + 1);
  const literais = intervalosLiterais(corpo);
  let literal = 0;
  return todas.filter(({ nome, inicio }) => {
    if (vezes.get(nome) !== 1) return false;
    while (literal < literais.length && literais[literal][1] <= inicio) literal++;
    return !(literal < literais.length && literais[literal][0] <= inicio);
  });
}

/** As macros que são texto. Comando interno (`\x@y`) só passa quando também é uma delas. */
function macrosDeTexto(definicoes: Definicao[]): Map<string, Macro> {
  const macros = new Map<string, Macro>();
  for (const { nome, macro, somenteSeAusente } of definicoes) {
    if (!somenteSeAusente || !macros.has(nome)) macros.set(nome, macro);
  }
  for (const [nome, { corpo }] of macros) {
    if (CONDICIONAL.test(corpo) || PRIMITIVA.test(corpo)) macros.delete(nome);
  }
  for (let mudou = true; mudou;) {
    mudou = false;
    for (const [nome, { corpo }] of macros) {
      const internos = corpo.match(/\\[A-Za-z]*@[A-Za-z@]*/gu) ?? [];
      if (internos.every((interno) => macros.has(interno.slice(1)))) continue;
      macros.delete(nome);
      mudou = true;
    }
  }
  return macros;
}

/** Trechos em que uma macro TeX não expande: código literal e comandos verbatim inline. */
export function intervalosLiterais(texto: string): Intervalo[] {
  const intervalos: Intervalo[] = [];
  if (texto.includes('\\begin')) {
    const ambientes = /\\begin\s*\{(verbatim\*?|Verbatim|lstlisting|minted)\}/gu;
    for (const abertura of texto.matchAll(ambientes)) {
      const fimDe = new RegExp(`\\\\end\\s*\\{${abertura[1]}\\}`, 'gu');
      fimDe.lastIndex = abertura.index + abertura[0].length;
      const fim = fimDe.exec(texto);
      intervalos.push([
        abertura.index,
        fim ? fim.index + fim[0].length : texto.length,
      ]);
    }
  }
  const temInline = texto.includes('\\verb') || texto.includes('\\Verb') || texto.includes('\\lstinline') || texto.includes('\\mintinline');
  if (temInline) {
    const dentroDeAmbiente = (indice: number): boolean =>
      intervalos.some(([inicio, fim]) => indice >= inicio && indice < fim);
    const inline = [
      /\\[vV]erb\*?([^\s])[\s\S]*?\1/gu,
      /\\lstinline\*?(?:\[[^\]\n]*\])?([^\s])[\s\S]*?\1/gu,
      /\\mintinline\*?(?:\[[^\]\n]*\])?\s*\{[^{}]*\}\s*([^\s])[\s\S]*?\1/gu,
    ];
    for (const padrao of inline) {
      for (const trecho of texto.matchAll(padrao)) {
        if (!dentroDeAmbiente(trecho.index)) intervalos.push([trecho.index, trecho.index + trecho[0].length]);
      }
    }
  }
  return intervalos.sort((a, b) => a[0] - b[0]);
}

/** Argumentos de uma chamada da macro; `null` quando faltam argumentos. */
function lerChamada(texto: string, inicio: number, macro: Macro): { argumentos: string[]; fim: number } | null {
  const argumentos: string[] = [];
  let fim = inicio;
  for (const parametro of macro.parametros) {
    const pos = pularEspacos(texto, fim);
    if (parametro.tipo === 's') {
      const estrela = texto[pos] === '*';
      argumentos.push(estrela ? '\\BooleanTrue' : '\\BooleanFalse');
      if (estrela) fim = pos + 1;
      continue;
    }
    if (parametro.tipo === 'o') {
      const opcional = lerGrupo(texto, pos, '[', ']');
      if (!opcional && texto[pos] === '[') return null;
      argumentos.push(opcional?.conteudo ?? parametro.padrao ?? '-NoValue-');
      if (opcional) fim = opcional.fim;
      continue;
    }
    const grupo = lerGrupo(texto, pos);
    if (!grupo) return null;
    argumentos.push(grupo.conteudo);
    fim = grupo.fim;
  }
  return { argumentos, fim };
}

export interface TextoComMapa {
  texto: string;
  /** Para cada caractere de `texto`, a posição equivalente no original; `null` = identidade. */
  mapa: Int32Array | null;
}

export interface PreparacaoDeMacros {
  /** Texto de entrada sem as definições únicas do corpo que a expansão removeria. */
  readonly textoBase: string;
  /** Macros de texto, na ordem em que seriam expandidas. */
  readonly macros: ReadonlyMap<string, Macro>;
  /** Uma varredura das chamadas de todas as macros da tabela (ou `null` sem macros). */
  readonly regex: RegExp | null;
  /** Falso só quando a expansão original devolveria o texto intacto e sem mapa. */
  readonly precisaExpandir: boolean;
  /** Definições removidas de `textoBase`, em posições do texto de entrada. */
  readonly definicoesRemovidas: readonly Intervalo[];
}

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function compilarRegexDeNomes(nomes: Iterable<string>): RegExp | null {
  const lista = [...new Set(nomes)].filter(Boolean).sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0));
  if (!lista.length) return null;
  return new RegExp(`\\\\(?:${lista.map(escaparRegex).join('|')})(?![A-Za-z@])`, 'gu');
}

/** Separa a coleta das definições da expansão; a tabela pode ser reutilizada para vários trechos. */
export function prepararMacros(texto: string, preambulo: string): PreparacaoDeMacros {
  const doPreambulo = listarDefinicoes(preambulo);
  const doCorpo = definicoesDoCorpo(texto, doPreambulo);
  const macros = macrosDeTexto([...doPreambulo, ...doCorpo]);
  const precisaExpandir = !(macros.size === 0 && doCorpo.length === 0 && !texto.includes('\\ifstrequal'));
  let textoBase = texto;
  if (doCorpo.length) {
    const partes: string[] = [];
    let cursor = 0;
    for (const { inicio, fim } of doCorpo) {
      partes.push(texto.slice(cursor, inicio));
      cursor = fim;
    }
    partes.push(texto.slice(cursor));
    textoBase = partes.join('');
  }
  return {
    textoBase,
    macros,
    regex: compilarRegexDeNomes(macros.keys()),
    precisaExpandir,
    definicoesRemovidas: doCorpo.map(({ inicio, fim }): Intervalo => [inicio, fim]),
  };
}

function construirMapaBase(texto: string, definicoes: readonly Intervalo[]): Int32Array {
  let tamanho = texto.length;
  for (const [inicio, fim] of definicoes) tamanho -= fim - inicio;
  const mapa = new Int32Array(tamanho);
  let destino = 0;
  let cursor = 0;
  for (const [inicio, fim] of definicoes) {
    for (let i = cursor; i < inicio; i++) mapa[destino++] = i;
    cursor = fim;
  }
  for (let i = cursor; i < texto.length; i++) mapa[destino++] = i;
  return mapa;
}

function substituirParametros(corpo: string, argumentos: string[]): string {
  return corpo.replace(/(\\[A-Za-z@]+)?#(\d)/gu, (trecho, comando: string | undefined, n: string) => {
    const argumento = argumentos[Number(n) - 1] ?? '';
    // TeX já separou os tokens de \prefixo#1 antes de substituir o parâmetro.
    const separador = comando && /^[A-Za-z@]/u.test(argumento) ? '{}' : '';
    return (comando ?? '') + separador + argumento;
  });
}

type SegmentoMapa =
  | { tipo: 'copia'; inicio: number; fim: number }
  | { tipo: 'gerado'; posicao: number; tamanho: number };

function montarMapa(segmentos: SegmentoMapa[], mapa: Int32Array, tamanho: number): Int32Array {
  const novo = new Int32Array(tamanho);
  let destino = 0;
  for (const segmento of segmentos) {
    if (segmento.tipo === 'copia') {
      const quantidade = segmento.fim - segmento.inicio;
      if (!quantidade) continue;
      novo.set(mapa.subarray(segmento.inicio, segmento.fim), destino);
      destino += quantidade;
    } else if (segmento.tamanho) {
      novo.fill(segmento.posicao, destino, destino + segmento.tamanho);
      destino += segmento.tamanho;
    }
  }
  return novo;
}

/** Expande as chamadas dentro de um trecho já produzido por uma macro, sem repetir a varredura do texto inteiro. */
function expandirTrecho(texto: string, preparacao: PreparacaoDeMacros, visitados: Set<string>): string {
  const regex = preparacao.regex;
  if (!regex || !texto.includes('\\')) return texto;
  const literais = intervalosLiterais(texto);
  const partes: string[] = [];
  let cursor = 0;
  let literal = 0;
  let total = texto.length;
  for (const achado of texto.matchAll(regex)) {
    if (achado.index < cursor) continue;
    while (literal < literais.length && literais[literal][1] <= achado.index) literal++;
    if (literal < literais.length && literais[literal][0] <= achado.index) continue;
    const nome = achado[0].slice(1);
    if (visitados.has(nome)) continue;
    const macro = preparacao.macros.get(nome);
    if (!macro) continue;
    const chamada = lerChamada(texto, achado.index + achado[0].length, macro);
    if (!chamada) continue;
    const corpo = substituirParametros(macro.corpo, chamada.argumentos);
    visitados.add(nome);
    const expandido = expandirTrecho(corpo, preparacao, visitados);
    visitados.delete(nome);
    partes.push(texto.slice(cursor, achado.index), expandido);
    total += expandido.length - (chamada.fim - achado.index);
    if (total > LIMITE_TEXTO_EXPANDIDO) throw new Error(ERRO_LIMITE);
    cursor = chamada.fim;
  }
  if (!cursor) return texto;
  partes.push(texto.slice(cursor));
  return partes.join('');
}

/** Uma passada de macros: uma varredura única dos nomes da tabela, em vez de uma por macro. */
function expandirMacrosPassada(
  texto: string, mapa: Int32Array | null, preparacao: PreparacaoDeMacros, comMapa: boolean,
): TextoComMapa | null {
  const regex = preparacao.regex;
  if (!regex || !texto.includes('\\')) return null;
  const literais = intervalosLiterais(texto);
  const partes: string[] = [];
  const segmentos: SegmentoMapa[] | null = comMapa ? [] : null;
  let cursor = 0;
  let literal = 0;
  let total = 0;
  const copiarAte = (fim: number): void => {
    if (fim <= cursor) return;
    partes.push(texto.slice(cursor, fim));
    if (segmentos) segmentos.push({ tipo: 'copia', inicio: cursor, fim });
    total += fim - cursor;
  };
  for (const achado of texto.matchAll(regex)) {
    if (achado.index < cursor) continue;
    while (literal < literais.length && literais[literal][1] <= achado.index) literal++;
    if (literal < literais.length && literais[literal][0] <= achado.index) continue;
    const nome = achado[0].slice(1);
    const macro = preparacao.macros.get(nome);
    if (!macro) continue;
    const chamada = lerChamada(texto, achado.index + achado[0].length, macro);
    if (!chamada) continue;
    const corpo = substituirParametros(macro.corpo, chamada.argumentos);
    const expandido = expandirTrecho(corpo, preparacao, new Set([nome]));
    copiarAte(achado.index);
    partes.push(expandido);
    total += expandido.length;
    if (total > LIMITE_TEXTO_EXPANDIDO) throw new Error(ERRO_LIMITE);
    if (segmentos) {
      if (expandido.length) segmentos.push({ tipo: 'gerado', posicao: mapa ? mapa[achado.index] : achado.index, tamanho: expandido.length });
    }
    cursor = chamada.fim;
  }
  if (!cursor) return null;
  copiarAte(texto.length);
  if (total > LIMITE_TEXTO_EXPANDIDO) throw new Error(ERRO_LIMITE);
  const novoTexto = partes.join('');
  return {
    texto: novoTexto,
    mapa: comMapa && segmentos ? montarMapa(segmentos, mapa!, novoTexto.length) : null,
  };
}

/** Avalia `\ifstrequal{a}{b}{sim}{nao}` (etoolbox) fora de trechos literais, numa varredura. */
function expandirCondicionalPassada(texto: string, mapa: Int32Array | null, comMapa: boolean): TextoComMapa | null {
  if (!texto.includes('\\ifstrequal') && !texto.includes('\\mtIfDifferent')) return null;
  const literais = intervalosLiterais(texto);
  const padrao = /\\(ifstrequal|mtIfDifferent)(?![A-Za-z@])/gu;
  const partes: string[] = [];
  const segmentos: SegmentoMapa[] | null = comMapa ? [] : null;
  let cursor = 0;
  let literal = 0;
  const copiarAte = (fim: number): void => {
    if (fim <= cursor) return;
    partes.push(texto.slice(cursor, fim));
    if (segmentos) segmentos.push({ tipo: 'copia', inicio: cursor, fim });
  };
  for (const achado of texto.matchAll(padrao)) {
    if (achado.index < cursor) continue;
    while (literal < literais.length && literais[literal][1] <= achado.index) literal++;
    if (literal < literais.length && literais[literal][0] <= achado.index) continue;
    let pos = achado.index + achado[0].length;
    const args: string[] = [];
    for (let k = 0; k < 4; k++) {
      const g = lerGrupo(texto, pularEspacos(texto, pos));
      if (!g) break;
      args.push(g.conteudo);
      pos = g.fim;
    }
    if (args.length !== 4) continue;
    const iguais = args[0] === args[1];
    const escolhido = iguais === (achado[1] === 'ifstrequal') ? args[2] : args[3];
    copiarAte(achado.index);
    partes.push(escolhido);
    if (segmentos && escolhido.length) {
      segmentos.push({ tipo: 'gerado', posicao: mapa ? mapa[achado.index] : achado.index, tamanho: escolhido.length });
    }
    cursor = pos;
  }
  if (!cursor) return null;
  copiarAte(texto.length);
  const novoTexto = partes.join('');
  return {
    texto: novoTexto,
    mapa: comMapa && segmentos ? montarMapa(segmentos, mapa!, novoTexto.length) : null,
  };
}

function expandirPreparado(
  preparacao: PreparacaoDeMacros, textoInicial: string, mapaInicial: Int32Array | null, comMapa: boolean,
): TextoComMapa {
  let atual = textoInicial;
  let mapa = comMapa ? mapaInicial : null;
  for (let passada = 0; passada < PASSADAS_DE_MACROS; passada++) {
    let mudou = false;
    const macros = expandirMacrosPassada(atual, mapa, preparacao, comMapa);
    if (macros) { atual = macros.texto; mapa = macros.mapa; mudou = true; }
    const cond = expandirCondicionalPassada(atual, mapa, comMapa);
    if (cond) { atual = cond.texto; mapa = cond.mapa; mudou = true; }
    if (!mudou) break;
  }
  return { texto: atual, mapa: comMapa ? mapa : null };
}

/** Expande as macros de texto do preâmbulo e do próprio corpo, mantendo o mapa de posições. */
export function expandirMacros(texto: string, preambulo: string): TextoComMapa {
  const preparacao = prepararMacros(texto, preambulo);
  if (!preparacao.precisaExpandir) return { texto, mapa: null };
  const mapaBase = construirMapaBase(texto, preparacao.definicoesRemovidas);
  return expandirPreparado(preparacao, preparacao.textoBase, mapaBase, true);
}

function macrosQueProduzem(preparacao: PreparacaoDeMacros, alvo: RegExp): Set<string> {
  const relevantes = new Set<string>();
  for (const [nome, macro] of preparacao.macros) {
    if (alvo.test(macro.corpo)) relevantes.add(nome);
  }
  if (!preparacao.regex) return relevantes;
  for (let mudou = true; mudou;) {
    mudou = false;
    for (const [nome, macro] of preparacao.macros) {
      if (relevantes.has(nome)) continue;
      for (const achado of macro.corpo.matchAll(preparacao.regex)) {
        if (relevantes.has(achado[0].slice(1))) { relevantes.add(nome); mudou = true; break; }
      }
    }
  }
  return relevantes;
}

/**
 * Expande só os trechos que podem conter um dos comandos pedidos, preservando a ordem em que
 * apareceriam no texto totalmente expandido. Serve para ler metadados sem expandir o documento
 * inteiro. Comandos gerados por macros (`\newcommand{\capa}{\title{…}}`) também são encontrados.
 */
export function expandirTrechosComComandos(preparacao: PreparacaoDeMacros, comandos: readonly string[]): string {
  const nomes = comandos.filter(Boolean);
  if (!nomes.length) return '';
  const alvos = new Set(nomes);
  const alvo = new RegExp(`\\\\(?:${nomes.map(escaparRegex).join('|')})(?![A-Za-z@])`, 'u');
  const texto = preparacao.textoBase;
  const relevantes = macrosQueProduzem(preparacao, alvo);
  if (!alvo.test(texto) && !relevantes.size) return '';
  const literais = intervalosLiterais(texto);
  const partes: string[] = [];
  const nomeDeComando = /\\[A-Za-z@]+/uy;
  let i = 0;
  let literal = 0;
  const estaEmLiteral = (posicao: number): boolean => {
    while (literal < literais.length && literais[literal][1] <= posicao) literal++;
    return literal < literais.length && literais[literal][0] <= posicao && posicao < literais[literal][1];
  };
  const argumentosComAlvo = (argumentos: readonly string[]): boolean => argumentos.some((argumento) => {
    if (alvo.test(argumento)) return true;
    if (!relevantes.size || !preparacao.regex) return false;
    for (const achado of argumento.matchAll(preparacao.regex)) {
      if (relevantes.has(achado[0].slice(1))) return true;
    }
    return false;
  });
  const comandoDireto = (nome: string, inicio: number, fimNome: number, expandir: boolean): number => {
    let pos = pularEspacos(texto, fimNome);
    if (texto[pos] === '[') {
      const fecha = texto.indexOf(']', pos + 1);
      if (fecha >= 0) pos = pularEspacos(texto, fecha + 1);
    }
    for (;;) {
      const grupo = lerGrupo(texto, pos);
      if (!grupo) break;
      pos = grupo.fim;
    }
    const bruto = texto.slice(inicio, pos);
    partes.push(expandir ? expandirPreparado(preparacao, bruto, null, false).texto : bruto);
    return pos;
  };
  while (i < texto.length) {
    if (texto[i] !== '\\') { i++; continue; }
    const duranteLiteral = estaEmLiteral(i);
    nomeDeComando.lastIndex = i;
    const achado = nomeDeComando.exec(texto);
    if (!achado) { i++; continue; }
    const nome = achado[0].slice(1);
    const fimNome = nomeDeComando.lastIndex;
    if (duranteLiteral) {
      if (alvos.has(nome)) i = Math.max(comandoDireto(nome, i, fimNome, false), i + 1);
      else i = fimNome;
      continue;
    }
    const macro = preparacao.macros.get(nome);
    if (macro) {
      const chamada = lerChamada(texto, fimNome, macro);
      if (chamada) {
        if (relevantes.has(nome) || argumentosComAlvo(chamada.argumentos)) {
          const expandido = expandirPreparado(preparacao, texto.slice(i, chamada.fim), null, false).texto;
          if (alvo.test(expandido)) partes.push(expandido);
        }
        i = chamada.fim;
        continue;
      }
      if (!alvos.has(nome)) { i = fimNome; continue; }
    }
    if (alvos.has(nome)) {
      i = Math.max(comandoDireto(nome, i, fimNome, true), i + 1);
      continue;
    }
    i = fimNome;
  }
  return partes.join('');
}
