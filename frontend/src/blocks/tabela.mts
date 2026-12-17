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

/**
 * A indicação de continuidade de cada parte de uma tabela que atravessa a
 * página — IBGE 1993 §8.3 b): "cada página deve trazer uma das indicações:
 * `continua` (primeira), `conclusão` (última) e `continuação` (demais)".
 *
 * Tabela de uma parte só não leva NENHUMA: a indicação existe para avisar que a
 * tabela segue (ou termina) em outra página. `de`/`ate` são linhas de DADOS.
 */
export function indicacaoDaParte(de: number, ate: number, total: number): string {
  if (de === 0 && ate >= total) return '';
  if (ate >= total) return '(conclusão)';
  return de === 0 ? '(continua)' : '(continuação)';
}

/**
 * Larguras das colunas, em %. Iguais por padrão; com `porConteudo` cada coluna
 * pesa o texto mais longo dela (de 3 a 40 caracteres, mais 2 de respiro), que é
 * o que o `tabular` faz: "G_GRAREP" não quebra e "0,06" não ocupa uma coluna cheia.
 * Usa TODAS as linhas — não só a fatia — para a largura não mudar entre as partes.
 */
export function largurasDasColunas(celulas: string[][], colunas: number, porConteudo = false): number[] {
  if (!porConteudo) return Array.from({ length: colunas }, () => 100 / colunas);
  const tamanho = (html: string): number => {
    const t = String(html ?? '').replace(/<[^>]*>/g, '');
    return t.trim().length;
  };
  const pesos = Array.from({ length: colunas }, (_, j) =>
    Math.min(40, Math.max(3, ...celulas.map((l) => tamanho(l[j])))) + 2);
  const soma = pesos.reduce((a, b) => a + b, 0);
  return pesos.map((p) => Math.round((p / soma) * 1000) / 10);
}

/**
 * A grade de UMA FATIA da tabela: o cabeçalho (linha 0 do modelo) repete em
 * TODA parte e o corpo são as linhas de dados `de .. ate` — índices de linha de
 * DADOS, sem contar o cabeçalho, porque é assim que o paginador conta o corte.
 *
 * `celulas` já vem formatada (o mesmo HTML que a folha desenha). O listrado
 * segue a paridade ABSOLUTA da linha, cabeçalho incluso: a faixa amarela não
 * troca de lado quando a tabela quebra entre páginas — que é o que aconteceria
 * se a paridade reiniciasse em cada parte.
 */
export function gradeDaTabelaFatiada({
  celulas, atributos, listrada = false, temCabecalho = true, quadro = false, de = 0, ate = celulas.length - (temCabecalho ? 1 : 0), classesExtras = '', larguraPorConteudo = false,
}: {
  celulas: string[][];
  atributos: AtributosCelulaTabela;
  listrada?: boolean;
  temCabecalho?: boolean;
  quadro?: boolean;
  de?: number;
  ate?: number;
  /** Classes do perfil que a grade precisa carregar (ex.: `unifesp-tabela`). */
  classesExtras?: string;
  /** Colunas proporcionais ao texto (como o `tabular` do LaTeX), e não iguais. */
  larguraPorConteudo?: boolean;
}): string {
  const cabecalho = celulas[0] || [''];
  const colunas = Math.max(1, cabecalho.length);
  // Tabela com a 1.ª coluna agrupada (célula vazia = continua o grupo acima): o
  // `\cmidrule` do LaTeX separa os grupos, então marcamos onde um grupo começa.
  const vazia = (c: string | undefined): boolean => !String(c ?? '').replace(/<[^>]*>|&nbsp;|\s/g, '');
  const dados = celulas.slice(temCabecalho ? 1 : 0);
  const agrupada = larguraPorConteudo && dados.length > 2 && dados.some((l, k) => k > 0 && vazia(l[0]));
  const inicioDeGrupo = (i: number): boolean => agrupada && i > (temCabecalho ? 1 : 0)
    && !vazia(celulas[i]?.[0]) && vazia(celulas[i - 1]?.[0]);
  const classesLinha = (i: number): string => [deveListrarLinha(i, listrada) ? 'tabela-linha-listrada' : '', inicioDeGrupo(i) ? 'tabela-grupo-ini' : '']
    .filter(Boolean).join(' ');
  const renderizarLinha = (linha: string[], i: number): string => `<tr${classesLinha(i) ? ` class="${classesLinha(i)}"` : ''}>` + linha.map((celula: string, j: number) => {
    const tag = temCabecalho && i === 0 ? 'th' : 'td';
    return `<${tag}${atributos(i, j)}>${celula}</${tag}>`;
  }).join('') + '</tr>';
  const colgroup = '<colgroup>' + largurasDasColunas(celulas, colunas, larguraPorConteudo)
    .map((w) => `<col style="width:${w}%">`).join('') + '</colgroup>';
  // `de`/`ate` contam dados; o deslocamento é 1 apenas com cabeçalho ativo.
  const corpo = celulas.slice(de + (temCabecalho ? 1 : 0), ate + (temCabecalho ? 1 : 0))
    .map((linha, k) => renderizarLinha(linha, de + (temCabecalho ? 1 : 0) + k)).join('');
  return `<table class="tabela-grade${listrada ? ' tabela-listrada' : ''}${quadro ? ' quadro-grade' : ''}${classesExtras ? ' ' + classesExtras : ''}">${colgroup}${temCabecalho ? `<thead>${renderizarLinha(cabecalho, 0)}</thead>` : ''}`
    + `<tbody>${corpo}</tbody></table>`;
}

export function gradeDaTabelaHTML(
  valor: unknown,
  formatar: FormatadorTabela,
  atributos: AtributosCelulaTabela,
  listrada = false,
): string {
  const { linhas } = modeloDaTabela(valor);
  return gradeDaTabelaFatiada({
    celulas: linhas.map((linha) => linha.map(formatar)),
    atributos,
    listrada,
  });
}

// p{...} faz o LaTeX quebrar frases dentro de cada coluna, sem deixar o
// conteúdo alterar a largura das outras. A largura desconta o padding padrão.
//
// `cabecalho` e `dados` existem para o `supertabular` do bloco: a primeira linha
// sai ANTES do `\tablehead` (é a que se vê na página em que a tabela começa) e
// `dados` é o resto — o `\tablehead` é o que repete o cabeçalho nas páginas
// seguintes. `corpo` continua sendo TODAS as linhas, na ordem do `tabular`.
export function gradeDaTabelaTeX(
  valor: unknown,
  formatar: FormatadorTabela,
  listrada = false,
  temCabecalho = true,
  quadro = false,
  /** Cabeçalho em negrito, como a folha desenha o `<th>` nos perfis ABNT. */
  negritoCabecalho = false,
): { especificacao: string; corpo: string; cabecalho: string; dados: string } {
  const { linhas } = modeloDaTabela(valor);
  const colunas = linhas[0].length;
  const tipo = `>{\\raggedright\\arraybackslash}p{\\dimexpr\\linewidth/${colunas}-2\\tabcolsep\\relax}`;
  const linhasTeX = linhas.map((linha, i) => '  '
    + (deveListrarLinha(i, listrada) ? '\\rowcolor{codepapertop} ' : '')
    + linha.map(formatar).join(' & ') + ' \\\\');
  return {
    especificacao: quadro ? '|' + Array(colunas).fill(tipo).join('|') + '|' : '@{}' + tipo.repeat(colunas) + '@{}',
    corpo: linhasTeX.join('\n'),
    cabecalho: !temCabecalho ? ''
      : negritoCabecalho ? `  ${linhas[0].map((c) => `\\textbf{${formatar(c)}}`).join(' & ')} \\\\` : linhasTeX[0],
    dados: linhasTeX.slice(temCabecalho ? 1 : 0).join(quadro ? '\n  \\hline\n' : '\n'),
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
