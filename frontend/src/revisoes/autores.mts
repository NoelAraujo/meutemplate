import type { AutorRevisao } from './modelo.mts';
/** Paleta estável por revisor (vários professores no mesmo documento). */
export const PALETA_REVISORES = ['#d9480f', '#1971c2', '#2f9e44', '#9c36b5', '#c2255c', '#0c8599', '#e67700', '#5c940d'] as const;
function hash(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const chave = (a: AutorRevisao) => (a.id || a.nome || '').trim().toLowerCase();
export function indiceCorAutor(a: AutorRevisao): number { return hash(chave(a)) % PALETA_REVISORES.length; }
export function corDoAutor(a: AutorRevisao): string { return PALETA_REVISORES[indiceCorAutor(a)]!; }
/** Atribui cores distintas (sem colisão enquanto couber na paleta) aos autores de um documento, em ordem estável. */
export function coresDosAutores(autores: readonly AutorRevisao[]): Map<string, string> {
  const unicos = [...new Map(autores.map(a => [chave(a), a])).values()].sort((a, b) => chave(a).localeCompare(chave(b)));
  const usados = new Set<number>(), mapa = new Map<string, string>();
  for (const a of unicos) {
    let i = indiceCorAutor(a);
    for (let t = 0; t < PALETA_REVISORES.length && usados.has(i) && usados.size < PALETA_REVISORES.length; t++) i = (i + 1) % PALETA_REVISORES.length;
    usados.add(i); mapa.set(a.id || a.nome, PALETA_REVISORES[i]!);
  }
  return mapa;
}
