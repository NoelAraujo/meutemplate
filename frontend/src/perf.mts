/**
 * Instrumentação de desempenho (desligada por padrão, custo ~zero).
 *
 * Ligar no navegador: `localStorage['meutemplate-perf'] = '1'` e recarregar,
 * ou abrir a página com `?perf`. Depois, no console:
 *   __perf.relatorio()   tabela por etapa (n, total, média, p95, máx) em ms
 *   __perf.zerar()       limpa as amostras
 *   __perf.cadeia()      últimas "interações" (digitação → folha) etapa a etapa
 * Tarefas longas (>50 ms) são registradas como `tarefa-longa`.
 */

interface Amostra { n: number; total: number; max: number; ultimas: number[] }

const LIMITE_AMOSTRAS = 200;
const amostras = new Map<string, Amostra>();
let cadeiaAtual: Record<string, number> | null = null;
const cadeias: Record<string, number>[] = [];

function lerAtivo(): boolean {
  try {
    if (typeof location !== 'undefined' && /[?&]perf\b/u.test(location.search)) return true;
    if (typeof localStorage !== 'undefined') return localStorage.getItem('meutemplate-perf') === '1';
  } catch { /* armazenamento fechado */ }
  return false;
}

export const perfAtivo = lerAtivo();
const agora = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function registrar(nome: string, ms: number): void {
  let a = amostras.get(nome);
  if (!a) { a = { n: 0, total: 0, max: 0, ultimas: [] }; amostras.set(nome, a); }
  a.n += 1;
  a.total += ms;
  if (ms > a.max) a.max = ms;
  a.ultimas.push(ms);
  if (a.ultimas.length > LIMITE_AMOSTRAS) a.ultimas.shift();
  if (cadeiaAtual) cadeiaAtual[nome] = (cadeiaAtual[nome] ?? 0) + ms;
}

/** Mede uma função síncrona. Sem perf ligado, só a chama. */
export function medir<T>(nome: string, fn: () => T): T {
  if (!perfAtivo) return fn();
  const t0 = agora();
  try { return fn(); }
  finally { registrar(nome, agora() - t0); }
}

/** Abre uma "interação" (ex.: pausa da digitação); as etapas medidas até `fecharCadeia` vão juntas. */
export function abrirCadeia(): void {
  if (perfAtivo && !cadeiaAtual) cadeiaAtual = {};
}
export function fecharCadeia(nome: string): void {
  if (!perfAtivo || !cadeiaAtual) return;
  cadeiaAtual._ = Object.values(cadeiaAtual).reduce((s, v) => s + v, 0);
  cadeias.push({ ...cadeiaAtual });
  if (cadeias.length > 50) cadeias.shift();
  const resumo = Object.entries(cadeiaAtual).map(([k, v]) => `${k}=${v.toFixed(1)}`).join(' ');
  console.debug(`[perf] ${nome}: ${resumo}`);
  cadeiaAtual = null;
}

function percentil(valores: number[], p: number): number {
  if (!valores.length) return 0;
  const ord = [...valores].sort((x, y) => x - y);
  return ord[Math.min(ord.length - 1, Math.floor(ord.length * p))];
}

export function relatorio(): Record<string, Record<string, number>> {
  const saida: Record<string, Record<string, number>> = {};
  for (const [nome, a] of [...amostras].sort((x, y) => y[1].total - x[1].total)) {
    saida[nome] = {
      n: a.n,
      total: +a.total.toFixed(1),
      media: +(a.total / a.n).toFixed(2),
      p95: +percentil(a.ultimas, 0.95).toFixed(2),
      max: +a.max.toFixed(1),
    };
  }
  return saida;
}

if (perfAtivo && typeof window !== 'undefined') {
  (window as unknown as { __perf: object }).__perf = {
    relatorio: () => { const r = relatorio(); console.table(r); return r; },
    zerar: () => { amostras.clear(); cadeias.length = 0; },
    cadeia: () => { console.table(cadeias); return cadeias; },
  };
  try {
    new PerformanceObserver((lista) => {
      for (const e of lista.getEntries()) registrar('tarefa-longa', e.duration);
    }).observe({ entryTypes: ['longtask'] });
  } catch { /* longtask não existe neste navegador */ }
  console.info('[perf] instrumentação ligada: use __perf.relatorio()');
}
