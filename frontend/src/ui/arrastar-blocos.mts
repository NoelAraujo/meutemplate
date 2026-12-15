// Parte pura de mover blocos: devolve a nova lista (e a `_area`), sem tocar no DOM.
import {
  areaDoBloco, conteudoDepoisDaFolha, ehLimiteDaFolha, modeloDaFolha, type BlocoComFolha,
} from '../blocks/folha-atividade.mts';
import { posicaoNoFimDaArea } from './area-folha.mts';

export interface BlocoMovivel extends BlocoComFolha { id?: string; tipo?: string }

export type Destino =
  | { onde: 'antes'; alvoId: string }
  | { onde: 'depois'; alvoId: string }
  | { onde: 'fimDaArea'; folhaId: string; area: string };

/** A folha que contém o bloco no índice `i` (ele é conteúdo dela), ou -1. */
export function indiceDaFolhaDe<T extends BlocoMovivel>(blocos: readonly T[], i: number): number {
  for (let k = i - 1; k >= 0; k -= 1) {
    if (blocos[k].tipo === 'folha') return conteudoDepoisDaFolha(blocos, k).fim > i ? k : -1;
    if (ehLimiteDaFolha(blocos[k])) return -1;
  }
  return -1;
}

/** Tira o bloco (e, se for uma folha, o conteúdo dela junto) da lista. */
function destacar<T extends BlocoMovivel>(blocos: readonly T[], id: string) {
  const i = blocos.findIndex((b) => b.id === id);
  if (i < 0) return null;
  const fim = blocos[i].tipo === 'folha' ? conteudoDepoisDaFolha(blocos, i).fim : i + 1;
  return { movidos: blocos.slice(i, fim), resto: [...blocos.slice(0, i), ...blocos.slice(fim)] };
}

/**
 * Move `id` para o destino. Cair dentro de uma área de folha grava `_area`;
 * sair do conteúdo de uma folha remove `_area`. Devolve null se nada muda.
 */
export function moverBloco<T extends BlocoMovivel>(blocos: readonly T[], id: string, destino: Destino): T[] | null {
  const tirado = destacar(blocos, id);
  if (!tirado) return null;
  const { movidos, resto } = tirado;
  const ehFolha = movidos[0].tipo === 'folha';
  let indice: number;
  let areaPedida: string | null = null;   // área escolhida pelo destino (cair numa área, ou ao lado de um bloco dela)

  if (destino.onde === 'fimDaArea') {
    const f = resto.findIndex((b) => b.id === destino.folhaId);
    if (f < 0 || ehFolha) return null;
    indice = posicaoNoFimDaArea(resto, f, destino.area);
    areaPedida = destino.area;
  } else {
    const a = resto.findIndex((b) => b.id === destino.alvoId);
    if (a < 0) return null;
    indice = destino.onde === 'antes' ? a : a + 1;
    const alvo = resto[a];
    const folhaDoAlvo = alvo.tipo === 'folha' ? -1 : indiceDaFolhaDe(resto, a);
    if (folhaDoAlvo >= 0) areaPedida = areaDoBloco(alvo, modeloDaFolha(resto[folhaDoAlvo].dados?.modelo));
  }

  const montada = [...resto.slice(0, indice), ...movidos, ...resto.slice(indice)];
  const igual = montada.length === blocos.length && montada.every((b, k) => b === blocos[k]);
  if (igual) return null;
  if (ehFolha) return montada;

  // O bloco ficou dentro do conteúdo de alguma folha? Então carrega a `_area`; senão perde.
  const j = indice;
  const folha = indiceDaFolhaDe(montada, j);
  const dados = { ...(movidos[0].dados ?? {}) } as Record<string, unknown>;
  if (folha >= 0) {
    const modelo = modeloDaFolha(montada[folha].dados?.modelo);
    dados._area = areaPedida && modelo.areas.some((x) => x.id === areaPedida) ? areaPedida : areaDoBloco(movidos[0], modelo);
  } else delete dados._area;
  montada[j] = { ...movidos[0], dados } as T;
  return montada;
}

/** Alt+↑/↓: um passo. Dentro de uma folha anda entre os blocos da área e depois cruza para a área vizinha. */
export function moverUmPasso<T extends BlocoMovivel>(blocos: readonly T[], id: string, direcao: -1 | 1): T[] | null {
  const i = blocos.findIndex((b) => b.id === id);
  if (i < 0) return null;
  const folha = blocos[i].tipo === 'folha' ? -1 : indiceDaFolhaDe(blocos, i);
  if (folha >= 0) {
    const modelo = modeloDaFolha(blocos[folha].dados?.modelo);
    const areas = modelo.areas.map((a) => a.id);
    const minha = areaDoBloco(blocos[i], modelo);
    const { inicio, fim } = conteudoDepoisDaFolha(blocos, folha);
    const vizinhos = blocos.slice(inicio, fim).filter((b) => b.id !== id && areaDoBloco(b, modelo) === minha);
    const posicao = blocos.slice(inicio, fim).filter((b) => areaDoBloco(b, modelo) === minha).findIndex((b) => b.id === id);
    const alvo = vizinhos[posicao + (direcao === 1 ? 0 : -1)];
    if (alvo) return moverBloco(blocos, id, direcao === 1 ? { onde: 'depois', alvoId: alvo.id! } : { onde: 'antes', alvoId: alvo.id! });
    const outra = areas[areas.indexOf(minha) + direcao];
    if (outra) return moverBloco(blocos, id, { onde: 'fimDaArea', folhaId: blocos[folha].id!, area: outra });
    // Saiu da folha pelo limite: segue o passo normal no documento.
  }
  const ant = blocos[i + direcao];
  if (!ant) return null;
  if (blocos[i].tipo === 'folha') return moverBloco(blocos, id, direcao === -1 ? { onde: 'antes', alvoId: ant.id! } : { onde: 'depois', alvoId: ant.id! });
  return moverBloco(blocos, id, direcao === -1 ? { onde: 'antes', alvoId: ant.id! } : { onde: 'depois', alvoId: ant.id! });
}
