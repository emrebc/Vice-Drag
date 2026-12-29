import type { ModelInfo } from './race.ts'
import { neons } from './finish.ts'

// Recessed lamps only illuminate the pavement. No visible emitter geometry.
// One instance float holds fixture dimensions, preset and fractional yaw.
// At most 4096 whole units keep sub-milliradian precision in a float32.
export function fixture(car: ModelInfo, hex: string) {
  const preset = neons.findIndex((x) => x[1] === hex)
  if (preset <= 0) return 0
  const w = Math.min(15, Math.max(0, Math.round((car.width - 1.7) * 40)))
  const l = Math.min(31, Math.max(0, Math.round((car.length - 4.2) * 32)))
  return preset + 8 * (w + 16 * l)
}
