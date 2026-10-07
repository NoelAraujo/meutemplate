// filepath: web/src/ui/figura-gerador-cena.mts
// ============================================================================
// A GEOMETRIA DA CENA 3D, projetada à mão.
//
// O plano de controle manda uma cena SIMPLES — `pontos` (vértices), `esferas`
// (átomos, rótulos) e `arestas` (ligações). Não é um arquivo de malha: é uma
// lista de bolinhas e palitos, e é assim que as sete capacidades `3d.*` a
// descrevem.
//
// Por que não Three.js (que o mockup usava por CDN):
//
//   1. o editor é offline-first e não carrega CDN nenhuma — uma capacidade que
//      só funciona com internet não é uma capacidade do produto;
//   2. três.js são ~600 kB para desenhar esferas e cilindros que cabem em cem
//      linhas de projeção;
//   3. e o principal: o editor precisa de um RETRATO (PNG) para o PDF. Um
//      `<canvas>` 2D dá o retrato e a vista viva com o MESMO código, sem
//      contexto WebGL, sem limite de contextos e sem `preserveDrawingBuffer` —
//      a razão de o mockup ter de destruir o visualizador ao fechar o modal.
//
// Este módulo é PURO: recebe a cena e os ângulos, devolve o que desenhar em
// coordenadas de tela. Quem pinta é `figura-gerador-cena.ts`, e é por isso que
// a projeção (o pedaço que erra em silêncio, com sinal trocado) tem teste.
// ============================================================================

/** Uma cena, como `POST /api/cloud/v1/3d/geometria` a devolve. */
export interface Cena {
  titulo?: string;
  legenda?: string;
  /** Vértices, em unidades do mundo. */
  pontos?: number[][];
  esferas?: Array<{ i?: number; r?: number; cor?: number[]; rotulo?: string }>;
  arestas?: Array<{ de?: number; para?: number; cor?: number[]; largura?: number }>;
}

/** Uma esfera já em coordenadas de tela. */
export interface EsferaNaTela {
  x: number;
  y: number;
  r: number;
  cor: string;
  rotulo: string;
  z: number;
}

/** Uma aresta já em coordenadas de tela. */
export interface ArestaNaTela {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  largura: number;
  cor: string;
  z: number;
}

export interface CenaNaTela {
  esferas: EsferaNaTela[];
  arestas: ArestaNaTela[];
  /** `false` quando a cena não tinha nenhum ponto: quem pinta avisa em vez de sumir. */
  temGeometria: boolean;
}

export interface OpcoesDeProjecao {
  /** Largura do quadro, em px de CSS. */
  largura: number;
  /** Altura do quadro, em px de CSS. */
  altura: number;
  /** `[x, y, z]` em graus, na ordem em que o widget de rotação os oferece. */
  rotacao?: number[] | null;
  /** Multiplicador do enquadramento. `1` faz a cena caber com folga. */
  zoom?: number;
}

const COR_PADRAO = '#8892b0';
const RAIO_MINIMO_MUNDO = 0.06;
const ARESTA_MINIMA_MUNDO = 0.02;

/** `[r, g, b]` do serviço → uma cor de CSS. Valor estranho cai no cinza-azulado. */
export function corDoServico(cor: unknown): string {
  if (!Array.isArray(cor) || cor.length < 3) return COR_PADRAO;
  const canais = cor.slice(0, 3).map((c) => {
    const n = Number(c);
    if (!Number.isFinite(n)) return null;
    return Math.max(0, Math.min(255, Math.round(n)));
  });
  if (canais.some((c) => c === null)) return COR_PADRAO;
  return `rgb(${canais.join(',')})`;
}

/** Graus → radianos. */
function rad(graus: number): number {
  return (Number(graus) || 0) * (Math.PI / 180);
}

/**
 * Gira um ponto: primeiro em X (inclinar), depois Y (girar), depois Z (rolar).
 *
 * A ordem é a do widget de rotação, que apresenta os três eixos nessa
 * sequência — trocá-la faria o controle mentir sobre o que cada eixo faz.
 */
export function girarPonto(
  ponto: readonly number[],
  rotacao: readonly number[] | null | undefined,
): [number, number, number] {
  let [x, y, z] = [Number(ponto?.[0]) || 0, Number(ponto?.[1]) || 0, Number(ponto?.[2]) || 0];
  const [rx, ry, rz] = [rad(rotacao?.[0] ?? 0), rad(rotacao?.[1] ?? 0), rad(rotacao?.[2] ?? 0)];

  if (rx) {
    const c = Math.cos(rx); const s = Math.sin(rx);
    [y, z] = [y * c - z * s, y * s + z * c];
  }
  if (ry) {
    const c = Math.cos(ry); const s = Math.sin(ry);
    [x, z] = [x * c + z * s, -x * s + z * c];
  }
  if (rz) {
    const c = Math.cos(rz); const s = Math.sin(rz);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  return [x, y, z];
}

/**
 * O centro e o fator que normalizam a cena.
 *
 * Normalizar é o que faz a mesma projeção servir para um cubo de lado 3 e para
 * uma superfície de 8×8: sem isso, uma cena pequena vira um ponto no meio da
 * tela e uma grande sai pelos cantos. O maior lado vira 10 unidades de mundo —
 * a mesma escala que o mockup usava, para o enquadramento não mudar de lugar.
 */
export function normalizar(cena: Cena | null | undefined): {
  centro: [number, number, number];
  escala: number;
} {
  const pontos = Array.isArray(cena?.pontos) ? cena.pontos : [];
  if (!pontos.length) return { centro: [0, 0, 0], escala: 1 };
  const eixo = (i: number): [number, number] => {
    const valores = pontos.map((p) => Number(p?.[i]) || 0);
    return [Math.min(...valores), Math.max(...valores)];
  };
  const [x0, x1] = eixo(0);
  const [y0, y1] = eixo(1);
  const [z0, z1] = eixo(2);
  const maior = Math.max(x1 - x0, y1 - y0, z1 - z0, 0.5);
  return {
    centro: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    escala: 10 / maior,
  };
}

/**
 * Projeta a cena para a tela.
 *
 * A câmera fica em `+z` olhando para a origem, a uma distância fixa de 22
 * unidades de mundo (o objeto tem ~10): é o que dá a perspectiva suave do
 * mockup sem exigir campo de visão configurável. A ordem de pintura sai daqui
 * também — quem está mais LONGE (z menor) primeiro —, e é isso que faz uma
 * esfera da frente tapar a de trás.
 */
export function projetarCena(
  cena: Cena | null | undefined,
  { largura, altura, rotacao = null, zoom = 1 }: OpcoesDeProjecao,
): CenaNaTela {
  const l = Math.max(1, Number(largura) || 1);
  const a = Math.max(1, Number(altura) || 1);
  const pontos = Array.isArray(cena?.pontos) ? cena.pontos : [];
  const vazio: CenaNaTela = { esferas: [], arestas: [], temGeometria: false };
  if (!pontos.length) return vazio;

  const { centro, escala } = normalizar(cena);
  const k = (Math.min(l, a) / 14) * (Number(zoom) || 1);
  const DISTANCIA = 22;

  const projetar = (ponto: readonly number[]): { x: number; y: number; z: number; persp: number } => {
    const mundo: [number, number, number] = [
      ((Number(ponto?.[0]) || 0) - centro[0]) * escala,
      ((Number(ponto?.[1]) || 0) - centro[1]) * escala,
      ((Number(ponto?.[2]) || 0) - centro[2]) * escala,
    ];
    const [x, y, z] = girarPonto(mundo, rotacao);
    // `z` positivo é perto da câmera: a perspectiva cresce com ele.
    const persp = DISTANCIA / (DISTANCIA - z);
    return { x: l / 2 + x * persp * k, y: a / 2 - y * persp * k, z, persp };
  };

  const esferas: EsferaNaTela[] = [];
  for (const esfera of Array.isArray(cena?.esferas) ? cena.esferas : []) {
    const origem = pontos[Number(esfera?.i)];
    if (!origem) continue;
    const tela = projetar(origem);
    const raioMundo = Math.max(RAIO_MINIMO_MUNDO, (Number(esfera?.r) || 0.1) * escala);
    esferas.push({
      x: tela.x,
      y: tela.y,
      r: Math.max(1.5, raioMundo * tela.persp * k),
      cor: corDoServico(esfera?.cor),
      rotulo: String(esfera?.rotulo ?? ''),
      z: tela.z,
    });
  }

  const arestas: ArestaNaTela[] = [];
  for (const aresta of Array.isArray(cena?.arestas) ? cena.arestas : []) {
    const de = pontos[Number(aresta?.de)];
    const para = pontos[Number(aresta?.para)];
    if (!de || !para) continue;
    const p1 = projetar(de);
    const p2 = projetar(para);
    const raioMundo = Math.max(ARESTA_MINIMA_MUNDO, (Number(aresta?.largura) || 2) * 0.022);
    arestas.push({
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      // O mockup desenhava um cilindro de raio `raioMundo`; no papel o que
      // aparece é a espessura — o diâmetro.
      largura: Math.max(0.8, raioMundo * 2 * ((p1.persp + p2.persp) / 2) * k),
      cor: corDoServico(aresta?.cor),
      z: (p1.z + p2.z) / 2,
    });
  }

  // Longe primeiro: o pintor tapa o que já foi pintado.
  arestas.sort((um, outro) => um.z - outro.z);
  esferas.sort((um, outro) => um.z - outro.z);

  return { esferas, arestas, temGeometria: true };
}

/**
 * Os ângulos que o widget de rotação deve mostrar, a partir do padrão do
 * catálogo. Sempre três números — um catálogo que declare dois não pode fazer o
 * controle desaparecer.
 */
export function rotacaoInicial(padrao: unknown): [number, number, number] {
  const lista = Array.isArray(padrao) ? padrao : [];
  const ler = (i: number): number => {
    const n = Number(lista[i]);
    return Number.isFinite(n) ? n : 0;
  };
  return [ler(0), ler(1), ler(2)];
}
