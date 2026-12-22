// Mapa de símbolos das equações: 1ª ocorrência e conflitos entre capítulos distantes.
import type { BlocoAnalise } from './comum.mts';

export interface Simbolo {
  /** LaTeX do símbolo, ex.: `\alpha`, `R_0`, `k`, `x^2`. */
  simbolo: string;
  primeiraOcorrencia: { blocoId?: string; indice: number; capitulo: number; capituloTitulo: string };
  capitulos: number[];
  ocorrencias: number;
  /** Descrição achada no texto ("onde $k$ é a constante..."), se houver. */
  descricao: string | null;
}
export interface ConflitoSimbolo { simbolo: string; capitulos: number[]; descricoes: (string | null)[]; motivo: string }

const COMANDOS_IGNORADOS = new Set(['frac', 'sqrt', 'left', 'right', 'sum', 'int', 'prod', 'lim', 'sin', 'cos', 'tan', 'log', 'ln', 'exp', 'min', 'max', 'text', 'mathrm', 'mathbf', 'mathcal', 'cdot', 'times', 'begin', 'end', 'quad', 'qquad', 'infty', 'partial', 'nabla', 'le', 'ge', 'leq', 'geq', 'neq', 'approx', 'to', 'rightarrow', 'ldots', 'dots', 'label', 'tag', 'operatorname', 'mathbb', 'hat', 'bar', 'vec', 'dot']);
// base (comando ou letra) + sub/sobrescritos simples
const RE_SIMBOLO = /(\\[A-Za-z]+|[A-Za-z])((?:_(?:\{[^{}]*\}|[A-Za-z0-9\\]+)|\^(?:\{[^{}]*\}|[A-Za-z0-9\\]+))*)/g;

/** Extrai os símbolos de uma expressão LaTeX, sem comandos de estrutura/funções. */
export function simbolosDaEquacao(latex: string): string[] {
  const fonte = latex.replace(/\\(?:text|mathrm|operatorname|mbox|label|tag)\s*\{[^{}]*\}/g, ' ');
  const achados: string[] = [];
  for (const m of fonte.matchAll(RE_SIMBOLO)) {
    const base = m[1];
    if (base.startsWith('\\') && COMANDOS_IGNORADOS.has(base.slice(1))) continue;
    // letra que é parte de um comando ignorado já foi consumida; evita pegar "mathbb{R}" como R? (R sobra, é aceitável)
    // Expoente numérico simples (x^2) é potência, não símbolo novo.
    // Expoente com comandos/várias letras (e^{jkd\sin\theta}) é expressão, não parte do símbolo.
    const sufixo = (m[2] || '').replace(/\^\{?\d+\}?/g, '').replace(/\^(?:\{[^{}]*(?:\\|[A-Za-z]{2})[^{}]*\}|\\[A-Za-z]+)/g, '');
    achados.push(base + sufixo);
  }
  return [...new Set(achados)];
}

function descricaoNoTexto(simbolo: string, texto: string): string | null {
  const esc = simbolo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`\\$\\s*${esc}\\s*\\$\\s*(?:é|são|representa|denota|indica|\\(|:|=|-|–|—)\\s*([^.;,$]{3,80})`, 'u').exec(texto);
  return m ? m[1].replace(/^[(\s]+|[)\s]+$/g, '') || null : null;
}

export function mapaDeSimbolos(blocos: readonly BlocoAnalise[]): Simbolo[] {
  const mapa = new Map<string, Simbolo>();
  let capitulo = 0; let titulo = '';
  const texto = blocos.map((b) => (b.tipo === 'paragrafo' ? String(b.dados?.texto ?? '') : '')).join('\n');
  blocos.forEach((b, indice) => {
    if (b.tipo === 'capitulo') { capitulo++; titulo = String(b.dados?.titulo ?? ''); return; }
    const latex = b.tipo === 'equacao' ? String(b.dados?.latex ?? '') : '';
    if (!latex) return;
    for (const s of simbolosDaEquacao(latex)) {
      const e = mapa.get(s);
      if (e) { e.ocorrencias++; if (!e.capitulos.includes(capitulo)) e.capitulos.push(capitulo); continue; }
      mapa.set(s, { simbolo: s, ocorrencias: 1, capitulos: [capitulo], descricao: descricaoNoTexto(s, texto), primeiraOcorrencia: { blocoId: b.id, indice, capitulo, capituloTitulo: titulo } });
    }
  });
  return [...mapa.values()];
}

/**
 * Heurística: a mesma letra usada em capítulos separados por ≥ `distancia` capítulos
 * (padrão 2) é candidata a significados diferentes; se há descrições distintas, o alerta é mais forte.
 */
export function conflitosDeSimbolos(blocos: readonly BlocoAnalise[], distancia = 2): ConflitoSimbolo[] {
  const saida: ConflitoSimbolo[] = [];
  const textoPorCapitulo = new Map<number, string>();
  let cap = 0;
  for (const b of blocos) {
    if (b.tipo === 'capitulo') { cap++; continue; }
    if (b.tipo === 'paragrafo') textoPorCapitulo.set(cap, `${textoPorCapitulo.get(cap) ?? ''}\n${b.dados?.texto ?? ''}`);
  }
  for (const s of mapaDeSimbolos(blocos)) {
    const cs = [...s.capitulos].sort((a, b) => a - b);
    if (cs.length < 2 || cs[cs.length - 1] - cs[0] < distancia) continue;
    const descricoes = cs.map((c) => descricaoNoTexto(s.simbolo, textoPorCapitulo.get(c) ?? ''));
    const distintas = new Set(descricoes.filter(Boolean).map((d) => d!.toLowerCase()));
    saida.push({
      simbolo: s.simbolo, capitulos: cs, descricoes,
      motivo: distintas.size > 1 ? 'descrições diferentes em capítulos distintos' : 'mesmo símbolo em capítulos distantes; confirme se o significado é o mesmo',
    });
  }
  return saida;
}

/** Texto do campo `simbolos`: "$símbolo$ — descrição", ordenado (gregas após latinas). */
export function gerarListaSimbolos(simbolos: readonly Simbolo[], descricoes: Readonly<Record<string, string>> = {}): string {
  const chave = (s: string) => (s.startsWith('\\') ? `\uffff${s}` : s);
  return [...simbolos].sort((a, b) => chave(a.simbolo).localeCompare(chave(b.simbolo), 'en', { sensitivity: 'variant' }))
    .map((s) => `$${s.simbolo}$ — ${descricoes[s.simbolo] ?? s.descricao ?? ''}`.trimEnd()).join('\n');
}
