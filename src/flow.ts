import type { Rival } from './race.ts'

// Every fourth car needs longitudinal space. Find likely rolling roadblocks
// ahead of time. Let the leaders pull ahead while the tail coasts, subject
// to the usual following distance in both active lanes.
export function spreadTraffic(pool: Rival[]) {
  for (const a of pool) a.spacing = 0
  if (pool.length < 4) return
  const sorted = pool.slice()
  for (const dt of [3.5, 1.8, 0]) {
    const at = (a: Rival) => a.z + dt * a.speed
    sorted.sort((a, b) => at(a) - at(b))
    for (let i = 0; i + 3 < sorted.length; i++) {
      const tail = sorted[i],
        front = sorted[i + 3]
      if (front.z < -5 || tail.z > 500) continue
      const gap = at(front) - at(tail)
      if (gap > 28) continue
      const scale = dt === 0 ? 0.85 : 0.33
      const change = (28 - gap) * scale
      front.spacing += change
      sorted[i + 2].spacing += change * 0.32
      tail.spacing -= change
      sorted[i + 1].spacing -= change * 0.32
    }
  }
}
