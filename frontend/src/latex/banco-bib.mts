/** Leitura de um arquivo `.bib` inteiro: entradas, macros `@string` e campos do biblatex. */
import { analisarBibTeX } from '../bibtex.mts';

export interface EntradaDoBanco { bibtex: string; linha: number }
export interface BancoBib {
  entradas: EntradaDoBanco[];
  /** Entradas que não fecham: não dá para saber onde terminam. */
  incompletas: EntradaDoBanco[];
}

const ABERTURA = /@([a-z]+)\s*([({])/giu;

/** Meses que todo estilo BibTeX define; só precisam de valor quando entram numa concatenação. */
const MESES: ReadonlyArray<[string, string]> = [
  ['jan', 'jan.'], ['feb', 'fev.'], ['mar', 'mar.'], ['apr', 'abr.'], ['may', 'maio'], ['jun', 'jun.'],
  ['jul', 'jul.'], ['aug', 'ago.'], ['sep', 'set.'], ['oct', 'out.'], ['nov', 'nov.'], ['dec', 'dez.'],
];

/** Nome do campo no biblatex → nome que os estilos BibTeX leem. */
const CAMPOS_BIBLATEX: ReadonlyArray<[string, string]> = [
  ['journaltitle', 'journal'], ['location', 'address'], ['institution', 'school'],
];

/** Posição logo depois do delimitador que fecha o aberto em `abre`; -1 quando ele não fecha. */
function fimDoGrupo(texto: string, abre: number): number {
  const fecha = texto[abre] === '{' ? '}' : ')';
  let chaves = 0;
  let aspas = false;
  for (let i = abre + 1; i < texto.length; i++) {
    const c = texto[i];
    if (c === '\\') { i++; continue; }
    if (fecha === ')' && c === '"' && chaves === 0) aspas = !aspas;
    if (aspas) continue;
    if (c === fecha && chaves === 0) return i + 1;
    if (c === '{') chaves++;
    else if (c === '}') chaves--;
  }
  return -1;
}

/** Posição logo depois das aspas que fecham; aspas dentro de chaves não contam. */
function fimDasAspas(texto: string, abre: number): number {
  let chaves = 0;
  for (let i = abre + 1; i < texto.length; i++) {
    if (texto[i] === '\\') i++;
    else if (texto[i] === '{') chaves++;
    else if (texto[i] === '}') chaves--;
    else if (texto[i] === '"' && chaves === 0) return i + 1;
  }
  return -1;
}

interface ValorDoCampo { partes: Array<{ texto: string; literal: boolean }>; fim: number }

/** Valor de um campo: textos e nomes de macro unidos por `#`. */
function lerValor(texto: string, inicio: number): ValorDoCampo | null {
  const partes: ValorDoCampo['partes'] = [];
  let i = inicio;
  for (;;) {
    while (/\s/u.test(texto[i] ?? '')) i++;
    const literal = texto[i] === '{' || texto[i] === '"';
    let fim: number;
    if (texto[i] === '{') fim = fimDoGrupo(texto, i);
    else if (texto[i] === '"') fim = fimDasAspas(texto, i);
    else fim = i + /^[^\s,#{}()"]*/u.exec(texto.slice(i, i + 256))![0].length;
    if (fim <= i) return null;
    partes.push({ texto: literal ? texto.slice(i + 1, fim - 1) : texto.slice(i, fim), literal });
    const uniao = /^\s*#/u.exec(texto.slice(fim, fim + 64));
    if (!uniao) return { partes, fim };
    i = fim + uniao[0].length;
  }
}

/** Valor sem macros; `null` quando não há o que expandir ou falta a definição de uma delas. */
function expandirValor({ partes }: ValorDoCampo, macros: ReadonlyMap<string, string>): string | null {
  if (partes.length === 1 && (partes[0].literal || !macros.has(partes[0].texto.toLowerCase()))) return null;
  const meses = new Map(MESES);
  const textos = partes.map(({ texto, literal }) => {
    const nome = texto.toLowerCase();
    return literal || /^\d+$/u.test(texto) ? texto : macros.get(nome) ?? meses.get(nome);
  });
  return textos.includes(undefined) ? null : textos.join('');
}

/** Troca as macros `@string` e as concatenações pelo texto; o resto da entrada fica como estava. */
function expandirEntrada(entrada: string, macros: ReadonlyMap<string, string>): string {
  const campo = /[\s,]*[\w-]+\s*=\s*/uy;
  campo.lastIndex = entrada.indexOf(',') + 1;
  if (!campo.lastIndex) return entrada;
  let saida = '';
  let copiado = 0;
  while (campo.test(entrada)) {
    const inicio = campo.lastIndex;
    const valor = lerValor(entrada, inicio);
    if (!valor) break;
    const expandido = expandirValor(valor, macros);
    if (expandido !== null) { saida += `${entrada.slice(copiado, inicio)}{${expandido}}`; copiado = valor.fim; }
    campo.lastIndex = valor.fim;
  }
  return saida + entrada.slice(copiado);
}

/** Acrescenta os campos clássicos que faltam numa entrada escrita para o biblatex. */
function completarCampos(entrada: string): string {
  const campos = analisarBibTeX(entrada)?.campos;
  if (!campos) return entrada;
  const novos = CAMPOS_BIBLATEX.filter(([origem, destino]) => campos[origem] && !campos[destino]
    && (destino !== 'school' || /^@(?:phd|masters)?thesis/iu.test(entrada)))
    .map(([origem, destino]) => `${destino} = {${campos[origem]}}`);
  const ano = /\d{4}/u.exec(campos.date ?? '')?.[0];
  if (ano && !campos.year) novos.push(`year = {${ano}}`);
  if (!novos.length) return entrada;
  return `${entrada.slice(0, -1).replace(/[\s,]+$/u, '')},\n  ${novos.join(',\n  ')}\n${entrada.slice(-1)}`;
}

/** Como no BibTeX, o que está fora de uma entrada `@tipo{…}` é comentário. */
export function lerBancoBib(texto: string): BancoBib {
  const banco: BancoBib = { entradas: [], incompletas: [] };
  const macros = new Map<string, string>();
  const abertura = new RegExp(ABERTURA);
  for (let achado = abertura.exec(texto); achado; achado = abertura.exec(texto)) {
    const tipo = achado[1].toLowerCase();
    const linhaAteAqui = texto.slice(texto.lastIndexOf('\n', achado.index) + 1, achado.index);
    if (linhaAteAqui.trimStart().startsWith('%')) continue;
    const abre = abertura.lastIndex - 1;
    const fim = fimDoGrupo(texto, abre);
    const linha = texto.slice(0, achado.index).split('\n').length;
    if (fim < 0) {
      // Retoma na próxima entrada em começo de linha, para não perder o resto do arquivo.
      const proxima = /\n[^\S\n]*@[a-z]+\s*[({]/iu.exec(texto.slice(abre));
      banco.incompletas.push({ bibtex: texto.slice(achado.index, proxima ? abre + proxima.index : undefined).trim(), linha });
      if (!proxima) break;
      abertura.lastIndex = abre + proxima.index;
      continue;
    }
    abertura.lastIndex = fim;
    if (tipo === 'string') {
      const macro = /^\s*([^\s=]+)\s*=/u.exec(texto.slice(abre + 1, fim));
      const valor = macro && lerValor(texto, abre + 1 + macro[0].length);
      if (macro && valor) macros.set(macro[1].toLowerCase(), expandirValor(valor, macros) ?? valor.partes[0].texto);
    } else if (tipo !== 'comment' && tipo !== 'preamble') {
      banco.entradas.push({ bibtex: completarCampos(expandirEntrada(texto.slice(achado.index, fim), macros)), linha });
    }
  }
  return banco;
}
