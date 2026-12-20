/**
 * Sumário de um projeto importado do LaTeX.
 *
 * No import compilado ("manter as N páginas"), o documento vira blocos posicionais
 * (`paragrafo`/`figura` com `dados.posLatex`) e os blocos semânticos de título são
 * descartados. A estrutura de títulos do parser fica então em `metadados`
 * (`sumarioLatex`) e é mapeada, na hora de mostrar o Sumário/Contorno, para as
 * linhas posicionais que a produziram.
 *
 * Módulo puro: não toca no DOM nem no estado. Recebe os blocos e o metadado.
 */
import { TIPO_BLOCO } from '../constants.ts';
import { pecasDoBloco } from './paragrafo-impresso.mts';

export const CHAVE_SUMARIO_LATEX = 'sumarioLatex';

const CHAVES_DA_IMPORTACAO_LATEX = ['folhasLatex', 'tracosLatex', CHAVE_SUMARIO_LATEX, 'cssLatex', 'importacaoLatex'] as const;

/**
 * O documento está mesmo nas folhas posicionais da importação compilada?
 * Sem pelo menos um bloco com `posLatex`, o paginador volta ao fluxo normal;
 * o Sumário e o Contorno precisam fazer a mesma escolha que ele.
 */
export function temFolhasPosicionaisLatex(
  metadados: unknown,
  blocos: readonly { dados?: Record<string, unknown> }[],
): boolean {
  const meta = metadados as Record<string, unknown> | null | undefined;
  const total = Number(meta?.folhasLatex);
  return Number.isInteger(total) && total > 0 && total <= 500
    && blocos.some((bloco) => !!bloco.dados?.posLatex);
}

/**
 * Metadados para começar outro projeto: preserva os dados acadêmicos, mas
 * descarta o que só descrevia a importação anterior (folhas, sumário, CSS,
 * arquivos originais e traços). Sem isso um projeto novo herdaria o Sumário
 * do documento que estava aberto.
 */
export function semMetadadosDeImportacaoLatex(metadados: unknown): Record<string, unknown> {
  if (!metadados || typeof metadados !== 'object' || Array.isArray(metadados)) return {};
  const copia = { ...(metadados as Record<string, unknown>) };
  for (const chave of CHAVES_DA_IMPORTACAO_LATEX) delete copia[chave];
  return copia;
}

const NIVEIS: Record<string, number> = {
  [TIPO_BLOCO.CAPA]: 1,
  [TIPO_BLOCO.CAPITULO]: 1,
  [TIPO_BLOCO.SECAO]: 2,
  [TIPO_BLOCO.SUBSECAO]: 3,
  [TIPO_BLOCO.SUBSUBSECAO]: 4,
  [TIPO_BLOCO.SUBSUBSUBSECAO]: 4,
};

export interface BlocoComPosicao {
  id: string;
  tipo: string;
  dados: Record<string, unknown>;
}

export interface EntradaSumarioLatex {
  id: string;
  tipo: string;
  nivel: number;
  titulo: string;
  semNumero?: boolean;
  parte?: string;
  numero?: string;
  prefixo?: string;
  etiqueta?: string;
  arquivo?: string;
  linha?: number;
  _posTextual?: unknown;
  /** Página da folha compilada (0-based), quando o mapeamento encontrou o título. */
  pagina?: number;
  /** Bloco posicional da linha do título: é o alvo do clique e do destaque. */
  blocoId?: string;
  /** O título aparece numerado no PDF compilado? `false` mantém o título sem número. */
  numerado?: boolean;
}

export function normalizarTextoSumario(texto: unknown): string {
  return String(texto ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/gu, '')
    // O logotipo \LaTeX sai como "LaTeX" no fonte do autor e como "LT X" na
    // captura do PDF (a letra A é elevada e vira um fragmento separado).
    .replace(/latex/giu, 'ltx')
    .replace(/L\s*T\s*X/giu, 'ltx')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();
}

/** Títulos já convertidos para blocos do editor, na ordem do documento. */
export function extrairSumarioLatex(
  blocos: readonly { id: string; tipo: string; dados: Record<string, unknown> }[],
  origens?: Record<string, { arquivo: string; linha: number }>,
): EntradaSumarioLatex[] {
  const entradas: EntradaSumarioLatex[] = [];
  for (const bloco of blocos) {
    const nivel = NIVEIS[bloco.tipo];
    if (!nivel) continue;
    const d = bloco.dados ?? {};
    const titulo = bloco.tipo === TIPO_BLOCO.CAPA
      ? String(d.titulo || d.etiqueta || 'Capa')
      : String(d.titulo || '');
    if (!titulo.trim()) continue;
    const origem = origens?.[bloco.id];
    entradas.push({
      id: `sumario-latex-${entradas.length}`,
      tipo: bloco.tipo,
      nivel,
      titulo,
      ...(d.semNumero ? { semNumero: true } : {}),
      ...(d.parte ? { parte: String(d.parte) } : {}),
      ...(d.numero ? { numero: String(d.numero) } : {}),
      ...(d.prefixo ? { prefixo: String(d.prefixo) } : {}),
      ...(d.etiqueta ? { etiqueta: String(d.etiqueta) } : {}),
      ...(d._posTextual ? { _posTextual: d._posTextual } : {}),
      ...(origem ? { arquivo: origem.arquivo, linha: origem.linha } : {}),
    });
  }
  return entradas;
}

export function serializarSumarioLatex(entradas: readonly EntradaSumarioLatex[]): string {
  return JSON.stringify(entradas);
}

function lerEntradas(metadados: unknown): { chave: string; entradas: EntradaSumarioLatex[] } | null {
  const valor = (metadados as Record<string, unknown> | null | undefined)?.[CHAVE_SUMARIO_LATEX];
  if (typeof valor === 'string') {
    if (!valor.trim()) return null;
    try {
      const entradas = JSON.parse(valor);
      return Array.isArray(entradas) ? { chave: valor, entradas } : null;
    } catch { return null; }
  }
  if (Array.isArray(valor)) {
    return { chave: JSON.stringify(valor), entradas: valor as EntradaSumarioLatex[] };
  }
  return null;
}

interface Fragmento { id: string; x: number; y: number; size: number; bold: boolean; texto: string }
interface Linha { pagina: number; y: number; frags: Fragmento[] }
interface Candidato { pagina: number; y: number; x: number; size: number; score: number; blocoId: string; numerado: boolean }

function numeroDaFonte(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : NaN;
}

function montarLinhas(blocos: readonly BlocoComPosicao[]): Linha[] {
  const porPagina = new Map<number, Fragmento[]>();
  for (const { texto, pos, id } of blocos.flatMap((bloco) => pecasDoBloco(bloco).map((peca) => ({ ...peca, id: bloco.id })))) {
    if (pos.latex) continue;
    const pagina = numeroDaFonte(pos.pagina);
    const x = numeroDaFonte(pos.x);
    const y = numeroDaFonte(pos.y);
    const size = numeroDaFonte(pos.size);
    if (![pagina, x, y, size].every(Number.isFinite)) continue;
    if (!texto.trim()) continue;
    const lista = porPagina.get(pagina) ?? [];
    lista.push({ id, x, y, size, bold: !!pos.bold, texto });
    porPagina.set(pagina, lista);
  }
  const linhas: Linha[] = [];
  for (const [pagina, frags] of [...porPagina.entries()].sort((a, b) => a[0] - b[0])) {
    frags.sort((a, b) => a.y - b.y || a.x - b.x);
    let atual: Linha | null = null;
    for (const frag of frags) {
      // A mesma linha do PDF pode chegar em fragmentos (troca de fonte, elevação,
      // número). Tolerância de meio ponto em y junta só o que é da mesma linha.
      if (!atual || Math.abs(frag.y - atual.y) > 0.5) {
        atual = { pagina, y: frag.y, frags: [] };
        linhas.push(atual);
      }
      atual.frags.push(frag);
    }
  }
  for (const linha of linhas) linha.frags.sort((a, b) => a.x - b.x);
  return linhas;
}

function tamanhoDoCorpo(blocos: readonly BlocoComPosicao[]): number {
  const contagem = new Map<number, { linhas: number; caracteres: number }>();
  for (const { texto, pos } of blocos.flatMap(pecasDoBloco)) {
    const size = numeroDaFonte(pos.size);
    if (!Number.isFinite(size)) continue;
    const atual = contagem.get(size) ?? { linhas: 0, caracteres: 0 };
    atual.linhas += 1;
    atual.caracteres += texto.length;
    contagem.set(size, atual);
  }
  let melhor = 0;
  let maisLinhas = -1;
  let maisCaracteres = -1;
  for (const [size, { linhas, caracteres }] of contagem) {
    if (linhas > maisLinhas || (linhas === maisLinhas && caracteres > maisCaracteres)) {
      melhor = size; maisLinhas = linhas; maisCaracteres = caracteres;
    }
  }
  return melhor || 10;
}

/**
 * Procura o título nas linhas compiladas. O PDF pode trazer:
 *  · o título sozinho ("Introdução");
 *  · o número antes ("1 Introdução" ou "1.2 Revisão");
 *  · o título seguido do número de página (índice/ cabeçalho corrido);
 *  · o título quebrado em mais de uma linha.
 * A pontuação prefere tipografia de título (tamanho acima do corpo, negrito);
 * o índice e o cabeçalho corrido, com o mesmo corpo do texto, perdem.
 */
function candidatosDoTitulo(alvo: string, linhas: readonly Linha[], corpo: number): Candidato[] {
  const saida: Candidato[] = [];
  if (!alvo) return saida;
  for (let i = 0; i < linhas.length; i++) {
    const inicio = linhas[i];
    const frag0 = inicio.frags[0];
    if (!frag0) continue;
    if (frag0.size < corpo * 0.85) continue;
    const size0 = frag0.size;
    let norm = '';
    let blocoId = '';
    let maxSize = size0;
    let negrito = false;
    let encerrado = false;
    for (let j = i; j < linhas.length && j < i + 3 && !encerrado; j++) {
      const linha = linhas[j];
      if (!linha.frags.length) continue;
      if (j > i) {
        const anterior = linhas[j - 1];
        if (Math.abs(linha.y - anterior.y) > size0 * 4.5) break;
      }
      for (const frag of linha.frags) {
        if (Math.abs(frag.size - size0) > 0.6) continue;
        if (!blocoId) blocoId = frag.id;
        maxSize = Math.max(maxSize, frag.size);
        negrito = negrito || frag.bold;
        norm += normalizarTextoSumario(frag.texto);
        const extra = norm.length - alvo.length;
        if (extra < 0) continue;
        if (extra > 12) { encerrado = true; break; }
        let base = 0;
        let numerado = false;
        if (norm === alvo) base = 1000;
        else if (norm.endsWith(alvo)) { base = 700; numerado = extra > 0; }
        else if (norm.startsWith(alvo)) base = 650;
        else continue;
        saida.push({
          pagina: inicio.pagina,
          y: inicio.y,
          x: inicio.frags[0].x,
          size: maxSize,
          score: base + (maxSize - corpo) * 100 + (negrito ? 30 : 0),
          blocoId,
          numerado,
        });
      }
    }
  }
  return saida;
}

function depois(c: Candidato, previo: Candidato | null): boolean {
  if (!previo) return true;
  if (c.pagina !== previo.pagina) return c.pagina > previo.pagina;
  if (c.y > previo.y + 0.5) return true;
  return Math.abs(c.y - previo.y) <= 0.5 && c.x > previo.x + 0.1;
}

/**
 * Mapas os títulos do parser para a página/bloco posicional correspondente.
 * Sem mapeamento possível, a entrada continua no Sumário (sem página).
 */
export function mapearSumarioNasFolhas(
  entradas: readonly EntradaSumarioLatex[],
  blocos: readonly BlocoComPosicao[],
  corpoConhecido?: number,
): EntradaSumarioLatex[] {
  if (!entradas.length) return [];
  if (entradas.every((e) => e.pagina !== undefined && e.blocoId)) return entradas.map((e) => ({ ...e }));
  const linhas = montarLinhas(blocos);
  if (!linhas.length) return entradas.map((e) => ({ ...e }));
  const corpo = Number.isFinite(corpoConhecido) && (corpoConhecido as number) > 0
    ? corpoConhecido as number : tamanhoDoCorpo(blocos);
  const saida: EntradaSumarioLatex[] = [];
  let previo: Candidato | null = null;
  for (const entrada of entradas) {
    const alvo = normalizarTextoSumario(entrada.titulo);
    const todos = candidatosDoTitulo(alvo, linhas, corpo);
    if (!todos.length) { saida.push({ ...entrada }); continue; }
    const seguintes = todos.filter((c) => depois(c, previo));
    const pool = seguintes.length ? seguintes : todos;
    pool.sort((a, b) => b.score - a.score || a.pagina - b.pagina || a.y - b.y);
    const melhor = pool[0];
    if (!melhor) { saida.push({ ...entrada }); continue; }
    previo = melhor;
    saida.push({
      ...entrada,
      pagina: melhor.pagina,
      blocoId: melhor.blocoId,
      numerado: melhor.numerado,
    });
  }
  return saida;
}

const CSS_DO_DOCUMENTO = /--(corpo|capitulo|secao|subsecao|subsubsecao)\s*:\s*([0-9.]+)pt/gu;

function corpoDoCss(css: string): number | undefined {
  for (const m of css.matchAll(CSS_DO_DOCUMENTO)) {
    if (m[1] === 'corpo') return Number(m[2]);
  }
  return undefined;
}

function cssDosMetadados(metadados: unknown): string {
  const meta = metadados as Record<string, unknown> | null | undefined;
  if (!meta?.folhasLatex) return '';
  if (typeof meta.cssLatex === 'string' && meta.cssLatex) return meta.cssLatex;
  const origem = meta.importacaoLatex as Record<string, unknown> | null | undefined;
  return typeof origem?.cssOriginal === 'string' ? origem.cssOriginal : '';
}

/**
 * Projetos importados antes de o Sumário guardar a estrutura (ou cujo .tex não
 * está ao alcance) ainda têm as linhas posicionais e o CSS com as medidas
 * tipográficas do LaTeX. As linhas na altura de capítulo/seção/subseção viram
 * a estrutura, sem adivinhar tamanhos iguais aos do corpo do texto.
 */
export function derivarSumarioDasFolhas(
  css: string,
  blocos: readonly BlocoComPosicao[],
): EntradaSumarioLatex[] {
  if (!css) return [];
  const medidas = new Map<string, number>();
  for (const m of css.matchAll(CSS_DO_DOCUMENTO)) medidas.set(m[1], Number(m[2]));
  const corpo = medidas.get('corpo') ?? 0;
  const niveis: Array<[number, number]> = [];
  for (const [nivel, chave] of [[1, 'capitulo'], [2, 'secao'], [3, 'subsecao'], [4, 'subsubsecao']] as const) {
    const tamanho = medidas.get(chave);
    if (Number.isFinite(tamanho) && (tamanho as number) > corpo * 1.02) niveis.push([nivel, tamanho as number]);
  }
  if (!niveis.length) return [];
  const linhas = montarLinhas(blocos);
  if (!linhas.length) return [];
  const tipos = ['', TIPO_BLOCO.CAPITULO, TIPO_BLOCO.SECAO, TIPO_BLOCO.SUBSECAO, TIPO_BLOCO.SUBSUBSECAO];
  const sizes = (linha: Linha): number => Math.max(...linha.frags.map((f) => f.size));
  const nivelDe = (tamanho: number): number | null => {
    const achado = niveis.find(([, esperado]) => Math.abs(esperado - tamanho) <= 0.35);
    return achado ? achado[0] : null;
  };
  const saida: EntradaSumarioLatex[] = [];
  let i = 0;
  while (i < linhas.length) {
    const linha = linhas[i];
    const nivel = linha.frags.length ? nivelDe(sizes(linha)) : null;
    if (!nivel) { i += 1; continue; }
    const partes: Linha[] = [linha];
    let j = i + 1;
    while (j < linhas.length) {
      const proxima = linhas[j];
      if (proxima.pagina !== linha.pagina || nivelDe(sizes(proxima)) !== nivel) break;
      const distancia = proxima.y - linhas[j - 1].y;
      if (distancia <= 0 || distancia > sizes(proxima) * 1.9) break;
      partes.push(proxima);
      j += 1;
    }
    const bruto = partes
      .map((l) => l.frags.map((f) => f.texto.trim()).filter(Boolean).join(' '))
      .join(' ')
      .replace(/\s+/gu, ' ')
      .trim();
    if (!bruto) { i = j; continue; }
    const comNumero = /^([0-9]+(?:\.[0-9]+)*)[.)]?\s+(.+)$/u.exec(bruto);
    const titulo = comNumero ? comNumero[2].trim() : bruto;
    if (titulo) {
      saida.push({
        id: `sumario-folha-${saida.length}`,
        tipo: tipos[nivel],
        nivel,
        titulo,
        pagina: linha.pagina,
        blocoId: linha.frags[0].id,
        numerado: !!comNumero,
        ...(comNumero ? { numero: comNumero[1] } : {}),
      });
    }
    i = j;
  }
  return saida;
}

let ultimaLeitura: {
  blocos: readonly BlocoComPosicao[];
  chave: string;
  entradas: EntradaSumarioLatex[];
} | null = null;

/** Entradas do metadado já mapeadas para os blocos posicionais do documento. */
export function entradasDoSumarioLatex(
  metadados: unknown,
  blocos: readonly BlocoComPosicao[],
): EntradaSumarioLatex[] {
  const lido = lerEntradas(metadados);
  if (lido) {
    // Metadado presente (mesmo vazio) é a resposta do import; o fallback por
    // CSS só atende projetos antigos, anteriores a esta chave.
    if (!lido.entradas.length) return [];
    if (ultimaLeitura && ultimaLeitura.blocos === blocos && ultimaLeitura.chave === lido.chave) {
      return ultimaLeitura.entradas;
    }
    const corpo = corpoDoCss(cssDosMetadados(metadados));
    const entradas = mapearSumarioNasFolhas(lido.entradas, blocos, corpo);
    ultimaLeitura = { blocos, chave: lido.chave, entradas };
    return entradas;
  }
  const css = cssDosMetadados(metadados);
  if (!css) return [];
  const chave = `folhas:${css}`;
  if (ultimaLeitura && ultimaLeitura.blocos === blocos && ultimaLeitura.chave === chave) {
    return ultimaLeitura.entradas;
  }
  const entradas = derivarSumarioDasFolhas(css, blocos);
  ultimaLeitura = { blocos, chave, entradas };
  return entradas;
}
