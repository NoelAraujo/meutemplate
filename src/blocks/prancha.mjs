// filepath: web/src/blocks/prancha.mjs
// ============================================================================
// LINHAS E MODELOS DA PRANCHA — criação, mockups e normalização de pranchas.
//
// Módulo PURO (sem DOM nem MathLive) de propósito: a persistência precisa
// normalizar pranchas antigas ao migrar projetos, e isso só é testável no
// Node se o código não depender do registry (que importa matematica.js ->
// MathLive -> HTMLElement, indisponível fora do navegador).
//
// Os MODELOS são a "página mockup" da prancha: cada um diz como as figuras se
// distribuem na mancha. A grade é a mesma do `artbook.cls` (12 colunas), então
// o que a folha desenha é o que o `.tex` exporta:
//
//   tipo 'grade'   -> `grade` é a lista de LINHAS; cada linha é a lista de
//                     spans (1..12) das células. Uma célula por figura, na
//                     ordem em que as figuras aparecem nas linhas da prancha.
//   tipo 'colunas' -> `colunas` é a largura (em colunas de 12) de cada coluna
//                     vertical; as figuras se empilham dentro delas.
//   tipo 'dobra'   -> uma figura só, partida ao meio entre as duas páginas do
//                     par (a dobra): metade na página ímpar, metade na par.
// ============================================================================

import { CREDITO_PADRAO, LINGUAGEM, TIPO_BLOCO, TIPO_LINHA_PRANCHA } from '../constants.js';

/** O crédito padrão do `.cls` (`\sidecaptioncredit` l.367, `\codigocredit`
 *  l.453): é este texto que o autor troca ou apaga. */
export const PADRAO_CREDITO = CREDITO_PADRAO;

/** Identificadores dos modelos. O id vai para o documento salvo. */
export const MODELO = {
  LIVRE: 'livre',
  UNICA: 'unica',
  DUAS: 'duas',
  DESTAQUE_2: 'destaque-2',
  GRADE_2X2: 'grade-2x2',
  GRADE_3X2: 'grade-3x2',
  GRADE_2X3: 'grade-2x3',
  GRADE_3X3: 'grade-3x3',
  FAIXAS: 'faixas',
  MOSAICO: 'mosaico',
  COLUNA_DUPLA: 'coluna-dupla',
  DOBRA: 'dobra',
};

/**
 * Os mockups, na ordem em que o inspetor os mostra. `capacidade` é quantas
 * figuras o modelo desenha (null = sem limite); o que passar disso fica de fora
 * — o inspetor avisa.
 */
export const MODELOS = [
  { id: MODELO.LIVRE, rotulo: 'Livre (linhas)', tipo: 'livre', capacidade: null,
    dica: 'as linhas de figura e código de sempre' },
  { id: MODELO.UNICA, rotulo: 'Figura única', tipo: 'grade', grade: [[12]], capacidade: 1 },
  { id: MODELO.DUAS, rotulo: 'Duas colunas', tipo: 'grade', grade: [[6, 6]], capacidade: 2 },
  { id: MODELO.DESTAQUE_2, rotulo: 'Destaque + 2', tipo: 'grade',
    grade: [[12], [6, 6]], capacidade: 3 },
  { id: MODELO.GRADE_2X2, rotulo: 'Grade 2×2', tipo: 'grade',
    grade: [[6, 6], [6, 6]], capacidade: 4 },
  { id: MODELO.GRADE_3X2, rotulo: 'Grade 3×2', tipo: 'grade',
    grade: [[4, 4, 4], [4, 4, 4]], capacidade: 6 },
  { id: MODELO.GRADE_2X3, rotulo: 'Grade 2×3', tipo: 'grade',
    grade: [[6, 6], [6, 6], [6, 6]], capacidade: 6 },
  { id: MODELO.GRADE_3X3, rotulo: 'Grade 3×3', tipo: 'grade',
    grade: [[4, 4, 4], [4, 4, 4], [4, 4, 4]], capacidade: 9 },
  { id: MODELO.FAIXAS, rotulo: 'Mosaico em faixas', tipo: 'faixas', capacidade: null,
    vaoPadrao: '2',
    dica: 'uma figura por linha, cada uma ocupando a largura inteira' },
  { id: MODELO.MOSAICO, rotulo: 'Mosaico', tipo: 'colunas', colunas: [8, 4], destaque: true,
    capacidade: 5, dica: '1 grande à esquerda, as outras empilhadas à direita' },
  { id: MODELO.COLUNA_DUPLA, rotulo: 'Coluna dupla', tipo: 'colunas', colunas: [6, 6],
    capacidade: 6, dica: 'duas colunas verticais independentes' },
  { id: MODELO.DOBRA, rotulo: 'Figura na dobra (2 páginas)', tipo: 'dobra', paginas: 2,
    capacidade: 1, dica: 'uma figura partida entre as duas páginas do par' },
];

/** O modelo pelo id, com o Livre como rede: documento antigo não quebra. */
export function modeloPorId(id) {
  return MODELOS.find((m) => m.id === id) || MODELOS[0];
}

/** Quantas figuras o modelo desenha (null = sem limite). */
export function capacidadeDoModelo(modelo) {
  return modelo?.capacidade ?? null;
}

/** As linhas da prancha que TÊM figura, na ordem em que são desenhadas. */
export function linhasComFigura(dados) {
  return (dados?.linhas || []).filter((linha) => linha?.figura);
}

/** O modelo pede o par de páginas da dobra? */
export function ehModeloDobra(modelo) {
  return modelo?.tipo === 'dobra';
}

/**
 * O modelo distribui as figuras em células de tamanho fixo? Só nesses o recorte
 * automático faz sentido: no Livre as linhas têm a altura do conteúdo.
 */
export function modeloAceitaRecorte(modelo) {
  return ['grade', 'colunas', 'faixas'].includes(modelo?.tipo);
}

/**
 * A grade EFETIVA do modelo para `quantas` figuras.
 *
 * O `faixas` é a grade que cresce: uma linha de 12 colunas por figura (duas
 * figuras → duas faixas de largura inteira; três → três). Os demais têm grade
 * fixa e desenham só o que cabe nela.
 */
export function gradeDoModelo(modelo, quantas) {
  if (modelo?.tipo === 'faixas') return Array.from({ length: quantas }, () => [12]);
  return modelo?.grade || [];
}

/**
 * O recorte automático está LIGADO nesta prancha?
 *
 * Ligado, cada figura preenche a sua célula e o excesso é cortado (centralizado)
 * — todas ficam do mesmo tamanho. É o `object-fit: cover` da folha e o
 * `\pranchacobrir` do `.tex` (ver `TEX_RECORTE`).
 */
export function recorteAtivo(dados) {
  return !!dados?.recorte && modeloAceitaRecorte(modeloPorId(dados.modelo));
}

/**
 * O vão entre as figuras da prancha, como o `.tex`/o CSS precisam: um literal
 * TeX (`2mm`) ou null quando vale o padrão do livro (4mm na horizontal e
 * `\pranchalinhasep` entre linhas).
 *
 * O autor escreve em `dados.vao` (mm, e aceita `2mm`/`6pt`); vazio, vale o que o
 * MODELO sugere (`vaoPadrao` — o mosaico em faixas nasce mais colado). Valor que
 * não dá para ler cai no padrão do livro, em vez de quebrar o `.tex`.
 */
export function vaoTeX(dados, modelo) {
  const bruto = String(dados?.vao ?? '').trim() || String(modelo?.vaoPadrao ?? '').trim();
  const m = /^([0-9]+(?:[.,][0-9]+)?)\s*(mm|pt|cm)?$/i.exec(bruto);
  if (!m) return null;
  return m[1].replace(',', '.') + (m[2] || 'mm');
}

/**
 * A prancha SANGRA na página inteira? Ligado, o conteúdo ocupa o papel todo
 * (176×240mm), por baixo das margens da mancha — a largura e a altura deixam de
 * ser as da mancha. É o `sangrar` do `.cls`, que também vira `estilo=empty` (uma
 * página inteira de imagem não leva fólio).
 */
export function sangrarAtivo(dados) {
  return !!dados?.sangrar;
}

/**
 * O que o `.tex` precisa para o recorte: o `trimclip` (pelo `\clipbox`) e a
 * macro que escala a imagem para COBRIR a caixa e corta o excesso, centralizado.
 * Entra no preâmbulo só quando alguma prancha do documento pede recorte.
 *
 * A metade que sobra sai de SUBTRAÇÕES de dimensões (o `\dimexpr` só divide por
 * número): por isso a macro escala por largura, refaz por altura se ficou baixa
 * e só então mede a sobra — comparar as razões direto estouraria o `\dimexpr`
 * (400pt × 100pt já passa do limite de 16383pt).
 */
export const TEX_RECORTE = [
  '\\usepackage{trimclip}',
  '\\newsavebox{\\pranchacaixa}',
  '\\newsavebox{\\pranchacoberta}',
  '\\newsavebox{\\pranchagradetitulo}',
  '\\newlength{\\pranchasobrax}',
  '\\newlength{\\pranchasobray}',
  '\\newlength{\\pranchagradebase}',
  '\\newlength{\\pranchagradealtura}',
  '\\newlength{\\pranchacolunaaltura}',
  '% \\pranchacobrir{<largura>}{<altura>}{<arquivo>}: cobre a caixa, corta o excesso.',
  '\\newcommand{\\pranchacobrir}[3]{%',
  '  \\sbox{\\pranchacaixa}{\\includegraphics{#3}}%',
  '  \\setbox\\pranchacoberta=\\hbox{\\resizebox{#1}{!}{\\usebox{\\pranchacaixa}}}%',
  '  \\ifdim\\dimexpr\\ht\\pranchacoberta+\\dp\\pranchacoberta\\relax<#2\\relax',
  '    \\setbox\\pranchacoberta=\\hbox{\\resizebox{!}{#2}{\\usebox{\\pranchacaixa}}}%',
  '  \\fi',
  '  \\setlength{\\pranchasobrax}{\\dimexpr(\\wd\\pranchacoberta-#1)/2\\relax}%',
  '  \\ifdim\\pranchasobrax<0pt\\setlength{\\pranchasobrax}{0pt}\\fi',
  '  \\setlength{\\pranchasobray}{\\dimexpr(\\ht\\pranchacoberta+\\dp\\pranchacoberta-#2)/2\\relax}%',
  '  \\ifdim\\pranchasobray<0pt\\setlength{\\pranchasobray}{0pt}\\fi',
  '  \\clipbox{\\pranchasobrax{} \\pranchasobray{} \\pranchasobrax{} \\pranchasobray{}}{\\usebox{\\pranchacoberta}}%',
  '}',
].join('\n') + '\n';

/**
 * Reparte as figuras nas colunas de um modelo `colunas`.
 *
 * Com `destaque`, a PRIMEIRA figura fica sozinha na primeira coluna (é a
 * grande do mosaico) e as demais se dividem nas colunas seguintes; sem ele, a
 * divisão é equilibrada. Devolve uma lista de listas.
 */
export function repartirEmColunas(figuras, modelo) {
  const larguras = modelo?.colunas || [];
  const colunas = larguras.map(() => []);
  if (!figuras.length || !colunas.length) return colunas;
  if (modelo.destaque) {
    colunas[0].push(figuras[0]);
    const resto = figuras.slice(1);
    const demais = Math.max(1, colunas.length - 1);
    resto.forEach((figura, i) => colunas[1 + (i % demais)].push(figura));
    return colunas;
  }
  figuras.forEach((figura, i) => colunas[i % colunas.length].push(figura));
  return colunas;
}

/** Cria uma linha com duas células ou uma célula só. */
export function novaLinhaPrancha(tipo = 'par') {
  return {
    id: 'l' + Math.random().toString(36).slice(2, 10),
    figura: tipo === TIPO_LINHA_PRANCHA.CODIGO ? null : {
      imagem: '', figuraLargura: '1', legendaFigura: '', credito: PADRAO_CREDITO, etiqueta: '',
    },
    codigo: tipo === TIPO_LINHA_PRANCHA.FIGURA ? null : {
      linguagem: LINGUAGEM.JULIA, codigo: '', creditoPrograma: PADRAO_CREDITO,
    },
  };
}

/** Campo que passou a existir depois: sem ele o inspetor não grava a etiqueta
 *  (`updateDados` só aceita chave que já existe na célula). */
function completarCelulas(linhas) {
  for (const linha of linhas) {
    if (linha?.figura && linha.figura.etiqueta === undefined) linha.figura.etiqueta = '';
  }
}

/** Documentos salvos antes da edição por linhas (ou antes dos modelos)
 *  continuam editáveis. */
export function normalizarPrancha(b) {
  if (b.tipo !== TIPO_BLOCO.PRANCHA) return b;
  if (!MODELOS.some((m) => m.id === b.dados.modelo)) b.dados.modelo = MODELO.LIVRE;
  if (b.dados.recorte === undefined) b.dados.recorte = false;
  if (b.dados.sangrar === undefined) b.dados.sangrar = false;
  if (b.dados.vao === undefined) b.dados.vao = '';
  if (Array.isArray(b.dados.linhas)) { completarCelulas(b.dados.linhas); return b; }
  const d = b.dados;
  const temCodigoAntigo = !!String(d.codigo || '').trim();
  const linha = novaLinhaPrancha(temCodigoAntigo ? 'par' : 'figura');
  linha.figura = !temCodigoAntigo || String(d.imagem || '').trim()
    || String(d.legendaFigura || '').trim()
    ? {
      imagem: d.imagem || '', figuraLargura: d.figuraLargura || '1',
      legendaFigura: d.legendaFigura || '', credito: d.credito ?? PADRAO_CREDITO,
      etiqueta: '',
    } : null;
  if (linha.codigo) linha.codigo = {
    linguagem: d.linguagem || 'Julia', codigo: d.codigo || '',
    creditoPrograma: d.creditoPrograma ?? PADRAO_CREDITO,
  };
  d.linhas = [linha];
  d.tema = temCodigoAntigo ? 'escuro' : 'claro';
  d.mostrarTitulo = !!String(d.numero || d.titulo || '').trim();
  return b;
}

Object.freeze(MODELO);
MODELOS.forEach(Object.freeze);
Object.freeze(MODELOS);
