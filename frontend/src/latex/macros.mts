/** Expansão limitada de macros textuais (`\newcommand`, `\def` simples, `\DeclareMathOperator`). */
import { lerGrupo, pularEspacos } from './leitura.mts';

const LIMITE_TEXTO_EXPANDIDO = 5_000_000;
const PASSADAS_DE_MACROS = 8;

type Parametro = { tipo: 'm' | 's' } | { tipo: 'o'; padrao?: string };
interface Macro { parametros: Parametro[]; corpo: string }
interface MacroLida { nome: string; macro: Macro; fim: number }
interface Definicao extends MacroLida { inicio: number; somenteSeAusente: boolean }
type Intervalo = [inicio: number, fim: number];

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
    lida.macro.corpo = normalizarTestes(lida.macro.corpo);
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
  return todas.filter(({ nome, inicio }) => vezes.get(nome) === 1
    && !literais.some(([de, ate]) => inicio >= de && inicio < ate));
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
  const ambientes = /\\begin\s*\{(verbatim\*?|Verbatim|lstlisting|minted)\}/gu;
  for (const abertura of texto.matchAll(ambientes)) {
    const fim = new RegExp(`\\\\end\\s*\\{${abertura[1]}\\}`).exec(texto.slice(abertura.index + abertura[0].length));
    intervalos.push([
      abertura.index,
      fim ? abertura.index + abertura[0].length + fim.index + fim[0].length : texto.length,
    ]);
  }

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
  mapa: number[] | null;
}

/** Troca todas as chamadas de uma macro; `null` quando não há nenhuma. */
function expandirUma({ texto, mapa }: { texto: string; mapa: number[] }, nome: string, macro: Macro): { texto: string; mapa: number[] } | null {
  if (!texto.includes(`\\${nome}`)) return null;
  const literais = intervalosLiterais(texto);
  const padrao = new RegExp(`\\\\${nome.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?![A-Za-z@])`, 'gu');
  const partes: string[] = [];
  const mapaNovo: number[] = [];
  let cursor = 0;
  const copiarAte = (fim: number): void => {
    partes.push(texto.slice(cursor, fim));
    for (let i = cursor; i < fim; i++) mapaNovo.push(mapa[i]);
  };
  for (const achado of texto.matchAll(padrao)) {
    if (achado.index < cursor) continue;
    if (literais.some(([inicio, fim]) => achado.index >= inicio && achado.index < fim)) continue;
    const chamada = lerChamada(texto, achado.index + achado[0].length, macro);
    if (!chamada) continue;
    let tamanho = mapaNovo.length + achado.index - cursor + macro.corpo.length;
    const expandido = macro.corpo.replace(/(\\[A-Za-z@]+)?#(\d)/gu, (trecho, comando: string | undefined, n: string) => {
      const argumento = chamada.argumentos[Number(n) - 1] ?? '';
      // TeX já separou os tokens de \prefixo#1 antes de substituir o parâmetro.
      const separador = comando && /^[A-Za-z@]/u.test(argumento) ? '{}' : '';
      const valor = (comando ?? '') + separador + argumento;
      tamanho += valor.length - trecho.length;
      if (tamanho > LIMITE_TEXTO_EXPANDIDO) throw new Error('A expansão de macros excede o limite de 5 MB (macro recursiva?).');
      return valor;
    });
    if (tamanho > LIMITE_TEXTO_EXPANDIDO) throw new Error('A expansão de macros excede o limite de 5 MB (macro recursiva?).');
    copiarAte(achado.index);
    partes.push(expandido);
    for (let i = 0; i < expandido.length; i++) mapaNovo.push(mapa[achado.index]);
    cursor = chamada.fim;
  }
  if (!cursor) return null;
  copiarAte(texto.length);
  return { texto: partes.join(''), mapa: mapaNovo };
}

/** Avalia `\ifstrequal{a}{b}{sim}{nao}` (etoolbox) fora de trechos literais. */
function expandirIfstrequal({ texto, mapa }: { texto: string; mapa: number[] }): { texto: string; mapa: number[] } | null {
  if (!texto.includes('\\ifstrequal') && !texto.includes('\\mtIfDifferent')) return null;
  const literais = intervalosLiterais(texto);
  const padrao = /\\(ifstrequal|mtIfDifferent)(?![A-Za-z@])/gu;
  const partes: string[] = [];
  const mapaNovo: number[] = [];
  let cursor = 0;
  const copiarAte = (fim: number): void => {
    partes.push(texto.slice(cursor, fim));
    for (let i = cursor; i < fim; i++) mapaNovo.push(mapa[i]);
  };
  for (const achado of texto.matchAll(padrao)) {
    if (achado.index < cursor) continue;
    if (literais.some(([inicio, fim]) => achado.index >= inicio && achado.index < fim)) continue;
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
    for (let i = 0; i < escolhido.length; i++) mapaNovo.push(mapa[achado.index]);
    cursor = pos;
  }
  if (!cursor) return null;
  copiarAte(texto.length);
  return { texto: partes.join(''), mapa: mapaNovo };
}

/** Tira do texto as definições já lidas: o corpo delas não é conteúdo do documento. */
function semDefinicoes(texto: string, definicoes: Definicao[]): { texto: string; mapa: number[] } {
  const partes: string[] = [];
  const mapa: number[] = [];
  let cursor = 0;
  const copiarAte = (fim: number): void => {
    partes.push(texto.slice(cursor, fim));
    for (let i = cursor; i < fim; i++) mapa.push(i);
  };
  for (const { inicio, fim } of definicoes) {
    copiarAte(inicio);
    cursor = fim;
  }
  copiarAte(texto.length);
  return { texto: partes.join(''), mapa };
}

/** Expande as macros de texto do preâmbulo e do próprio corpo, mantendo o mapa de posições. */
export function expandirMacros(texto: string, preambulo: string): TextoComMapa {
  const doPreambulo = listarDefinicoes(preambulo);
  const doCorpo = definicoesDoCorpo(texto, doPreambulo);
  const macros = macrosDeTexto([...doPreambulo, ...doCorpo]);
  if (!macros.size && !doCorpo.length && !texto.includes('\\ifstrequal')) return { texto, mapa: null };
  let atual = semDefinicoes(texto, doCorpo);
  for (let passada = 0; passada < PASSADAS_DE_MACROS; passada++) {
    let mudou = false;
    for (const [nome, macro] of macros) {
      const expandido = expandirUma(atual, nome, macro);
      if (!expandido) continue;
      if (expandido.texto.length > LIMITE_TEXTO_EXPANDIDO) {
        throw new Error('A expansão de macros excede o limite de 5 MB (macro recursiva?).');
      }
      atual = expandido;
      mudou = true;
    }
    const cond = expandirIfstrequal(atual);
    if (cond) {
      atual = cond;
      mudou = true;
    }
    if (!mudou) break;
  }
  return atual;
}
