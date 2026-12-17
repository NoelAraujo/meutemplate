/**
 * Marcação inline do editor (`**negrito**`, `*itálico*`, crase…), a partir do texto do LaTeX.
 *
 * O editor não tem escape para os próprios delimitadores. Por isso o caractere literal que
 * seria lido como marca viaja como um código de uso privado e só vira texto em
 * `finalizarMarcacao`, quando já se sabe se ele colidiria com alguma marca.
 */
const ASTERISCO = '';
const SUBLINHA = '';
const IGUAL = '';
const CIFRAO = '';
const TIL = '';
const CHAVE = '';

const LITERAIS: Record<string, string> = {
  '*': ASTERISCO, _: SUBLINHA, '=': IGUAL, $: CIFRAO, '~': TIL, '{': CHAVE, '`': '‘',
};

/** Texto que deve aparecer exatamente como está, sem virar marca do editor. */
export const textoLiteral = (texto: string): string => texto.replace(/[*_=$~{`]/gu, (c) => LITERAIS[c]);

/** Prosa do LaTeX: aspas, travessões e espaço inseparável viram os caracteres equivalentes. */
export function textoDeProsa(texto: string): string {
  return textoLiteral(texto
    .replaceAll('~', ' ').replaceAll('---', '—').replaceAll('--', '–')
    .replaceAll('``', '“').replaceAll("''", '”'));
}

const contar = (texto: string, caractere: string): number => texto.split(caractere).length - 1;

/** Caractere isolado fica como texto; com outro igual no mesmo campo, vira matemática para não formar par. */
function resolver(texto: string, codigo: string, caractere: string, equivalente: string): string {
  const sozinho = contar(texto, codigo) === 1 && !texto.includes(caractere);
  return texto.replaceAll(codigo, sozinho ? caractere : equivalente);
}

/** Último passo de um campo: troca os códigos dos caracteres literais pelo texto do editor. */
export function finalizarMarcacao(texto: string): string {
  let saida = resolver(texto, ASTERISCO, '*', '$\\ast$');
  saida = saida
    .replace(new RegExp(`${SUBLINHA}{2,}`, 'gu'), (trecho) => `$${'\\_'.repeat(trecho.length)}$`)
    .replace(new RegExp(`${IGUAL}{2,}`, 'gu'), (trecho) => `$${'{=}'.repeat(trecho.length)}$`)
    .replace(new RegExp(`${CHAVE}{2,}`, 'gu'), (trecho) => '{ '.repeat(trecho.length).trim())
    .replaceAll(TIL, '$\\sim$')
    .replaceAll(SUBLINHA, '_').replaceAll(IGUAL, '=').replaceAll(CHAVE, '{');
  saida = resolver(saida, CIFRAO, '$', '$\\text{\\textdollar}$');
  return saida.replace(/\s+/gu, ' ').trim();
}

/** Matemática em linha. Cifrão, linha em branco e `\ensuremath` internos quebrariam o `$…$`. */
export function matematicaInline(latex: string): string {
  const limpo = latex
    .replaceAll('\\$', '\\text{\\textdollar}').replace(/\$([^$]*)\$/gu, '\\($1\\)')
    .replace(/\\ensuremath(?![A-Za-z])/gu, '').replace(/\s+/gu, ' ').trim();
  return limpo ? `$${limpo}$` : '';
}

// ---------------------------------------------------------------------------
// Marcas
// ---------------------------------------------------------------------------

type Parte = { tipo: 'simples' | 'negrito' | 'nota'; texto: string };

const NOTA = '\\footnote{';

function fimDaNota(texto: string, inicio: number): number {
  let profundidade = 0;
  for (let i = inicio + NOTA.length - 1; i < texto.length; i++) {
    if (texto[i] === '{') profundidade++;
    else if (texto[i] === '}' && --profundidade === 0) return i + 1;
  }
  return texto.length;
}

/** Separa o que já tem marca própria; envolver tudo de uma vez cruzaria os delimitadores. */
function dividirPartes(texto: string): Parte[] {
  const partes: Parte[] = [];
  const inicioDeParte = /\\footnote\{|\*\*/gu;
  let cursor = 0;
  for (let achado = inicioDeParte.exec(texto); achado; achado = inicioDeParte.exec(texto)) {
    partes.push({ tipo: 'simples', texto: texto.slice(cursor, achado.index) });
    if (achado[0] === NOTA) {
      cursor = fimDaNota(texto, achado.index);
      partes.push({ tipo: 'nota', texto: texto.slice(achado.index, cursor) });
    } else {
      let fim = texto.indexOf('**', achado.index + 2);
      if (fim < 0) { cursor = achado.index; break; }
      while (texto[fim + 2] === '*') fim++;
      partes.push({ tipo: 'negrito', texto: texto.slice(achado.index + 2, fim) });
      cursor = fim + 2;
    }
    inicioDeParte.lastIndex = cursor;
  }
  partes.push({ tipo: 'simples', texto: texto.slice(cursor) });
  return partes.filter((parte) => parte.texto);
}

/** Envolve o miolo, deixando os espaços das pontas do lado de fora. */
function envolver(texto: string, delimitador: string): string {
  const [, antes, miolo, depois] = /^(\s*)([\s\S]*?)(\s*)$/u.exec(texto)!;
  return miolo ? `${antes}${delimitador}${miolo}${delimitador}${depois}` : texto;
}

/** `*` dentro de `$…$` fecharia o itálico. */
const protegerMatematica = (texto: string): string =>
  texto.replace(/\$[^$]*\$/gu, (formula) => formula.replaceAll('*', '\\ast '));

const semItalico = (texto: string): string => texto.replaceAll('*', '');

export function italico(texto: string): string {
  return dividirPartes(protegerMatematica(texto)).map((parte) => {
    if (parte.tipo === 'nota') return parte.texto;
    const inclinado = envolver(semItalico(parte.texto), '*');
    return parte.tipo === 'negrito' ? envolver(inclinado, '**') : inclinado;
  }).join('');
}

export function negrito(texto: string): string {
  return dividirPartes(protegerMatematica(texto))
    .map((parte) => (parte.tipo === 'nota' ? parte.texto : envolver(parte.texto, '**'))).join('');
}

const semDelimitador = (delimitador: string) => (texto: string): string =>
  envolver(texto.replaceAll(delimitador, ''), delimitador);

export const monoespacado = semDelimitador('`');
export const sublinhado = semDelimitador('__');
export const riscado = semDelimitador('~~');

/** Texto para um campo que a folha desenha sem marcação; a matemática fica. */
export const textoDeCampo = (texto: string): string =>
  texto.split(/(\$[^$]*\$)/u).map((parte, i) => (i % 2 ? parte : parte.replace(/\*+|`|__|~~/gu, ''))).join('');

/** Link: o editor não tem marca de link, então o endereço vai por extenso. */
export function link(endereco: string, rotulo: string): string {
  const url = textoLiteral(endereco.replace(/\\([%#&_~])/gu, '$1').trim());
  return !rotulo || rotulo === url ? url : `${rotulo} (${url})`;
}
