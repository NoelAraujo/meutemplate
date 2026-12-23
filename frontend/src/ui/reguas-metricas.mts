// Métricas puras das réguas de leitura: conversões cm/mm, formatação,
// posições de marcas e de projeção. Sem DOM — a parte visual fica em
// reguas-pagina.ts.

export const PX_POR_CM_CSS = 96 / 2.54; // 37.79527559055118 px por cm no padrão CSS
export const ESPESSURA_REGUA = 24;

export type UnidadeRegua = 'cm' | 'mm';

export interface MargensCm {
  topo: number;
  base: number;
  esq: number;
  dir: number;
  temMancha: boolean;
}

export function formatarMedida(cm: number, unidade: UnidadeRegua, comUnidade = true): string {
  if (unidade === 'mm') {
    const v = Math.round(cm * 10);
    return comUnidade ? `${v} mm` : String(v);
  }
  const v = cm.toFixed(1).replace('.', ',');
  return comUnidade ? `${v} cm` : v;
}

/** Margem do template: valor exato (1,75 cm; 17,5 mm), sem zeros sobrando. */
export function formatarMargem(cm: number, unidade: UnidadeRegua): string {
  if (unidade === 'mm') return `${String(Math.round(cm * 100) / 10).replace('.', ',')} mm`;
  const v = cm.toFixed(2).replace(/0$/u, '').replace('.', ',');
  return `${v} cm`;
}

export function formatarMarca(cm: number, unidade: UnidadeRegua): string {
  if (unidade === 'mm') return String(Math.round(cm * 10));
  return Number.isInteger(cm) ? String(cm) : cm.toFixed(1).replace('.', ',');
}

export interface MarcaRegua {
  posicao: number;
  tamanho: number;
  forte: boolean;
  opacidade: number;
  tipoRotulo: 'inicio' | 'interior' | 'fim' | null;
  rotulo: string | null;
}

/** Marcas (traços) da régua e os rótulos que aparecem junto delas. */
export function marcasDaRegua(
  totalCm: number,
  pxPorCm: number,
  unidade: UnidadeRegua,
  eixo: 'h' | 'v',
): MarcaRegua[] {
  const compPx = totalCm * pxPorCm;
  const mostrarMm = pxPorCm >= 24 && totalCm <= 40;
  const passoCm = totalCm > 45 ? 5 : (unidade === 'mm' && pxPorCm < 22 ? 2 : 1);
  const limiteRotulo = eixo === 'h' ? totalCm - 0.35 : totalCm - 0.5;
  const maxDecimos = Math.round(totalCm * 10);
  const marcas: MarcaRegua[] = [];

  for (let d = 0; d <= maxDecimos; d++) {
    const cm = d / 10;
    const posBruta = cm * pxPorCm;
    const ehInicio = d === 0;
    const ehFim = d === maxDecimos;
    const ehInteiro = d % 10 === 0;
    const ehMeio = !ehInteiro && d % 5 === 0;

    if (!ehInteiro && !ehMeio && !ehFim && !mostrarMm) continue;
    if (totalCm > 45 && !ehInteiro && !ehFim) continue;

    const posicao = ehInicio ? 0.5 : (ehFim ? +(compPx - 0.5).toFixed(2) : +posBruta.toFixed(2));
    const forte = ehInteiro || ehFim;
    const tamanho = forte ? 8 : (ehMeio ? 5 : 3);
    const opacidade = forte ? 0.92 : (ehMeio ? 0.65 : 0.42);

    let tipoRotulo: MarcaRegua['tipoRotulo'] = null;
    if (ehInicio) tipoRotulo = 'inicio';
    else if (ehInteiro && cm < limiteRotulo && (Math.round(cm) % passoCm === 0)) tipoRotulo = 'interior';
    else if (eixo === 'h' && ehFim) tipoRotulo = 'fim';
    const rotulo = tipoRotulo === null
      ? null
      : formatarMarca(tipoRotulo === 'fim' ? totalCm : cm, unidade);

    marcas.push({ posicao, tamanho, forte, opacidade, tipoRotulo, rotulo });
  }

  return marcas;
}

export function limitarAoPapel(valor: number, tamanho: number): number {
  return Math.max(0, Math.min(tamanho, valor));
}

export interface RetanguloElemento {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface RetanguloPapel {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Retângulo do objeto recortado nas bordas do papel (coordenadas relativas). */
export function recortarNoPapel(elemento: RetanguloElemento, papel: RetanguloPapel) {
  const x1 = Math.max(0, elemento.left - papel.left);
  const x2 = Math.min(papel.width, elemento.right - papel.left);
  const y1 = Math.max(0, elemento.top - papel.top);
  const y2 = Math.min(papel.height, elemento.bottom - papel.top);
  return { x1, x2, y1, y2, largura: Math.max(0, x2 - x1), altura: Math.max(0, y2 - y1) };
}

export function caixaDoArraste(x0: number, y0: number, x: number, y: number) {
  const left = Math.min(x0, x);
  const top = Math.min(y0, y);
  const largura = Math.abs(x - x0);
  const altura = Math.abs(y - y0);
  return { left, top, largura, altura };
}

export function posicaoDoBadge(x1: number, y1: number, larguraPapel: number) {
  return {
    left: Math.max(6, Math.min(larguraPapel - 180, x1)),
    top: Math.max(6, y1 - 26),
  };
}

/** Largura e altura da mancha útil (cm), sem deixar valores negativos. */
export function dimensoesUteis(larguraCm: number, alturaCm: number, margens: MargensCm) {
  return {
    largura: Math.max(0, larguraCm - margens.esq - margens.dir),
    altura: Math.max(0, alturaCm - margens.topo - margens.base),
  };
}

export function porcentagemDaMancha(wCm: number, larguraCm: number, margens: MargensCm): number {
  const utilW = margens.temMancha
    ? Math.max(0.1, larguraCm - margens.esq - margens.dir)
    : larguraCm;
  return Math.min(100, Math.round((wCm / utilW) * 100));
}

export function margensEmCm(
  larguraPx: number,
  alturaPx: number,
  x: number,
  y: number,
  larguraMancha: number,
  alturaMancha: number,
): MargensCm {
  return {
    topo: Math.max(0, y / PX_POR_CM_CSS),
    esq: Math.max(0, x / PX_POR_CM_CSS),
    dir: Math.max(0, (larguraPx - (x + larguraMancha)) / PX_POR_CM_CSS),
    base: Math.max(0, (alturaPx - (y + alturaMancha)) / PX_POR_CM_CSS),
    temMancha: true,
  };
}

export function margensEmPx(margens: MargensCm, pxPorCm: number) {
  return {
    topo: margens.topo * pxPorCm,
    base: margens.base * pxPorCm,
    esq: margens.esq * pxPorCm,
    dir: margens.dir * pxPorCm,
  };
}

export function dimensoesDoPapel(larguraPx: number, alturaPx: number) {
  return {
    larguraCm: Math.max(1, larguraPx / PX_POR_CM_CSS),
    alturaCm: Math.max(1, alturaPx / PX_POR_CM_CSS),
  };
}

export function pxPorCmDaEscala(larguraRenderPx: number, larguraCm: number): number {
  return larguraRenderPx / larguraCm;
}

export function ladoDaFolha({
  modoLadoALado,
  larguraPaginas,
  larguraFolha,
  centroFolha,
  centroPaginas,
}: {
  modoLadoALado: boolean;
  larguraPaginas: number;
  larguraFolha: number;
  centroFolha: number;
  centroPaginas: number;
}): 'esq' | 'dir' {
  return (modoLadoALado && larguraPaginas > larguraFolha * 1.35 && centroFolha > centroPaginas)
    ? 'dir'
    : 'esq';
}

export function chaveSvgDaFolha(
  larguraCm: number,
  alturaCm: number,
  pxPorCm: number,
  lado: 'esq' | 'dir',
  unidade: UnidadeRegua,
): string {
  return `${larguraCm.toFixed(2)}|${alturaCm.toFixed(2)}|${pxPorCm.toFixed(2)}|${lado}|${unidade}`;
}
