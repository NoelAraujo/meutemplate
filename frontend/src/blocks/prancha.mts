// filepath: web/src/blocks/prancha.mts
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

import { CREDITO_PADRAO, LINGUAGEM, TIPO_BLOCO, TIPO_LINHA_PRANCHA } from '../constants.ts';
import { normalizarFigura } from '../math/figuras.ts';
import { TIPOS_DE_FIGURA } from '../math/figuras-opcoes.mts';

/** O crédito padrão do `.cls` (`\sidecaptioncredit` l.367, `\codigocredit`
 *  l.453): é este texto que o autor troca ou apaga. */
export const PADRAO_CREDITO = CREDITO_PADRAO;

/** Identificadores dos modelos. O id vai para o documento salvo. */
export const MODELO = {
  LIVRE: 'livre',
  UNICA: 'unica',
  DUAS: 'duas',
  DESTAQUE_2: 'destaque-2',
  GRADE_3X1: 'grade-3x1',
  GRADE_2X2: 'grade-2x2',
  GRADE_3X2: 'grade-3x2',
  GRADE_2X3: 'grade-2x3',
  GRADE_3X3: 'grade-3x3',
  FAIXAS: 'faixas',
  MOSAICO: 'mosaico',
  COLUNA_DUPLA: 'coluna-dupla',
  DOBRA: 'dobra',
};

/** Um modelo (mockup) da prancha. */
export interface Modelo {
  id: string;
  rotulo: string;
  tipo: string;
  capacidade: number | null;
  grade?: number[][];
  colunas?: number[];
  destaque?: boolean;
  vaoPadrao?: string;
  paginas?: number;
  dica?: string;
}

/** Uma célula de figura da linha. */
export interface CelulaFigura {
  tipo?: 'imagem' | 'equacao' | 'tikz' | 'grafico';
  tikz?: string;
  grafico?: { tipo?: string; altura?: number; opcoes?: Record<string, unknown> };
  graficoPng?: { assinatura?: string; caminho?: string; largura?: number; altura?: number; dpi?: number };
  imagem?: string;
  equacaoLatex?: string;
  figuraLargura?: string;
  legendaFigura?: string;
  credito?: string;
  etiqueta?: string;
  imagemLargura?: number;
  imagemAltura?: number;
}

/** Uma célula de código da linha. */
export interface CelulaCodigo {
  linguagem?: string;
  codigo?: string;
  creditoPrograma?: string;
}

/** Uma linha da prancha (figura, código ou ambos no modelo Livre). */
export interface LinhaPrancha {
  id?: string;
  figura?: CelulaFigura | null;
  codigo?: CelulaCodigo | null;
}

/** Entrada parcial de prancha, como os consumidores a entregam. */
export interface EntradaPrancha {
  linhas?: unknown;
  modelo?: unknown;
  recorte?: unknown;
  sangrar?: unknown;
  vao?: unknown;
}

/** Dados de uma prancha, com os campos que a normalização preenche. */
export interface DadosPrancha {
  modelo?: unknown;
  recorte?: boolean;
  sangrar?: boolean;
  vao?: unknown;
  linhas?: LinhaPrancha[];
  tema?: unknown;
  mostrarTitulo?: boolean;
  codigo?: unknown;
  imagem?: unknown;
  legendaFigura?: unknown;
  credito?: unknown;
  creditoPrograma?: unknown;
  figuraLargura?: unknown;
  linguagem?: unknown;
  numero?: unknown;
  titulo?: unknown;
  [chave: string]: unknown;
}

/**
 * Os mockups, na ordem em que o inspetor os mostra. `capacidade` é quantas
 * figuras o modelo desenha (null = sem limite); o que passar disso fica de fora
 * — o inspetor avisa.
 */
export const MODELOS: Modelo[] = [
  { id: MODELO.LIVRE, rotulo: 'Livre (linhas)', tipo: 'livre', capacidade: null,
    dica: 'as linhas de figura e código de sempre' },
  { id: MODELO.UNICA, rotulo: 'Figura única', tipo: 'grade', grade: [[12]], capacidade: 1 },
  { id: MODELO.DUAS, rotulo: 'Duas colunas', tipo: 'grade', grade: [[6, 6]], capacidade: 2 },
  { id: MODELO.DESTAQUE_2, rotulo: 'Destaque + 2', tipo: 'grade',
    grade: [[12], [6, 6]], capacidade: 3 },
  { id: MODELO.GRADE_3X1, rotulo: 'Três colunas', tipo: 'grade',
    grade: [[4, 4, 4]], capacidade: 3 },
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
    capacidade: null, dica: '1 grande à esquerda, as outras empilhadas à direita' },
  { id: MODELO.COLUNA_DUPLA, rotulo: 'Coluna dupla', tipo: 'colunas', colunas: [6, 6],
    capacidade: null, dica: 'duas colunas verticais independentes' },
  { id: MODELO.DOBRA, rotulo: 'Figura na dobra (2 páginas)', tipo: 'dobra', paginas: 2,
    capacidade: 1, dica: 'uma figura partida entre as duas páginas do par' },
];

/** O modelo pelo id, com o Livre como rede: documento antigo não quebra. */
export function modeloPorId(id: unknown): Modelo {
  return MODELOS.find((m) => m.id === id) || MODELOS[0];
}

/** Quantas figuras o modelo desenha (null = sem limite). */
export function capacidadeDoModelo(modelo: Modelo | null | undefined): number | null {
  return modelo?.capacidade ?? null;
}

/**
 * A ESCADA DE MOSAICOS: a ordem em que a prancha sobe de degrau quando chega
 * mais figura do que o modelo atual desenha. Vai da figura única ao mosaico em
 * faixas (que cresce sozinho, uma faixa por figura).
 *
 * Os modelos de colunas (Mosaico e Coluna dupla) ficam de fora: eles empilham
 * quantas figuras vierem, então já aceitam qualquer quantidade. A dobra também
 * fica: é uma figura só, partida entre duas páginas.
 */
export const ESCADA: string[] = [MODELO.UNICA, MODELO.DUAS, MODELO.DESTAQUE_2, MODELO.GRADE_2X2,
  MODELO.GRADE_3X2, MODELO.GRADE_3X3, MODELO.FAIXAS];

/**
 * O modelo que a prancha deve ter para desenhar `quantas` figuras sem deixar
 * nenhuma de fora.
 *
 * Regra: o modelo ATUAL manda — foi o autor que o escolheu. Só quando ele não
 * comporta todas as figuras é que a prancha sobe a escada, degrau a degrau, até
 * o primeiro que caiba. Modelo sem limite (Livre, colunas, faixas) nunca muda;
 * modelo que já comporta também não.
 */
export function modeloParaFiguras(quantas: number, atualId: unknown): string {
  const atual = modeloPorId(atualId);
  const capacidade = capacidadeDoModelo(atual);
  if (capacidade === null || quantas <= capacidade) return atual.id;
  const proximo = ESCADA.map(modeloPorId).find((m) => {
    const c = capacidadeDoModelo(m);
    return c === null || quantas <= c;
  });
  return (proximo || atual).id;
}

/** As linhas da prancha que TÊM figura, na ordem em que são desenhadas. */
export function linhasComFigura(dados: EntradaPrancha | null | undefined): LinhaPrancha[] {
  const linhas = Array.isArray(dados?.linhas) ? dados.linhas : [];
  return (linhas as LinhaPrancha[]).filter((linha) => linha?.figura);
}

/** O modelo pede o par de páginas da dobra? */
export function ehModeloDobra(modelo: Modelo | null | undefined): boolean {
  return modelo?.tipo === 'dobra';
}

/**
 * O modelo distribui as figuras em células de tamanho fixo? Só nesses o recorte
 * automático faz sentido: no Livre as linhas têm a altura do conteúdo.
 */
export function modeloAceitaRecorte(modelo: Modelo | null | undefined): boolean {
  return ['grade', 'colunas', 'faixas'].includes(modelo?.tipo ?? '');
}

/**
 * A grade EFETIVA do modelo para `quantas` figuras.
 *
 * O `faixas` é a grade que cresce: uma linha de 12 colunas por figura (duas
 * figuras → duas faixas de largura inteira; três → três). Os demais têm grade
 * fixa e desenham só o que cabe nela.
 */
export function gradeDoModelo(modelo: Modelo | null | undefined, quantas: number): number[][] {
  if (modelo?.tipo === 'faixas') return Array.from({ length: quantas }, () => [12]);
  return modelo?.grade || [];
}

/** Fração da linha que uma célula ocupa: lado a lado, 4% da linha ficam para os vãos. */
export function larguraDaCelula(linha: readonly number[], span: number): number {
  return (span / 12) * (linha.length > 1 ? 0.96 : 1);
}

/** A mesma fração para cada uma das `quantas` figuras do modelo, na ordem em que são desenhadas. */
export function largurasDasCelulas(modeloId: unknown, quantas: number): number[] {
  const celulas = gradeDoModelo(modeloPorId(modeloId), quantas)
    .flatMap((linha) => linha.map((span) => larguraDaCelula(linha, span)));
  return Array.from({ length: quantas }, (_, i) => celulas[i] ?? 1);
}

/**
 * O recorte automático está LIGADO nesta prancha?
 *
 * Ligado, cada figura preenche a sua célula e o excesso é cortado (centralizado)
 * — todas ficam do mesmo tamanho. É o `object-fit: cover` da folha e o
 * `\pranchacobrir` do `.tex` (ver `TEX_RECORTE`).
 */
export function recorteAtivo(dados: EntradaPrancha | null | undefined): boolean {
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
export function vaoTeX(dados: EntradaPrancha | null | undefined, modelo: Modelo | null | undefined): string | null {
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
export function sangrarAtivo(dados: EntradaPrancha | null | undefined): boolean {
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
export function repartirEmColunas(figuras: unknown[], modelo: Modelo | null | undefined): unknown[][] {
  const larguras = modelo?.colunas || [];
  const colunas: unknown[][] = larguras.map(() => []);
  if (!figuras.length || !colunas.length) return colunas;
  if (modelo?.destaque) {
    colunas[0].push(figuras[0]);
    const resto = figuras.slice(1);
    const demais = Math.max(1, colunas.length - 1);
    resto.forEach((figura, i) => colunas[1 + (i % demais)].push(figura));
    return colunas;
  }
  figuras.forEach((figura, i) => colunas[i % colunas.length].push(figura));
  return colunas;
}

/** Id de uma linha da prancha (mesmo formato que `novaLinhaPrancha` usa). */
export function novoIdLinha(): string {
  return 'l' + Math.random().toString(36).slice(2, 10);
}

/** Cria uma linha com duas células ou uma célula só. */
export function novaLinhaPrancha(tipo = 'par'): LinhaPrancha {
  return {
    id: novoIdLinha(),
    figura: tipo === TIPO_LINHA_PRANCHA.CODIGO ? null : {
      tipo: 'imagem', imagem: '', equacaoLatex: '', figuraLargura: '1', legendaFigura: '', credito: PADRAO_CREDITO, etiqueta: '',
      // Tamanho intrínseco do arquivo, aprendido quando a imagem é escolhida ou
      // carregada: é ele que faz o paginador medir a célula certa (ver
      // `observarImagens` no app.js). Zero = ainda não sei.
      imagemLargura: 0, imagemAltura: 0,
    },
    codigo: tipo === TIPO_LINHA_PRANCHA.FIGURA ? null : {
      linguagem: LINGUAGEM.JULIA, codigo: '', creditoPrograma: PADRAO_CREDITO,
    },
  };
}

/** O tipo da linha (`figura`/`codigo`), ou null se a linha está vazia. */
export function tipoDaLinha(linha: LinhaPrancha | null | undefined): string | null {
  if (linha?.figura) return TIPO_LINHA_PRANCHA.FIGURA;
  if (linha?.codigo) return TIPO_LINHA_PRANCHA.CODIGO;
  return null;
}

/**
 * A linha de prancha equivalente a um bloco do fluxo — é o que permite
 * ARRASTAR uma Figura (ou um Programa) da lista para dentro de uma prancha.
 * Devolve null para os tipos que não viram célula.
 *
 * O que não existe do lado da célula fica para trás de propósito: a célula é o
 * que a prancha sabe desenhar (o título e a quebra de linha do programa, por
 * exemplo, não têm equivalente na prancha).
 */
export function linhaDoBloco(b: { tipo?: string; dados?: Record<string, unknown> } | null | undefined): LinhaPrancha | null {
  if (!b?.dados) return null;
  const d = b.dados;
  if (b.tipo === TIPO_BLOCO.EQUACAO) {
    return {
      id: novoIdLinha(),
      figura: { tipo: 'equacao', imagem: '', equacaoLatex: String(d.latex || ''), figuraLargura: '1',
        legendaFigura: '', credito: String(d.credito ?? PADRAO_CREDITO), etiqueta: String(d.etiqueta || '') },
      codigo: null,
    };
  }
  if (b.tipo === TIPO_BLOCO.FIGURA) {
    return {
      id: novoIdLinha(),
      figura: {
        // A largura escolhida no bloco vale na célula (o mesmo campo, do outro
        // lado do arrasto); sem ela, a célula nasce com a coluna inteira.
        imagem: String(d.imagem || ''), figuraLargura: String(d.figuraLargura || '1'),
      ...(d.tikz ? { tikz: String(d.tikz) } : {}),
        legendaFigura: String(d.legenda || ''), credito: String(d.credito ?? PADRAO_CREDITO),
        etiqueta: String(d.etiqueta || ''),
        // O tamanho da imagem viaja com ela: sem isso a célula que chega do
        // fluxo voltaria a ser medida errada até a imagem carregar.
        imagemLargura: Number(d.imagemLargura) || 0,
        imagemAltura: Number(d.imagemAltura) || 0,
      },
      codigo: null,
    };
  }
  if (b.tipo === TIPO_BLOCO.CODIGO) {
    return {
      id: novoIdLinha(),
      figura: null,
      codigo: {
        linguagem: String(d.linguagem || LINGUAGEM.JULIA), codigo: String(d.codigo || ''),
        creditoPrograma: String(d.credito ?? PADRAO_CREDITO),
      },
    };
  }
  return null;
}

/**
 * O caminho de volta: o bloco do fluxo equivalente a uma linha, para quando a
 * célula é arrastada para FORA da prancha. Devolve `{ tipo, dados }` ou null.
 */
export function blocoDaLinha(linha: LinhaPrancha | null | undefined): { tipo: string; dados: Record<string, unknown> } | null {
  if (linha?.figura) {
    const f = linha.figura;
    if (f.tipo === 'equacao') {
      return { tipo: TIPO_BLOCO.EQUACAO, dados: {
        latex: String(f.equacaoLatex || ''), numerada: 'nao', etiqueta: String(f.etiqueta || ''),
      } };
    }
    // A largura só vira campo quando DIFERE do padrão (a coluna inteira): o
    // bloco que sai da prancha sai igual ao que entrou, sem campo novo à toa.
    const largura = !f.figuraLargura || Number(f.figuraLargura) === 1 ? '' : String(f.figuraLargura);
    const dados: Record<string, unknown> = {
      imagem: f.imagem || '', legenda: f.legendaFigura || '',
      credito: f.credito ?? PADRAO_CREDITO, etiqueta: f.etiqueta || '',
      figuraLargura: largura,
    };
    if (f.tikz) dados.tikz = f.tikz;
    // O tamanho da imagem só viaja quando é conhecido — zero é "ainda não sei".
    if (Number(f.imagemLargura) > 0 && Number(f.imagemAltura) > 0) {
      dados.imagemLargura = Math.round(Number(f.imagemLargura));
      dados.imagemAltura = Math.round(Number(f.imagemAltura));
    }
    return { tipo: TIPO_BLOCO.FIGURA, dados };
  }
  if (linha?.codigo) {
    const c = linha.codigo;
    return {
      tipo: TIPO_BLOCO.CODIGO,
      dados: {
        linguagem: c.linguagem || LINGUAGEM.JULIA, titulo: '',
        credito: c.creditoPrograma ?? PADRAO_CREDITO, quebra: 'sim',
        codigo: c.codigo || '',
      },
    };
  }
  return null;
}

/**
 * Os blocos equivalentes a uma linha (0, 1 ou 2). A linha do modelo Livre pode
 * ter AS DUAS células, figura e código lado a lado: nesse caso saem dois blocos,
 * na ordem em que aparecem na página — assim arrastar a linha para fora da
 * prancha não perde nada.
 */
export function blocosDaLinha(linha: LinhaPrancha | null | undefined): Array<{ tipo: string; dados: Record<string, unknown> } | null> {
  if (!linha) return [];
  return [linha.figura ? { figura: linha.figura } : null, linha.codigo ? { codigo: linha.codigo } : null]
    .filter(Boolean)
    .map(blocoDaLinha);
}

/**
 * Campos que passaram a existir depois: sem eles o inspetor não grava a etiqueta
 * (`updateDados` só aceita chave que já existe na célula) — e o mesmo vale para
 * as dimensões da imagem, que o editor aprende sozinho depois de desenhar.
 */
function completarCelulas(linhas: LinhaPrancha[]): void {
  for (const linha of linhas) {
    if (!linha?.figura) continue;
    if (linha.figura.tipo === undefined) linha.figura.tipo = 'imagem';
    if (linha.figura.equacaoLatex === undefined) linha.figura.equacaoLatex = '';
    if (linha.figura.tipo === 'grafico') {
      const bruto = normalizarFigura(linha.figura.grafico || { tipo: 'contour_map', altura: 60, opcoes: {} });
      const tipo = bruto && TIPOS_DE_FIGURA.includes(bruto.tipo) ? bruto.tipo : 'contour_map';
      linha.figura.grafico = { tipo, altura: bruto?.altura || 60, opcoes: bruto?.opcoes || {} };
    }
    if (linha.figura.etiqueta === undefined) linha.figura.etiqueta = '';
    if (linha.figura.tipo === 'grafico' && !linha.figura.grafico) {
      linha.figura.grafico = { tipo: 'contour_map', altura: 60, opcoes: {} };
    }
    if (linha.figura.imagemLargura === undefined) linha.figura.imagemLargura = 0;
    if (linha.figura.imagemAltura === undefined) linha.figura.imagemAltura = 0;
  }
}

/** Documentos salvos antes da edição por linhas (ou antes dos modelos)
 *  continuam editáveis. */
export function normalizarPrancha(b: { id?: string; tipo?: string; dados?: Record<string, unknown> }): typeof b {
  if (b.tipo !== TIPO_BLOCO.PRANCHA) return b;
  const d = (b.dados ?? (b.dados = {})) as DadosPrancha;
  if (!MODELOS.some((m) => m.id === d.modelo)) d.modelo = MODELO.LIVRE;
  if (d.recorte === undefined) d.recorte = false;
  if (d.sangrar === undefined) d.sangrar = false;
  if (d.vao === undefined) d.vao = '';
  if (Array.isArray(d.linhas)) { completarCelulas(d.linhas); return b; }
  const temCodigoAntigo = !!String(d.codigo || '').trim();
  const linha = novaLinhaPrancha(temCodigoAntigo ? 'par' : 'figura');
  linha.figura = !temCodigoAntigo || String(d.imagem || '').trim()
    || String(d.legendaFigura || '').trim()
    ? {
      imagem: String(d.imagem || ''), figuraLargura: String(d.figuraLargura || '1'),
      ...(d.tikz ? { tikz: String(d.tikz) } : {}),
      legendaFigura: String(d.legendaFigura || ''), credito: String(d.credito ?? PADRAO_CREDITO),
      etiqueta: '',
    } : null;
  if (linha.codigo) linha.codigo = {
    linguagem: String(d.linguagem || 'Julia'), codigo: String(d.codigo || ''),
    creditoPrograma: String(d.creditoPrograma ?? PADRAO_CREDITO),
  };
  d.linhas = [linha];
  d.tema = temCodigoAntigo ? 'escuro' : 'claro';
  d.mostrarTitulo = !!String(d.numero || d.titulo || '').trim();
  return b;
}

Object.freeze(MODELO);
MODELOS.forEach((m) => Object.freeze(m));
Object.freeze(MODELOS);
