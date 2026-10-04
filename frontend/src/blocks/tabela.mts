// Modelo puro da tabela. A primeira linha é o cabeçalho; todas as linhas têm
// o mesmo número de células. Documentos antigos em texto com | são lidos aqui.
export interface ModeloTabela {
  linhas: string[][];
}

export type AcaoTabela = 'adicionar-linha' | 'remover-linha' | 'adicionar-coluna' | 'remover-coluna';

export interface CelulaSelecionada {
  linha: number;
  coluna: number;
}

export interface ResultadoAcaoTabela {
  tabela: ModeloTabela;
  celula: CelulaSelecionada;
}

export type FormatadorTabela = (texto: string) => string;
export type AtributosCelulaTabela = (linha: number, coluna: number) => string;
export type EscapadorTeX = (texto: string) => string;

export function modeloDaTabela(valor: unknown): ModeloTabela {
  const origem = typeof valor === 'string'
    ? valor.replace(/\r/g, '').split('\n').map((linha) => linha.split('|').map((c) => c.trim()))
    : Array.isArray((valor as { linhas?: unknown } | null)?.linhas)
      ? (valor as { linhas: unknown[] }).linhas : [['']];
  const linhas: unknown[] = origem.length ? origem : [['']];
  const colunas = linhas.reduce((maior: number, linha: unknown) =>
    Math.max(maior, Array.isArray(linha) ? linha.length : 1), 1);
  return {
    linhas: linhas.map((linha: unknown) => Array.from({ length: colunas }, (_, coluna) =>
      String((Array.isArray(linha) ? linha[coluna] : coluna === 0 ? linha : '') ?? ''))),
  };
}

export function atualizarCelulaDaTabela(valor: unknown, linha: number, coluna: number, texto: unknown): ModeloTabela | null {
  const modelo = modeloDaTabela(valor);
  if (!indiceValido(linha, modelo.linhas.length)
      || !indiceValido(coluna, modelo.linhas[0].length)) return null;
  modelo.linhas[linha][coluna] = String(texto ?? '').replace(/\s*\r?\n\s*/g, ' ');
  return modelo;
}

export function alterarEstruturaDaTabela(
  valor: unknown,
  acao: AcaoTabela | string,
  linha: number | null | undefined = undefined,
  coluna: number | null | undefined = undefined,
): ModeloTabela | null {
  const modelo = modeloDaTabela(valor);
  const linhas = modelo.linhas;
  const colunas = linhas[0].length;
  const i = linha == null ? linhas.length - 1 : linha;
  const j = coluna == null ? colunas - 1 : coluna;
  if (!indiceValido(i, linhas.length) || !indiceValido(j, colunas)) return null;

  if (acao === 'adicionar-linha') linhas.splice(i + 1, 0, Array(colunas).fill(''));
  else if (acao === 'remover-linha' && linhas.length > 1) linhas.splice(i, 1);
  else if (acao === 'adicionar-coluna') linhas.forEach((l) => l.splice(j + 1, 0, ''));
  else if (acao === 'remover-coluna' && colunas > 1) linhas.forEach((l) => l.splice(j, 1));
  else return null;

  return modelo;
}

export function executarAcaoDaTabela(
  valor: unknown,
  acao: AcaoTabela | string,
  selecionada: CelulaSelecionada | null = null,
): ResultadoAcaoTabela | null {
  const atual = modeloDaTabela(valor);
  const linha = limitar(selecionada?.linha ?? atual.linhas.length - 1, atual.linhas.length);
  const coluna = limitar(selecionada?.coluna ?? atual.linhas[0].length - 1, atual.linhas[0].length);
  const tabela = alterarEstruturaDaTabela(atual, acao, linha, coluna);
  if (!tabela) return null;
  return {
    tabela,
    celula: {
      linha: limitar(linha + (acao === 'adicionar-linha' ? 1 : 0), tabela.linhas.length),
      coluna: limitar(coluna + (acao === 'adicionar-coluna' ? 1 : 0), tabela.linhas[0].length),
    },
  };
}

function indiceValido(indice: number, tamanho: number): boolean {
  return Number.isInteger(indice) && indice >= 0 && indice < tamanho;
}

function limitar(indice: number, tamanho: number): number {
  return Number.isInteger(indice) ? Math.max(0, Math.min(indice, tamanho - 1)) : tamanho - 1;
}

export function gradeDaTabelaHTML(
  valor: unknown,
  formatar: FormatadorTabela,
  atributos: AtributosCelulaTabela,
  listrada = false,
): string {
  const { linhas } = modeloDaTabela(valor);
  const colunas = linhas[0].length;
  const renderizarLinha = (linha: string[], i: number): string => `<tr${deveListrarLinha(i, listrada) ? ' class="tabela-linha-listrada"' : ''}>` + linha.map((celula: string, j: number) => {
    const tag = i === 0 ? 'th' : 'td';
    return `<${tag}${atributos(i, j)}>${formatar(celula)}</${tag}>`;
  }).join('') + '</tr>';
  const colgroup = '<colgroup>' + Array.from({ length: colunas }, () =>
    `<col style="width:${100 / colunas}%">`).join('') + '</colgroup>';
  return `<table class="tabela-grade${listrada ? ' tabela-listrada' : ''}">${colgroup}<thead>${renderizarLinha(linhas[0], 0)}</thead>`
    + `<tbody>${linhas.slice(1).map((linha, i) => renderizarLinha(linha, i + 1)).join('')}</tbody></table>`;
}

// p{...} faz o LaTeX quebrar frases dentro de cada coluna, sem deixar o
// conteúdo alterar a largura das outras. A largura desconta o padding padrão.
export function gradeDaTabelaTeX(
  valor: unknown,
  formatar: FormatadorTabela,
  listrada = false,
): { especificacao: string; corpo: string } {
  const { linhas } = modeloDaTabela(valor);
  const colunas = linhas[0].length;
  const tipo = `>{\\raggedright\\arraybackslash}p{\\dimexpr\\linewidth/${colunas}-2\\tabcolsep\\relax}`;
  return {
    especificacao: '@{}' + tipo.repeat(colunas) + '@{}',
    corpo: linhas.map((linha, i) => '  '
      + (deveListrarLinha(i, listrada) ? '\\rowcolor{codepapertop} ' : '')
      + linha.map(formatar).join(' & ') + ' \\\\').join('\n'),
  };
}

// Índice 0: cabeçalho. Índice 1: primeira linha de dados, ainda branca.
function deveListrarLinha(indice: number, listrada: boolean): boolean {
  return listrada && indice > 0 && indice % 2 === 0;
}

// Recebe apenas texto literal já separado das marcas inline. Assim uma palavra
// longa também quebra dentro de **negrito**, sem alterar comandos LaTeX.
export function textoQuebravelTeX(texto: unknown, escapar: EscapadorTeX): string {
  return String(texto ?? '').split(/(\s+)/u).map((token) => {
    if ([...token].length < 18) return escapar(token);
    return token.split(/([\p{L}\p{N}]{18,}|[\/._:?#&=%+-])/u).map((parte) => {
      if (/^[\p{L}\p{N}]{18,}$/u.test(parte)) return `\\seqsplit{${escapar(parte)}}`;
      if (/^[\/._:?#&=%+-]$/u.test(parte)) return `${escapar(parte)}\\allowbreak{}`;
      return escapar(parte);
    }).join('');
  }).join('');
}
