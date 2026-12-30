import type { Turn } from './route.ts'
import { carPoint } from './carPose.ts'
import { contours } from './tailContours.ts'
import type { Particles } from 'raysynapse/particles'
import type { Vector3Tuple } from 'raysynapse'
import { clamp, damp, type Race } from './race.ts'

// A trail is the swept shape of the running light. Stamp a diminishing
// outline across its wake and stretch a softer copy along each guide.
// Both batches use cuts so there is never a line across two separate LEDs.
const echoes = [0, 0.128, 0.29, 0.48, 0.69]
const steps = 4
// Keep every anchor at the glass. Further back, omit a point only when
// the straight chord between its neighbours stays within 2 mm in 3D.
// The distance check in Z preserves the depth of wraparound guides.
function outline(line: Vector3Tuple[]) {
  const picks = [0]
  for (let start = 0; start < line.length - 1;) {
    let next = start + 1
    for (let end = next + 1; end <= Math.min(start + 5, line.length - 1); end++) {
      const a = line[start],
        b = line[end]
      const fits = line.slice(start + 1, end).every((p, j) => {
        const t = (j + 1) / (end - start)
        return Math.hypot(...p.map((x, axis) => x - a[axis] - (b[axis] - a[axis]) * t)) <= 2
      })
      if (!fits) break
      next = end
    }
    picks.push(next)
    start = next
  }
  return picks
}
const paths = Object.fromEntries(
  Object.entries(contours).map(([id, lines]) => [
    id,
    lines.map((line) => ({
      glass: line.map((_, i) => i),
      echo: outline(line),
    })),
  ]),
)
const maxPoints = Math.max(...Object.values(contours).map((lines) => lines.flat().length))
const edgeCapacity = Math.max(
  ...Object.values(paths).map((lines) =>
    lines.reduce((count, path) => count + path.glass.length + (echoes.length - 1) * path.echo.length, 0),
  ),
)
type Sample = { distance: number; roots: Vector3Tuple[] }
export async function tailStreaks(system: Particles) {
  const [edges, glow] = await Promise.all([
    system.trail({ capacity: edgeCapacity, lifetime: 0.2, brightness: 3.1 }),
    system.trail({ capacity: maxPoints * (steps + 1), lifetime: 0.2, brightness: 2.2 }),
  ])
  let power = 0
  let id = ''
  const history: Sample[] = []
  function clear() {
    power = 0
    history.length = 0
    edges.clear()
    glow.clear()
    edges.visible = glow.visible = false
  }
  clear()
  return {
    clear,
    get segments() {
      return edges.visible ? edges.drawn + glow.drawn : 0
    },
    frame(g: Race, dt: number, enabled: boolean, rotate: Turn = (p) => [...p]) {
      const lines = contours[g.car.id]
      if (!enabled || !g.boosting || !lines || dt > 0.11 || g.shake > 0.4) {
        if (history.length) clear()
        return
      }
      if (id !== g.car.id || (history.length && g.travel < history[0].distance)) {
        clear()
        id = g.car.id
      }
      power = damp(power, 1, 14, dt)
      const speed = clamp((g.speed - 24) / 36, 0, 1)
      const reach = 0.16 + power * (1.89 + 0.34 * speed)
      const sample = history.length >= 16 ? history.pop()! : { distance: 0, roots: [] }
      sample.distance = g.travel
      let n = 0
      for (const line of lines)
        for (const [x, y, z] of line) sample.roots[n++] = carPoint(g, x * 0.001, y * 0.001, z * 0.001)
      history.unshift(sample)
      edges.clear()
      glow.clear()
      edges.visible = glow.visible = true
      // Sample by metres travelled instead of frame count, before applying
      // the current road heading and grade. The first sample is on the lens.
      function plane(u: number) {
        const depth = reach * u
        const at = g.travel - depth
        let k = 0
        while (k + 1 < history.length && history[k + 1].distance > at) k++
        const a = history[k],
          b = history[k + 1] ?? a
        const mix = clamp((a.distance - at) / Math.max(0.001, a.distance - b.distance), 0, 1)
        return (i: number) => {
          const x = a.roots[i],
            y = b.roots[i]
          return rotate([
            x[0] + (y[0] - x[0]) * mix,
            x[1] + (y[1] - x[1]) * mix,
            x[2] + (y[2] - x[2]) * mix + depth,
          ])
        }
      }
      const strip = id === 'porsche' || id === 'juniper'
      const ring = id === 'cheetah' || id === 'r34' || id === 'r35' || id === 'ferrari' || id === 'supra'
      const fade = power * (ring ? 1 : 0.72)
      // Thin, continuous LED bars light the sides of the wake more than
      // the middle. Keep the badge and the licence plate legible.
      const weight = (x: number) => (strip ? 0.24 + 0.76 * clamp((Math.abs(x) - 305) / 300, 0, 1) : 1)
      for (const u of echoes) {
        const position = plane(u)
        let i = 0
        for (let l = 0; l < lines.length; l++) {
          const line = lines[l]
          const path = paths[id][l]
          for (const j of u === 0 ? path.glass : path.echo) {
            edges.push(position(i + j), {
              cut: j === 0,
              width: (ring ? 0.021 : 0.016) * (1 - 0.46 * u),
              color: [
                1,
                0.011,
                0.034,
                fade *
                  weight(line[j][0]) *
                  (1 - u) ** 2 *
                  (u === 0 ? 0.43 : ring ? 0.48 : strip ? 0.33 : 0.46),
              ],
            })
          }
          i += line.length
        }
      }
      const planes = Array.from({ length: steps + 1 }, (_, i) => plane(i / steps))
      let i = 0
      for (const line of lines) {
        const end = line.length - 1
        for (let k = 0; k <= end; k++, i++) {
          // Closed guides repeat their first vertex. Sweep it only once.
          if (k === end && line[k].every((v, j) => v === line[0][j])) continue
          const prev = line[Math.max(k - 1, 0)],
            next = line[Math.min(k + 1, end)]
          const dx = next[0] - prev[0],
            dy = next[1] - prev[1]
          const flank = Math.abs(dy) / Math.max(1, Math.hypot(dx, dy))
          const cap = !ring && (k === 0 || k === end)
          const rim = cap ? (strip ? 0.48 : 0.24) : flank ** 5 * (ring ? 0.105 : 0.091)
          const gain = weight(line[k][0]) * ((ring ? 0.041 : strip ? 0.066 : 0.052) + rim)
          for (let j = 0; j <= steps; j++) {
            const u = j / steps
            glow.push(planes[j](i), {
              cut: j === 0,
              width: (ring ? 0.038 : 0.057) * (1 - 0.52 * u),
              color: [1, 0.005, 0.038 + 0.046 * u, fade * (1 - u) ** 1.52 * gain],
            })
          }
        }
      }
    },
  }
}
