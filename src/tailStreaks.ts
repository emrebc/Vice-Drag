import type { Turn } from './route.ts'
import { carPoint } from './carPose.ts'
import { contours } from './tailContours.ts'
import type { Particles } from 'raysynapse/particles'
import type { Camera, Vector3Tuple } from 'raysynapse'
import { clamp, damp, type Race } from './race.ts'

// Draw the outline once, on the lens. Each LED then traces the distance
// travelled, with no repeated cross-sections in the wake.
const roundLamps = new Set(['cheetah', 'r34', 'r35', 'ferrari', 'supra'])
const steps = 4
const maxPoints = Math.max(...Object.values(contours).map((lines) => lines.flat().length))

// Guides use millimetres. Sample spacing determines the ribbon width.
// Keep the centre of a full-width light bar translucent over the plate.
function profile(id: string, lines: Vector3Tuple[][]) {
  const strip = id === 'porsche' || id === 'juniper'
  const ring = roundLamps.has(id)
  const xs = lines.flat().map(([x]) => x)
  const distances = xs.map(Math.abs)
  const inner = strip ? -Infinity : Math.min(...distances)
  const outer = Math.max(...distances)
  return lines.map((line) => {
    const end = line.length - 1
    const closed = line[0].every((v, i) => v === line[end][i])
    const pitch = Math.hypot(line[1][0] - line[0][0], line[1][1] - line[0][1]) * 0.001
    return line.map(([x], k) => {
      const repeat = closed && k === end
      if (ring) return { width: pitch * 2.15, weight: 1, gain: 0, repeat }
      const offset = Math.abs(x)
      const edge = Math.min(outer - offset, offset - inner)
      const rim = Math.exp(-((edge / 20) ** 2))
      const width = 0.05 - 0.014 * rim
      if (strip) {
        const weight = 0.21 + 0.79 * clamp((offset - 305) / 300, 0, 1)
        return { width, weight, gain: weight * (0.064 + 0.35 * rim), repeat }
      }
      if (id === 'aventador') {
        // Each of the three arrows has a tall chevron and a dimmer crossbar.
        const height = Math.abs(line[0][1] - line[end][1])
        return { width, weight: 1, gain: 0.06 + 0.14 * clamp(height / 70, 0, 1), repeat }
      }
      // Stacked rows project onto the same part of the wake. Split their
      // energy over roughly one LED spacing, once at load time.
      const coverage = xs.reduce((sum, other) => sum + Math.exp(-(((x - other) / 24) ** 2)), 0)
      const gain = (0.16 + 0.64 * rim) / Math.max(coverage, 1.9)
      return { width, weight: 1, gain, repeat }
    })
  })
}
const profiles = Object.fromEntries(Object.entries(contours).map(([id, lines]) => [id, profile(id, lines)]))
type Sample = { distance: number; roots: Vector3Tuple[] }
type Plane = (index: number) => Vector3Tuple

// The line of sight crosses more glowing material near the silhouette.
// Use the actual axis of the wake so the highlight follows a lane change.
function tubeLight(eye: Vector3Tuple, start: Plane, behind: Plane, first: number, opposite: number) {
  const a = start(first),
    b = start(opposite),
    c = behind(first),
    d = behind(opposite)
  const x = (a[0] + b[0]) / 2,
    y = (a[1] + b[1]) / 2,
    z = (a[2] + b[2]) / 2
  const dx = (c[0] + d[0]) / 2 - x,
    dy = (c[1] + d[1]) / 2 - y,
    dz = (c[2] + d[2]) / 2 - z
  const vx = eye[0] - x,
    vy = eye[1] - y,
    vz = eye[2] - z
  const nx = dy * vz - dz * vy,
    ny = dz * vx - dx * vz,
    nz = dx * vy - dy * vx
  const scale = Math.max(0.00001, Math.hypot(nx, ny, nz) * Math.hypot(a[0] - x, a[1] - y, a[2] - z))
  return ([px, py, pz]: Vector3Tuple) => {
    const side = Math.min(1, Math.abs((px - x) * nx + (py - y) * ny + (pz - z) * nz) / scale)
    return 0.06 + 0.092 * side ** 6
  }
}

export async function tailStreaks(system: Particles, camera?: Camera) {
  const [edges, glow] = await Promise.all([
    system.trail({ capacity: maxPoints, lifetime: 0.2, brightness: 3.1 }),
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
      const ring = roundLamps.has(id)
      const planes = Array.from({ length: steps + 1 }, (_, i) => plane(i / steps))
      const eye = ring ? (camera?.position.toArray() ?? rotate([g.x, 2.87, 7.23])) : undefined
      let i = 0
      for (const line of profiles[id]) {
        const tube = eye && tubeLight(eye, planes[0], planes[steps >> 1], i, i + ((line.length - 1) >> 1))
        for (let k = 0; k < line.length; k++, i++) {
          const { width, weight, gain, repeat } = line[k]
          const anchor = planes[0](i)
          edges.push(anchor, {
            cut: k === 0,
            width: ring ? 0.021 : 0.016,
            color: [1, 0.011, 0.034, power * weight * (ring ? 0.43 : 0.31)],
          })
          if (repeat) continue
          const energy = power * (tube ? tube(anchor) : gain)
          for (let j = 0; j <= steps; j++) {
            const u = j / steps
            glow.push(j === 0 ? anchor : planes[j](i), {
              cut: j === 0,
              width: width * (1 - (ring ? 0.12 : 0.26) * u),
              color: [1, 0.01, 0.026 + 0.045 * u, energy * (1 - u) ** 1.48],
            })
          }
        }
      }
    },
  }
}
