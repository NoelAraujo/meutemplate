/** Selo de capítulo aprovado; o estado é derivado comparando o hash do conteúdo atual. Sem DOM. */
export interface SeloAprovacao { capituloId: string; hash: string; aprovadoPor: string; aprovadoEm: string }
export type EstadoAprovacao = 'nao-aprovado' | 'aprovado' | 'editado-apos-aprovacao';
function estavel(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(estavel).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().filter(k => !k.startsWith('_')).map(k => `${JSON.stringify(k)}:${estavel((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}
/** Hash (FNV-1a 64 bits em hex) do conteúdo. Campos de dados que começam com "_" (revisões etc.) são ignorados em objetos. */
export function hashConteudo(conteudo: unknown): string {
  const s = typeof conteudo === 'string' ? conteudo : estavel(conteudo);
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c ^ (a & 0xff), 2246822519) >>> 0; }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
export function aprovarCapitulo(capituloId: string, hash: string, aprovadoPor: string, agora: Date = new Date()): SeloAprovacao {
  return { capituloId, hash, aprovadoPor, aprovadoEm: agora.toISOString() };
}
export function estadoAprovacao(selo: SeloAprovacao | undefined | null, hashAtual: string): EstadoAprovacao {
  if (!selo) return 'nao-aprovado';
  return selo.hash === hashAtual ? 'aprovado' : 'editado-apos-aprovacao';
}
export function estadosPorCapitulo(selos: readonly SeloAprovacao[] | undefined, hashes: Readonly<Record<string, string>>): Record<string, EstadoAprovacao> {
  const porId = new Map((selos ?? []).map(s => [s.capituloId, s]));
  return Object.fromEntries(Object.entries(hashes).map(([id, h]) => [id, estadoAprovacao(porId.get(id), h)]));
}
/** Remove o selo (orientador desfaz) ou reaprova após reler: substitui o selo do capítulo. */
export function substituirSelo(selos: readonly SeloAprovacao[] | undefined, novo: SeloAprovacao): SeloAprovacao[] {
  return [...(selos ?? []).filter(s => s.capituloId !== novo.capituloId), novo];
}
export function removerSelo(selos: readonly SeloAprovacao[] | undefined, capituloId: string): SeloAprovacao[] {
  return (selos ?? []).filter(s => s.capituloId !== capituloId);
}
