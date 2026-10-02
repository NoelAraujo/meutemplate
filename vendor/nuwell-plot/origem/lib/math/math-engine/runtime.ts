import { math, nerdamer } from '../mathInstance.ts'
import { ensurePlotlyAvailable, getPlotlyRuntime } from '../slidesMathRuntimeLoaders.ts'

export function requireMath() {
  if (!math?.parse) {
    throw new Error('mathjs nao disponivel. Carregue mathInstance antes do math-engine.')
  }
  return math
}

export function requirePlotly() {
  const Plotly = getPlotlyRuntime()
  if (!Plotly?.newPlot) {
    throw new Error('Plotly nao disponivel. Chame ensurePlotly antes de renderizar.')
  }
  return Plotly
}

// Plotly is loaded on demand (it is a ~1.4 MB gzip chunk), so any renderer that
// can be reached without the slides detection runtime having warmed it up has
// to await this instead of calling `requirePlotly` directly.
export async function ensurePlotly() {
  await ensurePlotlyAvailable()
  return requirePlotly()
}

export function requireNerdamer() {
  if (typeof nerdamer !== 'function') {
    throw new Error('nerdamer nao disponivel. Carregue mathInstance antes do math-engine.')
  }
  return nerdamer
}

export function ensureFiniteNumber(value: unknown, fallback = Number.NaN) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : fallback
}
