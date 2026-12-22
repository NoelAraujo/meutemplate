/** Definição única de "capítulo" para revisão + leitura dos selos/rodadas gravados nos blocos. Puro, sem DOM. */
import { hashConteudo, type SeloAprovacao } from './aprovacao.mts';
import { lerRodadas, type Rodada } from './rodada.mts';

export interface BlocoCap { id: string; tipo: string; dados?: Record<string, unknown>; [k: string]: unknown }

/** Capítulo = bloco do tipo 'capitulo' (TIPO_BLOCO.CAPITULO). Título nível 1 NÃO conta: o editor só tem esse tipo. */
export const ehCapitulo = (b: { tipo: string }): boolean => b.tipo === 'capitulo';

/** Chave do selo, gravada em `dados` do próprio bloco do capítulo (viaja com o bloco: salvar, .ndjson, colaboração, desfazer). */
export const CHAVE_SELO = '_revisaoSelo';
/** Rodadas ficam no primeiro bloco do documento: `_revisaoRodada_<id>`. */
export const PREFIXO_RODADA = '_revisaoRodada_';

/** Grupos de blocos por capítulo (blocos antes do 1º capítulo não pertencem a nenhum). */
export function gruposPorCapitulo(blocos: readonly BlocoCap[]): Map<string, BlocoCap[]> {
  const g = new Map<string, BlocoCap[]>();
  let cap: string | undefined;
  for (const b of blocos) { if (ehCapitulo(b)) cap = b.id; if (cap) (g.get(cap) ?? g.set(cap, []).get(cap)!).push(b); }
  return g;
}
/** Mesmo cálculo de `capitulosAprovadosEditados` (hash do array de blocos do capítulo). */
export function hashesPorCapitulo(blocos: readonly BlocoCap[]): Record<string, string> {
  return Object.fromEntries([...gruposPorCapitulo(blocos)].map(([id, bs]) => [id, hashConteudo(bs)]));
}
export function lerSelos(blocos: readonly BlocoCap[]): SeloAprovacao[] {
  const out: SeloAprovacao[] = [];
  for (const b of blocos) {
    const s = b.dados?.[CHAVE_SELO] as Partial<SeloAprovacao> | undefined;
    if (ehCapitulo(b) && s && typeof s.hash === 'string' && typeof s.aprovadoPor === 'string' && typeof s.aprovadoEm === 'string')
      out.push({ capituloId: b.id, hash: s.hash, aprovadoPor: s.aprovadoPor, aprovadoEm: s.aprovadoEm });
  }
  return out;
}
export function lerRodadasDoDoc(blocos: readonly BlocoCap[]): Rodada[] {
  const brutas: unknown[] = [];
  for (const b of blocos) for (const [k, v] of Object.entries(b.dados ?? {})) if (k.startsWith(PREFIXO_RODADA)) brutas.push(v);
  const porId = new Map(lerRodadas(brutas).map(r => [r.id, r]));
  return lerRodadas([...porId.values()]);
}
