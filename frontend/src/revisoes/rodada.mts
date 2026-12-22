import type { AutorRevisao } from './modelo.mts';
export interface AlvoRodada { tipo: 'capitulo' | 'bloco'; id: string }
/** Recado do aluno + foco da rodada de revisão. */
export interface Rodada { id: string; numero: number; autor: AutorRevisao; recado: string; alvos: AlvoRodada[]; criadaEm: string }
export function criarRodada(e: { numero: number; autor: AutorRevisao; recado?: string; alvos?: readonly AlvoRodada[] }, agora: Date = new Date()): Rodada {
  const vistos = new Set<string>(), alvos: AlvoRodada[] = [];
  for (const a of e.alvos ?? []) { const k = `${a.tipo}:${a.id}`; if (a.id && !vistos.has(k)) { vistos.add(k); alvos.push({ tipo: a.tipo, id: a.id }); } }
  return { id: `rodada-${e.numero}`, numero: e.numero, autor: { ...e.autor }, recado: (e.recado ?? '').trim(), alvos, criadaEm: agora.toISOString() };
}
/** Lê rodadas de dados desconhecidos (documento antigo ⇒ lista vazia). */
export function lerRodadas(bruto: unknown): Rodada[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.filter((r): r is Rodada => !!r && typeof r.id === 'string' && typeof r.numero === 'number' && typeof r.recado === 'string' && Array.isArray(r.alvos))
    .sort((a, b) => a.numero - b.numero);
}
export function rodadaAtual(rodadas: readonly Rodada[]): Rodada | undefined { return rodadas.reduce<Rodada | undefined>((m, r) => !m || r.numero > m.numero ? r : m, undefined); }
export function proximoNumeroRodada(rodadas: readonly Rodada[]): number { return (rodadaAtual(rodadas)?.numero ?? 0) + 1; }
/** Um bloco está no foco se está listado ou pertence a um capítulo listado. Sem rodada/alvos ⇒ tudo em foco. */
export function blocoEmFoco(r: Rodada | undefined, blocoId: string, capituloId?: string): boolean {
  if (!r || r.alvos.length === 0) return true;
  return r.alvos.some(a => (a.tipo === 'bloco' && a.id === blocoId) || (a.tipo === 'capitulo' && a.id === capituloId));
}
