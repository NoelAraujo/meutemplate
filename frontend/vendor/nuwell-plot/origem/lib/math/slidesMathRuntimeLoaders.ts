import { math as bundledMath, nerdamer as bundledNerdamer } from './mathInstance.ts'

type RuntimeDebug = (event: string, payload?: unknown) => void

let plotlyInstance: any = null
let plotlyLoadPromise: Promise<any> | null = null

export function getPlotlyRuntime() {
  if (typeof plotlyInstance?.newPlot === 'function') return plotlyInstance
  return null
}

/**
 * Registers an already-loaded Plotly instance (e.g. the one statically imported
 * by `shared/plotly-wrapper.ts`) so that `getPlotlyRuntime()` / `requirePlotly()`
 * resolve it without waiting for `ensurePlotlyAvailable()`. Without this, an
 * overlay reached outside the detection runtime (clicking an equation in the
 * builder) throws "Plotly nao disponivel" even though the bundle is present.
 */
export function registerPlotlyRuntime(instance: any) {
  if (instance && typeof instance.newPlot === 'function' && !plotlyInstance) {
    plotlyInstance = instance
    plotlyLoadPromise = Promise.resolve(instance)
  }
}

export function getMathjsRuntime() {
  if (typeof bundledMath?.evaluate === 'function' && typeof bundledMath?.parse === 'function')
    return bundledMath
  return null
}

export function getNerdamerRuntime() {
  if (typeof bundledNerdamer === 'function') return bundledNerdamer
  return null
}

export function hasPlotlyRuntime() {
  return typeof getPlotlyRuntime()?.newPlot === 'function'
}

export function hasMathjsRuntime() {
  const mathjs = getMathjsRuntime()
  return typeof mathjs?.evaluate === 'function' && typeof mathjs?.parse === 'function'
}

export async function ensurePlotlyAvailable(debug: RuntimeDebug = () => {}) {
  if (typeof plotlyInstance?.newPlot === 'function') return plotlyInstance
  if (!plotlyLoadPromise) {
    plotlyLoadPromise = import('plotly.js-dist-min')
      .then((mod) => {
        plotlyInstance = mod.default || mod
        return plotlyInstance
      })
      .catch((err) => {
        plotlyLoadPromise = null
        debug('ensurePlotlyAvailable.error', {
          message: err?.message || 'Plotly bundle unavailable.',
        })
        throw err
      })
  }
  return plotlyLoadPromise
}

export async function ensureMathjsAvailable(debug: RuntimeDebug = () => {}) {
  if (typeof bundledMath?.parse === 'function') return bundledMath
  debug('ensureMathjsAvailable.error', { message: 'mathjs bundle unavailable.' })
  throw new Error('mathjs bundle nao disponivel. Carregue mathInstance antes do math-engine.')
}
