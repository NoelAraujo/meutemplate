// filepath: web/src/ui/inspetor-folha.mts
// ============================================================================
// INSPETOR DA FOLHA DE ATIVIDADE — funções puras, sem DOM.
//
// A Folha guarda o cabeçalho e os blocos SEGUINTES (até o próximo folha ou
// capítulo) são o conteúdo dela. Aqui ficam as contas que o inspetor usa para:
//   * achar a folha dona de um bloco selecionado (a MESMA regra do paginador);
//   * listar as áreas do modelo daquela folha, com o rótulo amigável;
//   * desenhar as miniaturas dos modelos e os controles da área/modelo.
//
// O DOM e os eventos continuam em `inspetor.ts`; aqui só se monta HTML a partir
// de dados, para que o Node possa provar o que a tela vai mostrar.
// ============================================================================

import { infoDe, rotuloComInfo } from './inspetor-info.mts';
import { esc } from '../esc.ts';
import { TIPO_BLOCO } from '../constants.ts';
import {
  MODELOS_FOLHA, areaDoBloco, ehLimiteDaFolha, modeloDaFolha,
  type AreaDoModelo, type ModeloFolha,
} from '../blocks/folha-atividade.mts';

export interface BlocoComFolha {
  id?: string;
  tipo?: string;
  dados?: Record<string, unknown>;
}

type EntradaDeFolha = BlocoComFolha | ModeloFolha | string | null | undefined;

/**
 * A folha dona de `id`, ou null quando o bloco não é conteúdo de folha.
 *
 * A regra é a do paginador: o bloco está DEPOIS de um `folha`, sem outro
 * `folha` nem `capitulo` no meio. O próprio `folha`/`capitulo` não é conteúdo;
 * o primeiro bloco antes de qualquer folha também não. Buscar de trás para a
 * frente devolve sempre a folha mais próxima, que é a que consome o bloco.
 */
export function folhaDoBloco<T extends BlocoComFolha>(
  blocos: readonly T[], id: string | null | undefined,
): T | null {
  if (!id) return null;
  const indice = blocos.findIndex((b) => b.id === id);
  if (indice < 0) return null;
  const bloco = blocos[indice];
  if (ehLimiteDaFolha(bloco)) return null;
  for (let i = indice - 1; i >= 0; i -= 1) {
    const anterior = blocos[i];
    if (anterior.tipo === TIPO_BLOCO.FOLHA) return anterior;
    if (anterior.tipo === TIPO_BLOCO.CAPITULO) return null;
  }
  return null;
}

/**
 * As áreas do modelo da folha. Aceita o bloco `folha`, o próprio modelo (ou o
 * id dele): o modelo inválido/ausente cai em `caixas`, como no paginador —
 * a folha nunca fica sem área.
 */
export function areasDaFolha(folha: EntradaDeFolha): readonly AreaDoModelo[] {
  if (typeof folha === 'string') return modeloDaFolha(folha).areas;
  if (folha && typeof folha === 'object' && 'areas' in folha
      && Array.isArray((folha as ModeloFolha).areas)) {
    return (folha as ModeloFolha).areas;
  }
  return modeloDaFolha((folha as BlocoComFolha | null | undefined)?.dados?.modelo).areas;
}

/** Um retângulo da miniatura, em coordenadas do viewBox 40 × 55. */
interface RetanguloDaMiniatura {
  area: AreaDoModelo;
  x: number;
  y: number;
  w: number;
  h: number;
}

const LARGURA_MINIATURA = 40;
const ALTURA_MINIATURA = 55;
const MARGEM_MINIATURA = 1.5;
const VAO_MINIATURA = 2;

/**
 * Os retângulos das áreas na disposição de cada modelo (a mesma arranjo que o
 * CSS desenha na folha: caixas = largura total, colunas = lado a lado,
 * investigação = 2×2, mista = topo em duas colunas e base de largura total).
 */
function retangulosDoModelo(modelo: ModeloFolha): RetanguloDaMiniatura[] {
  const margem = MARGEM_MINIATURA;
  const vao = VAO_MINIATURA;
  const largura = LARGURA_MINIATURA - 2 * margem;
  const altura = ALTURA_MINIATURA - 2 * margem;
  const porId = new Map<string, AreaDoModelo>(modelo.areas.map((area) => [area.id, area]));
  const retangulo = (id: string, x: number, y: number, w: number, h: number): RetanguloDaMiniatura | null => {
    const area = porId.get(id);
    return area ? { area, x, y, w, h } : null;
  };
  const conhecidos: RetanguloDaMiniatura[] = [];
  if (modelo.id === 'caixas') {
    const unico = retangulo('a', margem, margem, largura, altura);
    if (unico) conhecidos.push(unico);
  } else if (modelo.id === 'colunas') {
    const w = (largura - vao) / 2;
    for (const [id, x] of [['a', margem], ['b', margem + w + vao]] as const) {
      const r = retangulo(id, x, margem, w, altura);
      if (r) conhecidos.push(r);
    }
  } else if (modelo.id === 'leitura') {
    // 0,9fr para o texto e 1,2fr para as atividades, como no CSS da folha.
    const uteis = largura - vao;
    const wA = uteis * (0.9 / 2.1);
    const wB = uteis - wA;
    const a = retangulo('a', margem, margem, wA, altura);
    const b = retangulo('b', margem + wA + vao, margem, wB, altura);
    if (a) conhecidos.push(a);
    if (b) conhecidos.push(b);
  } else if (modelo.id === 'investigacao') {
    const w = (largura - vao) / 2;
    const h = (altura - vao) / 2;
    const posicoes = [
      ['a', margem, margem],
      ['b', margem + w + vao, margem],
      ['c', margem, margem + h + vao],
      ['d', margem + w + vao, margem + h + vao],
    ] as const;
    for (const [id, x, y] of posicoes) {
      const r = retangulo(id, x, y, w, h);
      if (r) conhecidos.push(r);
    }
  } else if (modelo.id === 'mista') {
    const uteis = largura - vao;
    const wA = uteis * (1.2 / 2);
    const wB = uteis - wA;
    const hTopo = (altura - vao) * (30 / 51);
    const hBase = altura - vao - hTopo;
    const a = retangulo('a', margem, margem, wA, hTopo);
    const b = retangulo('b', margem + wA + vao, margem, wB, hTopo);
    const c = retangulo('c', margem, margem + hTopo + vao, largura, hBase);
    if (a) conhecidos.push(a);
    if (b) conhecidos.push(b);
    if (c) conhecidos.push(c);
  }
  if (conhecidos.length === modelo.areas.length && conhecidos.length > 0) return conhecidos;
  // Modelo novo/desconhecido: grade simples de duas colunas, uma célula por área.
  if (!modelo.areas.length) return [];
  const colunas = modelo.areas.length === 1 ? 1 : 2;
  const linhas = Math.max(1, Math.ceil(modelo.areas.length / colunas));
  const w = (largura - vao * (colunas - 1)) / colunas;
  const h = (altura - vao * (linhas - 1)) / linhas;
  return modelo.areas.map((area, i) => ({
    area,
    x: margem + (i % colunas) * (w + vao),
    y: margem + Math.floor(i / colunas) * (h + vao),
    w,
    h,
  }));
}

/** O valor numérico da miniatura com duas casas — estável para os testes. */
function n(valor: number): string {
  return valor.toFixed(2);
}

/** A miniatura SVG (~40 × 55) do modelo: um retângulo por área. */
export function svgDoModeloDaFolha(modelo: ModeloFolha): string {
  const retangulos = retangulosDoModelo(modelo);
  return `<svg class="folha-modelo-svg" viewBox="0 0 ${LARGURA_MINIATURA} ${ALTURA_MINIATURA}"`
    + ` width="${LARGURA_MINIATURA}" height="${ALTURA_MINIATURA}" aria-hidden="true" focusable="false">`
    + retangulos.map(({ area, x, y, w, h }) => `<rect class="folha-modelo-area"`
      + ` data-area="${esc(area.id)}" x="${n(x)}" y="${n(y)}"`
      + ` width="${n(w)}" height="${n(h)}" rx="1.5"/>`).join('')
    + '</svg>';
}

/**
 * O seletor visual de modelos no inspetor da folha — os mesmos cartões
 * `modelo`/`modelos` da Prancha, com a miniatura das áreas no lugar do mockup
 * de células. Trocar o modelo só muda `modelo`; o conteúdo e as áreas marcadas
 * continuam no documento.
 */
export function htmlDoSeletorDeModeloDaFolha(
  f: { label?: string; dica?: string }, v: unknown,
): string {
  const atual = modeloDaFolha(v).id;
  return `<div class="campo folha-seletor-modelo">${f.dica ? `<div class="rotulo-com-info"><label>${esc(f.label || 'Modelo da folha')}</label>${infoDe(f.dica)}</div>` : `<label>${esc(f.label || 'Modelo da folha')}</label>`}`
    + '<div class="modelos folha-modelos">'
    + MODELOS_FOLHA.map((m) => `<button type="button" class="modelo modelo-folha"`
      + ` data-modelo="${esc(m.id)}" aria-pressed="${m.id === atual}"`
      + ` title="${esc(m.descricao || m.rotulo)}">`
      + svgDoModeloDaFolha(m)
      + `<span class="modelo-nome">${esc(m.rotulo)}</span></button>`).join('')
    + '</div></div>';
}

/** O controle "Área da folha" para um bloco de conteúdo dentro de uma folha. */
export function htmlDaAreaDaFolha(folha: BlocoComFolha | null | undefined, bloco: BlocoComFolha): string {
  const areas = areasDaFolha(folha);
  if (!areas.length) return '';
  const modelo = modeloDaFolha(folha?.dados?.modelo);
  const atual = areaDoBloco(bloco, modelo);
  const titulo = String(folha?.dados?.titulo ?? '').trim();
  const opcoes = areas.map((area) => `<option value="${esc(area.id)}"`
    + `${area.id === atual ? ' selected' : ''}>${esc(area.rotulo)}</option>`).join('');
  return '<div class="campo folha-area-campo">'
    + rotuloComInfo('folha-area-select', 'Área da folha', `O bloco entra na área escolhida do modelo “${esc(modelo.rotulo)}”`
      + (titulo ? ` da folha “${esc(titulo)}”` : '') + '.')
    + `<select id="folha-area-select" class="campo" data-key="_area">${opcoes}</select></div>`;
}
