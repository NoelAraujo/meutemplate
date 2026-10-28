/**
 * Modelo puro de coordenadas para diagramas CUDA.
 *
 * `x` varia mais rápido; a linearização global é row-major sobre o domínio
 * global de threads. Nada aqui toca no DOM: o renderizador (SVG e TeX) lê este
 * modelo, e é por isso que ele roda no Node nos testes.
 */
export type Vetor3 = [number, number, number];

export interface ThreadCuda {
  block: Vetor3;
  local: Vetor3;
  global: Vetor3;
  indice: number;
  valida: boolean;
}

export interface ModeloCuda {
  dim: number;
  grid: Vetor3;
  bloco: Vetor3;
  n: number | null;
  threads: ThreadCuda[];
  total: number;
  erro: string;
}

/**
 * Métricas do desenho, em unidades do viewBox do SVG — FONTE ÚNICA.
 *
 * O renderizador (SVG e TeX) e a regra de proporção usam os MESMOS números:
 * antes cada um tinha a sua cópia e um ajuste de layout podia desalinhar o
 * limite de legibilidade do desenho real.
 */
export const MEDIDAS_CUDA = Object.freeze({
  celulaLargura: 42,
  celulaAltura: 34,
  vaoX: 9,
  vaoY: 16,
  topo: 34,
  alturaFatiaExtra: 24,
  proporcaoMaxima: 3,
  maxThreads: 64,
  maxBlocos: 16,
  maxPorEixo: 8,
  dimensaoMaxima: 64,
});

const DIMENSOES: Readonly<Record<string, number>> = Object.freeze({ '1D': 1, '2D': 2, '3D': 3 });
const EIXOS = 'xyz';

/** Inteiro positivo do formulário; vazio vale o padrão, inválido vale NaN. */
function inteiro(valor: unknown, padrao: number): number {
  const texto = String(valor ?? '').trim();
  if (texto === '') return padrao;
  return /^\d+$/u.test(texto) ? Number(texto) : Number.NaN;
}

function dimensao(valor: unknown, padrao: number): number {
  return DIMENSOES[String(valor)] || padrao;
}

const produto = (vetor: Vetor3): number => vetor[0] * vetor[1] * vetor[2];

/** Eixos acima da dimensão escolhida precisam valer 1, senão o autor perde dado. */
function eixoForaDaDimensao(vetor: Vetor3, dim: number, rotulo: string): string {
  for (let i = dim; i < 3; i += 1) {
    if (vetor[i] !== 1) {
      return `${rotulo}.${EIXOS[i]} está configurado, mas ${rotulo === 'gridDim' ? 'dimGrid' : 'dimBloco'} `
        + `é ${dim}D. Amplie ${rotulo === 'gridDim' ? 'dimGrid' : 'dimBloco'} para não perder esse eixo.`;
    }
  }
  return '';
}

/** Proporção altura/largura do desenho — a mesma conta do viewBox do SVG. */
export function proporcaoDoDesenho(grid: Vetor3, bloco: Vetor3): number {
  const m = MEDIDAS_CUDA;
  const altura = m.topo + grid[2] * bloco[2] * (grid[1] * (bloco[1] * m.celulaAltura + m.vaoY) + m.alturaFatiaExtra);
  const largura = grid[0] * bloco[0] * m.celulaLargura + grid[0] * m.vaoX + m.vaoX;
  return altura / largura;
}

/** O primeiro erro de configuração, ou '' quando o desenho é legível. */
function validarDesenho(grid: Vetor3, bloco: Vetor3, total: number, nInformado: string, n: number | null): string {
  const m = MEDIDAS_CUDA;
  if ([...grid, ...bloco].some((v) => !Number.isInteger(v) || v < 1 || v > m.dimensaoMaxima)) {
    return `Cada dimensão deve ser um inteiro entre 1 e ${m.dimensaoMaxima}.`;
  }
  if (produto(grid) > m.maxBlocos) {
    return `O desenho teria mais de ${m.maxBlocos} blocos visuais. Reduza o grid; nenhuma thread foi omitida.`;
  }
  if (total > m.maxThreads) {
    return `Diagrama com ${total} threads excede o limite visual de ${m.maxThreads}. `
      + 'Reduza as dimensões; nenhuma thread foi omitida.';
  }
  if (grid[0] * bloco[0] > m.maxPorEixo || grid[1] * bloco[1] > m.maxPorEixo || grid[2] * bloco[2] > m.maxPorEixo) {
    return `Um eixo teria mais de ${m.maxPorEixo} células e ficaria ilegível na coluna. `
      + 'Reduza as dimensões; nenhuma thread foi omitida.';
  }
  if (proporcaoDoDesenho(grid, bloco) > m.proporcaoMaxima) {
    return `A proporção do diagrama excederia ${m.proporcaoMaxima}:1 na coluna. `
      + 'Reduza os eixos ou separe o exemplo; nenhuma thread foi omitida.';
  }
  if (nInformado && n === null) return 'n deve ser um inteiro não negativo.';
  return '';
}

/** Índice global row-major: x varia primeiro, depois y, depois z. */
function indiceGlobal(global: Vetor3, grid: Vetor3, bloco: Vetor3): number {
  return global[0]
    + global[1] * grid[0] * bloco[0]
    + global[2] * grid[0] * bloco[0] * grid[1] * bloco[1];
}

function gerarThreads(grid: Vetor3, bloco: Vetor3, n: number | null): ThreadCuda[] {
  const threads: ThreadCuda[] = [];
  for (let bz = 0; bz < grid[2]; bz += 1) {
    for (let by = 0; by < grid[1]; by += 1) {
      for (let bx = 0; bx < grid[0]; bx += 1) {
        for (let tz = 0; tz < bloco[2]; tz += 1) {
          for (let ty = 0; ty < bloco[1]; ty += 1) {
            for (let tx = 0; tx < bloco[0]; tx += 1) {
              const global: Vetor3 = [bx * bloco[0] + tx, by * bloco[1] + ty, bz * bloco[2] + tz];
              const indice = indiceGlobal(global, grid, bloco);
              threads.push({
                block: [bx, by, bz], local: [tx, ty, tz], global, indice,
                valida: n === null || indice < n,
              });
            }
          }
        }
      }
    }
  }
  return threads;
}

export function modeloCuda(d: Record<string, unknown> = {}): ModeloCuda {
  const dimLegada = dimensao(d.dimensao, 1);
  const dimGrid = dimensao(d.dimGrid, dimLegada);
  const dimBloco = dimensao(d.dimBloco, dimLegada);
  const dim = Math.max(dimGrid, dimBloco);
  const grid: Vetor3 = [inteiro(d.gridX, 1), inteiro(d.gridY, 1), inteiro(d.gridZ, 1)];
  const bloco: Vetor3 = [inteiro(d.blocoX, 1), inteiro(d.blocoY, 1), inteiro(d.blocoZ, 1)];

  const erroDeEixo = eixoForaDaDimensao(grid, dimGrid, 'gridDim')
    || eixoForaDaDimensao(bloco, dimBloco, 'blockDim');
  if (erroDeEixo) return { dim, grid, bloco, n: null, threads: [], total: 0, erro: erroDeEixo };

  for (let i = dimGrid; i < 3; i += 1) grid[i] = 1;
  for (let i = dimBloco; i < 3; i += 1) bloco[i] = 1;

  const total = produto(grid) * produto(bloco);
  const nInformado = String(d.n ?? '').trim();
  const n = nInformado && /^\d+$/u.test(nInformado) ? Number(nInformado) : null;
  const erro = validarDesenho(grid, bloco, total, nInformado, n);
  return { dim, grid, bloco, n, threads: erro ? [] : gerarThreads(grid, bloco, n), total, erro };
}

/** O rótulo da célula, conforme o modo de exibição escolhido. */
function rotuloDaThread(thread: ThreadCuda, modo: string, dim: number, rotuloTrabalho: string): string {
  const bloco = thread.block.slice(0, dim).join(',');
  const local = thread.local.slice(0, dim).join(',');
  if (modo === 'estrutura') return `b${bloco}/t${local}`;
  if (modo === 'trabalho') return `${rotuloTrabalho} ${thread.indice}`;
  return `b${bloco}·t${local}\ni=${thread.indice}`;
}

export function desenhoCuda(d: Record<string, unknown> = {}) {
  const modelo = modeloCuda(d);
  const destaques = new Set(String(d.destaques ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  const modo = String(d.modo || 'indices');
  const rotuloTrabalho = String(d.rotuloTrabalho || 'elemento');
  const cells = modelo.threads.map((thread) => ({
    ...thread,
    destaque: destaques.has(String(thread.indice)),
    label: rotuloDaThread(thread, modo, modelo.dim, rotuloTrabalho),
  }));
  const fatias = Array.from(
    { length: modelo.dim === 3 ? modelo.grid[2] * modelo.bloco[2] : 1 },
    (_, z) => z,
  );
  return { ...modelo, cells, modo, fatias };
}
