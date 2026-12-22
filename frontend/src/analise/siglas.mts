// Siglas: detecção, definição na 1ª ocorrência e Lista de Abreviaturas e Siglas.
import { textoPlano, type BlocoAnalise } from './comum.mts';

export interface Sigla {
  sigla: string;
  /** Expansão encontrada ("Nome Completo (SIGLA)" ou "SIGLA (Nome)"), se houver. */
  definicao: string | null;
  primeiraOcorrencia: { blocoId?: string; indice: number; posicao: number };
  /** 1ª ocorrência sem definição. */
  semDefinicao: boolean;
  ocorrencias: number;
}
export interface OpcoesSiglas { ignorar?: readonly string[]; conhecidas?: Readonly<Record<string, string>> }

const IGNORAR = new Set(['II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII']);
const CAMPOS = ['texto', 'legenda', 'citacao', 'itens'];
// 2–8 maiúsculas (aceita dígitos/ & internos, ex.: "3D", "P&D" não: exige iniciar em letra)
const RE_SIGLA = /(?<![\p{L}\p{N}_\\])\p{Lu}[\p{Lu}\p{N}&]{1,7}(?![\p{L}\p{N}_])/gu;
const RE_DEF_PAREN = /((?:\p{L}[\p{L}'’-]*\s+){1,9}?\p{L}[\p{L}'’-]*)\s*\(\s*(\p{Lu}[\p{Lu}\p{N}&]{1,7})\s*\)/gu;

function textosDoBloco(b: BlocoAnalise): string[] {
  if (!b.dados) return [];
  if (b.tipo === 'capitulo' || /^(sub)*secao$/.test(b.tipo)) return [textoPlano(b.dados.titulo)];
  return CAMPOS.map((c) => {
    const v = b.dados![c];
    return textoPlano(Array.isArray(v) ? v.join('\n') : v);
  }).filter(Boolean);
}

/** Confere se a expansão "Nome Completo" bate com as letras da sigla (iniciais, tolerando conectivos). */
function expansaoCombina(expansao: string, sigla: string): boolean {
  const palavras = expansao.split(/\s+/).filter(Boolean);
  const letras = [...sigla.toLowerCase().replace(/[^\p{L}]/gu, '')];
  const iniciais = palavras.map((p) => p[0].toLowerCase());
  if (iniciais[0] !== letras[0]) return false;
  let i = 0;
  for (const l of iniciais) if (l === letras[i]) i++;
  return i >= Math.max(2, letras.length - 1);
}

export function analisarSiglas(blocos: readonly BlocoAnalise[], opcoes: OpcoesSiglas = {}): Sigla[] {
  const ignorar = new Set([...IGNORAR, ...(opcoes.ignorar ?? [])]);
  const mapa = new Map<string, Sigla>();
  blocos.forEach((bloco, indice) => {
    if (/^(pretextuais|capa)/.test(bloco.tipo)) return;
    for (const texto of textosDoBloco(bloco)) {
      const defs = new Map<string, { expansao: string; fim: number }>();
      for (const m of texto.matchAll(RE_DEF_PAREN)) {
        // Descarta palavras iniciais que não pertencem à expansão ("usamos a rede neural ...").
        const palavras = m[1].trim().split(/\s+/);
        for (let k = 0; k < palavras.length; k++) {
          const cand = palavras.slice(k).join(' ');
          if (expansaoCombina(cand, m[2])) { defs.set(m[2], { expansao: cand, fim: m.index! + m[0].length }); break; }
        }
      }
      for (const m of texto.matchAll(RE_SIGLA)) {
        const s = m[0];
        if (ignorar.has(s) || /^\d/.test(s)) continue;
        const existente = mapa.get(s);
        if (existente) { existente.ocorrencias++; continue; }
        const def = defs.get(s);
        const inline = new RegExp(`${s}\\s*\\(([^)]{3,80})\\)`, 'u').exec(texto);
        const conhecida = opcoes.conhecidas?.[s];
        const definicao = def?.expansao ?? (inline && m.index === inline.index ? inline[1].trim() : null) ?? conhecida ?? null;
        mapa.set(s, {
          sigla: s, definicao, ocorrencias: 1,
          primeiraOcorrencia: { blocoId: bloco.id, indice, posicao: m.index ?? 0 },
          // "Nome (SIGLA)": a sigla entre parênteses é a própria definição.
          semDefinicao: !(def || (inline && m.index === inline.index)),
        });
      }
    }
  });
  return [...mapa.values()];
}

/** Siglas cuja 1ª ocorrência não vem definida. */
export function siglasSemDefinicao(blocos: readonly BlocoAnalise[], opcoes?: OpcoesSiglas): Sigla[] {
  return analisarSiglas(blocos, opcoes).filter((s) => s.semDefinicao);
}

/**
 * Texto do campo `siglas` do bloco pré-textual: uma linha "SIGLA — Descrição", em ordem alfabética.
 * Siglas sem descrição ficam como "SIGLA — " para o autor completar.
 */
export function gerarListaSiglas(siglas: readonly Sigla[], descricoes: Readonly<Record<string, string>> = {}): string {
  return [...siglas].sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR'))
    .map((s) => `${s.sigla} — ${descricoes[s.sigla] ?? s.definicao ?? ''}`.trimEnd())
    .join('\n');
}
