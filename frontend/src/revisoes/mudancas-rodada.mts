/** Destaca o que mudou desde a rodada anterior: diff por bloco e por palavras. Puro, sem DOM. */
import { hashConteudo, estadoAprovacao, type SeloAprovacao } from './aprovacao.mts';
export interface BlocoDoc { id: string; tipo: string; dados?: Record<string, unknown>; [k: string]: unknown }
export interface DocRodada { blocks?: readonly BlocoDoc[] }
export type TipoMudanca = 'novo' | 'removido' | 'alterado' | 'igual';
/** Trecho NOVO (a pintar de verde) em `campo`, offsets [inicio, fim) no texto ATUAL. */
export interface TrechoNovo { campo: string; inicio: number; fim: number }
export interface MudancaBloco { id: string; tipo: TipoMudanca; capituloId?: string; trechos: TrechoNovo[]; camposAlterados: string[] }
export interface OpcoesRodadas { /** Define início de capítulo; padrão: tipo 'capitulo' ou título nível 1. */ ehCapitulo?: (b: BlocoDoc) => boolean }
const LIMITE_TOKENS = 2000;
const ignorar = (k: string) => k.startsWith('_revisao');
function padraoCapitulo(b: BlocoDoc): boolean {
  return b.tipo === 'capitulo' || (['titulo', 'secao', 'heading'].includes(b.tipo) && (b.dados?.nivel === 1 || b.dados?.level === 1));
}
function limpar(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(limpar);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !ignorar(k)).map(([k, x]) => [k, limpar(x)]));
  return v;
}
/** Campos de texto (caminho → string), ignorando _revisao*. */
function textos(dados: unknown, prefixo = '', saida: Record<string, string> = {}): Record<string, string> {
  if (typeof dados === 'string') saida[prefixo] = dados;
  else if (Array.isArray(dados)) dados.forEach((x, i) => textos(x, `${prefixo}[${i}]`, saida));
  else if (dados && typeof dados === 'object') for (const [k, x] of Object.entries(dados)) if (!ignorar(k)) textos(x, prefixo ? `${prefixo}.${k}` : k, saida);
  return saida;
}
function tokens(s: string): { t: string; i: number }[] {
  return Array.from(s.matchAll(/\s+|[^\s]+/g), m => ({ t: m[0], i: m.index! }));
}
/** Intervalos do texto `depois` que não existem em `antes` (LCS por palavras; vizinhos unidos). */
export function trechosNovos(antes: string, depois: string): Array<[number, number]> {
  if (antes === depois) return [];
  const a = tokens(antes), b = tokens(depois);
  if (!b.length) return [];
  if (a.length > LIMITE_TOKENS || b.length > LIMITE_TOKENS) return [[0, depois.length]];
  const n = a.length, m = b.length, w = m + 1;
  const L = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i * w + j] = a[i].t === b[j].t ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
  const novo = new Array<boolean>(m).fill(true);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i].t === b[j].t) { novo[j] = false; i++; j++; }
    else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) i++; else j++;
  }
  const r: Array<[number, number]> = [];
  for (let j = 0; j < m; j++) {
    if (!novo[j]) continue;
    const ini = b[j].i; const fim = b[j].i + b[j].t.length;
    // espaço só entre dois tokens novos entra no mesmo intervalo; espaço isolado não é destaque
    if (/^\s+$/.test(b[j].t) && (j === 0 || !novo[j - 1] || j === m - 1 || !novo[j + 1])) continue;
    const ult = r[r.length - 1];
    if (ult && ult[1] === ini) ult[1] = fim; else r.push([ini, fim]);
  }
  return r;
}
/** Compara a rodada anterior com a atual, bloco a bloco (ordem: atuais, depois removidos). */
export function compararRodadas(docAnterior: DocRodada | null | undefined, docAtual: DocRodada | null | undefined, op: OpcoesRodadas = {}): MudancaBloco[] {
  const ant = docAnterior?.blocks ?? [], atu = docAtual?.blocks ?? [];
  const ehCap = op.ehCapitulo ?? padraoCapitulo;
  const antPorId = new Map(ant.map(b => [b.id, b]));
  const out: MudancaBloco[] = [];
  const capDe = new Map<string, string>();
  let cap: string | undefined;
  for (const b of [...atu]) { if (ehCap(b)) cap = b.id; if (cap) capDe.set(b.id, cap); }
  for (const b of atu) {
    const capituloId = capDe.get(b.id), o = antPorId.get(b.id);
    if (!o) { out.push({ id: b.id, tipo: 'novo', capituloId, trechos: Object.entries(textos(b.dados)).filter(([, t]) => t).map(([campo, t]) => ({ campo, inicio: 0, fim: t.length })), camposAlterados: [] }); continue; }
    if (o.tipo === b.tipo && hashConteudo(limpar(o.dados ?? {})) === hashConteudo(limpar(b.dados ?? {}))) { out.push({ id: b.id, tipo: 'igual', capituloId, trechos: [], camposAlterados: [] }); continue; }
    const ta = textos(o.dados), tb = textos(b.dados), trechos: TrechoNovo[] = [];
    for (const [campo, t] of Object.entries(tb)) for (const [inicio, fim] of trechosNovos(ta[campo] ?? '', t)) trechos.push({ campo, inicio, fim });
    const la = limpar(o.dados ?? {}) as Record<string, unknown>, lb = limpar(b.dados ?? {}) as Record<string, unknown>;
    const camposAlterados = [...new Set([...Object.keys(la), ...Object.keys(lb)])].filter(k => hashConteudo(la[k] ?? null) !== hashConteudo(lb[k] ?? null)).sort();
    out.push({ id: b.id, tipo: 'alterado', capituloId, trechos, camposAlterados });
  }
  const ids = new Set(atu.map(b => b.id));
  for (const o of ant) if (!ids.has(o.id)) out.push({ id: o.id, tipo: 'removido', trechos: [], camposAlterados: [] });
  return out;
}
export interface ResumoCapitulo { capituloId: string; novos: number; removidos: number; alterados: number; total: number }
/** Blocos mudados por capítulo (blocos antes do 1º capítulo ficam em ''). Só capítulos com mudança. */
export function resumirMudancas(mudancas: readonly MudancaBloco[]): ResumoCapitulo[] {
  const m = new Map<string, ResumoCapitulo>();
  for (const x of mudancas) {
    if (x.tipo === 'igual') continue;
    const id = x.capituloId ?? '';
    const r = m.get(id) ?? { capituloId: id, novos: 0, removidos: 0, alterados: 0, total: 0 };
    if (x.tipo === 'novo') r.novos++; else if (x.tipo === 'removido') r.removidos++; else r.alterados++;
    r.total++; m.set(id, r);
  }
  return [...m.values()];
}
/** Capítulos com selo de aprovação cujo conteúdo atual difere do aprovado (hash dos blocos do capítulo). */
export function capitulosAprovadosEditados(docAtual: DocRodada | null | undefined, selos: readonly SeloAprovacao[] | undefined, op: OpcoesRodadas = {}): string[] {
  const ehCap = op.ehCapitulo ?? padraoCapitulo;
  const grupos = new Map<string, unknown[]>();
  let cap: string | undefined;
  for (const b of docAtual?.blocks ?? []) { if (ehCap(b)) cap = b.id; if (cap) (grupos.get(cap) ?? grupos.set(cap, []).get(cap)!).push(b); }
  return (selos ?? []).filter(s => grupos.has(s.capituloId) && estadoAprovacao(s, hashConteudo(grupos.get(s.capituloId))) === 'editado-apos-aprovacao').map(s => s.capituloId);
}
