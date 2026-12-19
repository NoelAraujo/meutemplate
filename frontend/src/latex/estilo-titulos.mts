/**
 * O estilo real dos títulos de um projeto LaTeX, lido das páginas compiladas.
 *
 * Cada classe desenha o título do seu jeito (titlesec, tufte-book, KOMA…), então não há um
 * comando TeX que se possa medir no preâmbulo. O que existe é o resultado: o parser diz quais são
 * os títulos, as páginas dizem com que fonte, tamanho, cor e distância cada um foi impresso.
 *
 * Módulo puro: recebe blocos e devolve as chaves que `gerarCss` espera.
 */
import { TIPO_BLOCO } from '../constants.ts';
import {
  extrairSumarioLatex, mapearSumarioNasFolhas, normalizarTextoSumario, type BlocoComPosicao,
} from './sumario.mts';

export interface EstiloDosTitulos {
  medidas: Record<string, number>;
  /** `família,série,forma`, como o compilador informa a fonte do corpo. */
  fontes: Record<string, string>;
  cores: Record<string, string>;
  /** Títulos numerados no código cujo número a classe não imprime. */
  semNumero: string[];
  alinhamentos: Record<string, 'left' | 'center' | 'right'>;
  /** Como a classe escreve a parte: "Part", "Parte", "PART"… */
  palavraDaParte?: string;
}

interface LinhaImpressa {
  id: string; texto: string; pagina: number; x: number; y: number; size: number;
  font: string; color: string; alinhamento: string; fim: number; italico: boolean; bold: boolean; smallcaps: boolean;
}

const NIVEIS: Record<string, string> = {
  [TIPO_BLOCO.CAPITULO]: 'capitulo', [TIPO_BLOCO.SECAO]: 'secao',
  [TIPO_BLOCO.SUBSECAO]: 'subsecao', [TIPO_BLOCO.SUBSUBSECAO]: 'subsubsecao',
};
/** Campo do bloco Capa → nome do elemento no CSS. */
const CAMPOS_DA_CAPA = { titulo: 'titulo', etiqueta: 'autor', subtitulo: 'data', descricao: 'editora' } as const;
const PAGINAS_DA_CAPA = 3;
/** Entrelinha de um título de uma linha só, que a página não mostra. */
const ENTRELINHA = 1.2;
/** Parte da letra acima e abaixo da linha de base. */
const ACIMA = 0.75;
const ABAIXO = 0.25;
// `ptmb8t`, `phvbo8t`, `pplri9d`: fundição, família, peso e forma numa palavra só.
const NEGRITO = /\/BI?\b|bold|cmbx|^[a-z]{3}[bd]c?[a-z]?\d/iu;
const ITALICO = /\/B?I\b|italic|oblique|cmti|cmsl|cmbxti|^[a-z]{3}[a-z]c?[io]\d/iu;
const NUMERO_DE_TITULO = /^\s*(?:\p{L}+\s*)?(?:\d+(?:\.\d+)*|[IVXLC]+)[.):]?\s*$/u;
const ROTULO_DE_PARTE = /^\s*(\p{L}+)\s+(?:[IVXLC]+|\d+)[.:]?\s*$/u;

function linhasImpressas(blocos: readonly BlocoComPosicao[]): LinhaImpressa[] {
  return blocos.flatMap(({ id, dados }) => {
    const p = dados.posLatex as Record<string, unknown> | undefined;
    const texto = String(dados.texto ?? '');
    if (!p || !texto.trim() || p.latex || ![p.pagina, p.x, p.y, p.size].every(Number.isFinite)) return [];
    const font = String(p.font ?? '');
    return [{
      id, texto, alinhamento: Array.isArray(p.caixa) ? String(p.caixa[2] ?? '') : '',
      fim: Array.isArray(p.caixa) ? Number(p.caixa[1]) : NaN, pagina: Number(p.pagina), x: Number(p.x), y: Number(p.y), size: Number(p.size), font,
      color: /^[a-f0-9]{6}$/iu.test(String(p.color ?? '')) ? String(p.color) : '',
      italico: !!p.italico || ITALICO.test(font),
      bold: !!p.bold || NEGRITO.test(font),
      smallcaps: !!p.smallcaps,
    }];
  });
}

/** `"name:TeX Gyre Pagella/I:mode=base;…"` e `[lmroman10-bold]:+tlig;` → só o nome da fonte. */
const nomeDaFonte = (font: string): string =>
  font.replace(/^["\s]*(?:name:|file:)?\[?/u, '').split(/[/:\]"]/u)[0].replace(/[,;{}]/gu, ' ').trim();

const fonteDe = (l: LinhaImpressa): string =>
  `${nomeDaFonte(l.font)},${l.bold ? 'b' : 'm'},${l.smallcaps ? 'sc' : l.italico ? 'it' : 'n'}`;

/** O estilo mais comum entre as linhas; no empate, o maior, que o índice e o cabeçalho repetem menor. */
function maisComum(linhas: readonly LinhaImpressa[]): LinhaImpressa | undefined {
  const votos = new Map<string, { linha: LinhaImpressa; total: number }>();
  for (const linha of linhas) {
    const chave = [fonteDe(linha), linha.size, linha.color].join('|');
    const voto = votos.get(chave);
    if (voto) voto.total += 1; else votos.set(chave, { linha, total: 1 });
  }
  return [...votos.values()].sort((a, b) => b.total - a.total || b.linha.size - a.linha.size)[0]?.linha;
}

const mediana = (valores: readonly number[]): number | undefined =>
  [...valores].sort((a, b) => a - b)[Math.floor(valores.length / 2)];

const arredondar = (n: number): number => Number(n.toFixed(4));

/** O número saiu impresso? Na mesma linha, com outro corpo, ou acima ("Capítulo 1"). */
function temNumeroPorPerto(titulo: LinhaImpressa, linhas: readonly LinhaImpressa[], corpo: number): boolean {
  return linhas.some((l) => l.pagina === titulo.pagina && l.id !== titulo.id && NUMERO_DE_TITULO.test(l.texto)
    && (Math.abs(l.y - titulo.y) <= 1.5 ? l.x < titulo.x
      : l.y < titulo.y && titulo.y - l.y < titulo.size * 5 && l.size > corpo * 1.02));
}

export function medirTitulos(
  convertidos: readonly BlocoComPosicao[], impressos: readonly BlocoComPosicao[], medidasDaPagina: Record<string, number>,
): EstiloDosTitulos {
  const estilo: EstiloDosTitulos = { medidas: {}, fontes: {}, cores: {}, semNumero: [], alinhamentos: {} };
  const linhas = linhasImpressas(impressos);
  if (!linhas.length) return estilo;
  const { corpo = 0, entrelinha = 0, 'm-topo': topo = 0 } = medidasDaPagina;
  const anotar = (nome: string, linha: LinhaImpressa): void => {
    estilo.medidas[nome] = linha.size;
    estilo.medidas[`${nome}-ent`] = arredondar(linha.size * ENTRELINHA);
    estilo.fontes[nome] = fonteDe(linha);
    if (linha.color) estilo.cores[nome] = linha.color;
  };

  const ehCorpo = (l: LinhaImpressa): boolean =>
    Math.abs(l.size - corpo) < 0.3 && !l.bold && !l.italico && !l.smallcaps && !l.color;

  const porId = new Map(linhas.map((l) => [l.id, l]));
  const achados = new Map<string, Array<{ linha: LinhaImpressa; numerado: boolean; semNumero: boolean }>>();
  for (const entrada of mapearSumarioNasFolhas(extrairSumarioLatex(convertidos), impressos, corpo)) {
    const nivel = entrada.parte ? 'parte' : NIVEIS[entrada.tipo];
    const primeira = entrada.blocoId && porId.get(entrada.blocoId);
    if (!nivel || !primeira) continue;
    // "1.2 Título" pode vir em dois pedaços: o estilo é o do texto, não o do número.
    const linha = linhas.filter((l) => l.pagina === primeira.pagina && Math.abs(l.y - primeira.y) <= 0.5
      && Math.abs(l.size - primeira.size) <= 0.6).sort((a, b) => b.texto.length - a.texto.length)[0] ?? primeira;
    const lista = achados.get(nivel) ?? [];
    lista.push({
      linha, semNumero: !!entrada.semNumero, numerado: !!entrada.numerado || temNumeroPorPerto(linha, linhas, corpo),
    });
    achados.set(nivel, lista);
  }
  for (const [nivel, titulos] of achados) {
    const modelo = maisComum(titulos.map(({ linha }) => linha).filter((l) => !ehCorpo(l)));
    // Título que corre no parágrafo (`\paragraph`) casa com uma linha do texto: não diz estilo nenhum.
    if (!modelo) continue;
    anotar(nivel, modelo);
    if (nivel === 'parte') continue;
    const comNumeroNoCodigo = titulos.filter((t) => !t.semNumero);
    if (comNumeroNoCodigo.length && !comNumeroNoCodigo.some((t) => t.numerado)) estilo.semNumero.push(nivel);
  }

  const capitulo = estilo.medidas.capitulo;
  if (capitulo && corpo && entrelinha) {
    const sobraDoTitulo = (estilo.medidas['capitulo-ent'] - capitulo) / 2;
    const titulos = (achados.get('capitulo') ?? []).map(({ linha }) => linha).filter((l) => l.size === capitulo);
    const abaixo = titulos.flatMap((t) => {
      const y = Math.min(...linhas.filter((l) => l.pagina === t.pagina && l.y > t.y + 1 && Math.abs(l.size - corpo) < 0.6).map((l) => l.y));
      // Título em mais de uma linha: a distância não seria só o vão.
      const continua = linhas.some((l) => l.pagina === t.pagina && l.y > t.y + 1 && l.y < y && l.size === t.size);
      return Number.isFinite(y) && !continua ? [y - t.y] : [];
    });
    const vao = mediana(abaixo);
    // O vão de cima só existe quando o título abre página; a seção de um artigo vem no meio dela.
    const queAbrem = titulos.filter((t) => !linhas.some((l) =>
      l.pagina === t.pagina && l.y > topo && l.y < t.y - 1 && !NUMERO_DE_TITULO.test(l.texto)));
    const alto = queAbrem.length * 2 > titulos.length ? mediana(queAbrem.map((t) => t.y - topo)) : undefined;
    const depois = vao === undefined ? 0 : vao - sobraDoTitulo - capitulo * ABAIXO - (entrelinha - corpo) / 2 - corpo * ACIMA;
    const antes = alto === undefined ? 0 : alto - sobraDoTitulo - capitulo * ACIMA;
    if (depois > 0) estilo.medidas['abaixo-capitulo'] = arredondar(depois);
    if (antes > 0) estilo.medidas['capitulo-antes'] = arredondar(antes);
  }

  const tamanhoDaParte = estilo.medidas.parte;
  const partes = (achados.get('parte') ?? []).filter(({ linha }) => linha.size === tamanhoDaParte);
  if (partes.length) {
    const rotulos = partes.flatMap(({ linha, semNumero }) => {
      const acima = semNumero ? [] : linhas.filter((l) => l.pagina === linha.pagina && l.y < linha.y && linha.y - l.y < linha.size * 6
        && ROTULO_DE_PARTE.test(l.texto));
      const rotulo = acima.sort((a, b) => b.y - a.y)[0];
      return rotulo ? [{ rotulo, titulo: linha }] : [];
    });
    const modelo = maisComum(rotulos.map(({ rotulo }) => rotulo));
    const sobra = (nome: string): number => (estilo.medidas[`${nome}-ent`] - estilo.medidas[nome]) / 2;
    if (modelo) {
      anotar('rotulo-parte', modelo);
      estilo.palavraDaParte = ROTULO_DE_PARTE.exec(modelo.texto)![1];
      const vao = mediana(rotulos.map(({ rotulo, titulo }) => titulo.y - rotulo.y))!;
      const depois = vao - sobra('rotulo-parte') - modelo.size * ABAIXO - sobra('parte') - tamanhoDaParte * ACIMA;
      estilo.medidas['rotulo-parte-depois'] = arredondar(Math.max(0.1, depois)); // o CSS do documento recusa medida zero
    } else if (partes.some(({ semNumero }) => !semNumero)) estilo.semNumero.push('parte');
    const primeiro = modelo ? 'rotulo-parte' : 'parte';
    const altura = mediana((modelo ? rotulos.map(({ rotulo }) => rotulo) : partes.map(({ linha }) => linha)).map((l) => l.y - topo))!;
    const antes = altura - sobra(primeiro) - estilo.medidas[primeiro] * ACIMA;
    if (antes > 0) estilo.medidas['parte-antes'] = arredondar(antes);
    // A classe centra na coluna do texto; o cabeçalho do editor ocupa a mancha inteira.
    const direita = (medidasDaPagina['m-lat'] ?? 0) + (medidasDaPagina['mancha-w'] ?? 0) - partes[0].linha.fim;
    if (direita > 1) estilo.medidas['parte-direita'] = arredondar(direita);
    estilo.alinhamentos.parte = ({ c: 'center', r: 'right' } as const)[partes[0].linha.alinhamento as 'c' | 'r'] ?? 'left';
  }

  const capa = convertidos.find((b) => b.tipo === TIPO_BLOCO.CAPA);
  if (capa) {
    const iniciais = linhas.filter((l) => l.pagina < PAGINAS_DA_CAPA);
    for (const [campo, nome] of Object.entries(CAMPOS_DA_CAPA)) {
      const alvo = normalizarTextoSumario(capa.dados[campo]);
      if (!alvo) continue;
      const iguais = iniciais.filter((l) => {
        const texto = normalizarTextoSumario(l.texto);
        return texto === alvo || (texto.length >= 8 && alvo.startsWith(texto));
      });
      const maior = iguais.sort((a, b) => b.size - a.size)[0];
      if (maior) anotar(nome, maior);
    }
  }
  return estilo;
}
