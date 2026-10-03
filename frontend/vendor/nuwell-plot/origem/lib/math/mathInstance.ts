import { all, create } from 'mathjs'
import nerdamer from 'nerdamer'

const mathConfig = {
  number: 'number',
  precision: 64,
  predictable: true,
} as const

export const math = create(all, mathConfig)

export { nerdamer }
