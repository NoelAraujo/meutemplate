/** Abas do editor LaTeX: lista de caminhos, na ordem da tela. Regra pura, sem DOM. */

/** Abre ao lado da aba atual; arquivo já aberto fica onde está. */
export function abrirAba(abas: readonly string[], caminho: string, atual = ''): string[] {
  if (abas.includes(caminho)) return [...abas];
  const i = abas.indexOf(atual);
  return i < 0 ? [...abas, caminho] : [...abas.slice(0, i + 1), caminho, ...abas.slice(i + 1)];
}

/** Aba que assume quando `caminho` fecha: a da direita ou, na ponta, a da esquerda. */
export function vizinha(abas: readonly string[], caminho: string): string | undefined {
  const i = abas.indexOf(caminho);
  return i < 0 ? undefined : abas[i + 1] ?? abas[i - 1];
}

/** Leva a aba `de` para o lugar em que está `para`. */
export function reordenarAba(abas: readonly string[], de: string, para: string): string[] {
  const destino = abas.indexOf(para);
  if (destino < 0 || !abas.includes(de) || de === para) return [...abas];
  const outras = abas.filter((aba) => aba !== de);
  outras.splice(destino, 0, de);
  return outras;
}

/** Nome de cada aba; arquivos de mesmo nome ganham a pasta, para não se confundirem. */
export function rotulosDasAbas(abas: readonly string[]): Array<{ caminho: string; nome: string; pasta: string }> {
  const partes = abas.map((caminho) => ({ caminho, nome: caminho.slice(caminho.lastIndexOf('/') + 1), pasta: caminho.slice(0, Math.max(0, caminho.lastIndexOf('/'))) }));
  return partes.map((aba) => (partes.filter(({ nome }) => nome === aba.nome).length > 1 ? aba : { ...aba, pasta: '' }));
}

/** Onde a pessoa deixou um arquivo: o cursor, a linha do topo (posição no texto) e quantos px dela já subiram. */
export interface Lugar { cursor: number; topo: number; desvio: number }
export type Lugares = Record<string, Lugar>;
export interface AbasGuardadas { de: string; abas: string[]; atual: string; lugares?: Lugares }
const MAXIMO_DE_PROJETOS = 12;

export function lerAbas(json: string | null, de: string): AbasGuardadas | undefined {
  try {
    const lista: unknown = JSON.parse(json ?? '[]');
    const achada = Array.isArray(lista) ? (lista as Partial<AbasGuardadas>[]).find((item) => item?.de === de) : undefined;
    if (!achada || !Array.isArray(achada.abas)) return undefined;
    return { de, abas: achada.abas.filter((aba) => typeof aba === 'string'), atual: typeof achada.atual === 'string' ? achada.atual : '', ...(achada.lugares && typeof achada.lugares === 'object' ? { lugares: achada.lugares } : {}) };
  } catch { return undefined; }
}

export function lerLugares(guardadas: AbasGuardadas | undefined): Lugares {
  const valido = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  return Object.fromEntries(Object.entries(guardadas?.lugares ?? {})
    .filter(([, lugar]) => lugar && valido(lugar.cursor) && lugar.cursor >= 0 && valido(lugar.topo) && lugar.topo >= 0 && valido(lugar.desvio)));
}

/** O projeto mexido por último vem na frente; os mais antigos saem. */
export function guardarAbas(json: string | null, novas: AbasGuardadas): string {
  let lista: unknown = [];
  try { lista = JSON.parse(json ?? '[]'); } catch { /* registro estragado: recomeça */ }
  const outras = Array.isArray(lista) ? (lista as Partial<AbasGuardadas>[]).filter((item) => item && item.de !== novas.de) : [];
  return JSON.stringify([novas, ...outras].slice(0, MAXIMO_DE_PROJETOS));
}
