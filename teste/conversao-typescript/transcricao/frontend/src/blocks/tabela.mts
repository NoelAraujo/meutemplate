// Modelo puro da tabela. A primeira linha é o cabeçalho; todas as linhas têm
// o mesmo número de células. Documentos antigos em texto com | são lidos aqui.
export interface ModeloTabela {
  linhas: string[][];
}

export type ValorTabela = string | { linhas?: string[][] } | null | undefined;

export function modeloDaTabela(valor: ValorTabela): ModeloTabela {
  const origem = typeof valor === 'string'
    ? valor.replace(/\r/g, '').split('\n').map((linha) => linha.split('|').map((c) => c.trim()))
    : Array.isArray(valor?.linhas) ? valor.linhas : [['']];
  const linhas = origem.length ? origem : [['']];
  const colunas = linhas.reduce((maior: number, linha) => Math.max(maior, Array.isArray(linha) ? linha.length : 1), 1);
  return {
    linhas: linhas.map((linha) => Array.from({ length: colunas }, (_, coluna) =>
      String((Array.isArray(linha) ? linha[coluna] : coluna === 0 ? linha : '') ?? ''))),
  };
}

export function atualizarCelulaDaTabela(valor: ValorTabela, linha: string | number, coluna: string | number, texto: unknown) {
  const modelo = modeloDaTabela(valor);
  if (!indiceValido(linha, modelo.linhas.length)
      || !indiceValido(coluna, modelo.linhas[0].length)) return null;
  modelo.linhas[linha as number][coluna as number] = String(texto ?? '').replace(/\s*\r?\n\s*/g, ' ');
  return modelo;
}

export function alterarEstruturaDaTabela(valor: ValorTabela, acao: string, linha: number | null, coluna: number | null) {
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

export function executarAcaoDaTabela(valor: ValorTabela, acao: string, selecionada: { linha?: number; coluna?: number } | null = null) {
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

function indiceValido(indice: unknown, tamanho: number) {
  return Number.isInteger(indice) && (indice as number) >= 0 && (indice as number) < tamanho;
}

function limitar(indice: unknown, tamanho: number) {
  return Number.isInteger(indice) ? Math.max(0, Math.min(indice as number, tamanho - 1)) : tamanho - 1;
}

export function gradeDaTabelaHTML(valor: ValorTabela, formatar: (celula: string) => string, atributos: (i: number, j: number) => string, listrada = false) {
  const { linhas } = modeloDaTabela(valor);
  const colunas = linhas[0].length;
  const renderizarLinha = (linha: string[], i: number) => `<tr${deveListrarLinha(i, listrada) ? ' class="tabela-linha-listrada"' : ''}>` + linha.map((celula, j) => {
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
export function gradeDaTabelaTeX(valor: ValorTabela, formatar: (celula: string) => string, listrada = false) {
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
function deveListrarLinha(indice: number, listrada: boolean) {
  return listrada && indice > 0 && indice % 2 === 0;
}

// Recebe apenas texto literal já separado das marcas inline. Assim uma palavra
// longa também quebra dentro de **negrito**, sem alterar comandos LaTeX.
export function textoQuebravelTeX(texto: string, escapar: (token: string) => string) {
  return String(texto ?? '').split(/(\s+)/u).map((token) => {
    if ([...token].length < 18) return escapar(token);
    return token.split(/([\p{L}\p{N}]{18,}|[\/._:?#&=%+-])/u).map((parte) => {
      if (/^[\p{L}\p{N}]{18,}$/u.test(parte)) return `\\seqsplit{${escapar(parte)}}`;
      if (/^[\/._:?#&=%+-]$/u.test(parte)) return `${escapar(parte)}\\allowbreak{}`;
      return escapar(parte);
    }).join('');
  }).join('');
}
