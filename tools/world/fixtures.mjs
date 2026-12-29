// Local +Z points out of both fixtures. Runtime pivots are in src/landmarks.ts.
import { wheelRotor, sloop } from './marina.mjs'
import { bind, T, c, s, rod, tri, quad, reset, save } from './mesh.mjs'

export function spokeLights() {
  wheelRotor()
  const boats = [
    [-1, 18, 1],
    [-1, 86, 0.9],
    [-1, 165, 0.95],
    [1, 137, 1.08],
  ]
  boats.forEach(([side, z, scale], i) => {
    bind(39 + i)
    sloop(side, 40, -z - 7, scale)
  })
  bind(1)
  const p = (a, r, z = 1.92) => [r * c(a), r * s(a), z]
  for (let k = 0; k < 18; k++) {
    const a = (k * T) / 18
    const m = [17, 19, 16][Math.floor(k / 3) % 3]
    // Each ribbon expands, follows the circle and breaks into three light segments.
    const end = [20.4, 17.8, 14.7][k % 3]
    for (let i = 0; i < 5; i++) {
      const t = i / 6,
        u = (i + 1) / 6
      const q = (t) => p(a + 0.43 * t * t, 3 + t * (end - 3), 1.92)
      rod(m, q(t), q(u), 0.105, 4, 0.128)
    }
    for (let j = 0; j < 3; j++) {
      const a0 = a + 0.305 + j * 0.052
      rod(m, p(a0, end - 1.9 + j * 0.68), p(a0 + 0.036, end - 1.47 + j * 0.68), 0.133, 5)
    }
    // The central ring is in front of the rotating plane and clear of the hub cap.
    rod(m, p(a, 3.25, 2.1), p(a + T / 18, 3.25, 2.1), 0.12, 5)
    if (k % 3 === 0)
      for (let i = 0; i < 6; i++) {
        const t = a + (i * T) / 72
        rod(m, p(t, 21), p(t + 0.067, 21), 0.09, 4)
      }
  }
}
export function fresnel() {
  // Fluted glass on a brass carriage. The face rotates inside the lantern room.
  const p = (a, r, d) => [c(a) * r, s(a) * r, d]
  const steps = 24
  for (let k = 0; k < steps; k++) {
    const a = (k * T) / steps,
      b = ((k + 1) * T) / steps
    tri(22, [0, 0, 1.74], p(a, 0.52, 1.6), p(b, 0.52, 1.6))
    for (let i = 0; i < 6; i++) {
      const r = 0.52 + i * 0.16
      const distance = 1.66 - 0.11 * i
      quad(
        i % 2 === 0 ? 22 : 18,
        p(a, r, distance),
        p(a, r + 0.16, distance - 0.12),
        p(b, r + 0.16, distance - 0.12),
        p(b, r, distance),
      )
      quad(22, p(a, r, distance - 0.16), p(a, r, distance), p(b, r, distance), p(b, r, distance - 0.16))
    }
    rod(18, p(a, 1.48, 1.05), p(b, 1.48, 1.05), 0.071, 5)
  }
  for (const k of [-1, 1]) {
    rod(18, [k * 1.05, -1.06, 0.98], [k * 0.67, -1.69, 0], 0.07, 5)
    rod(18, [k * 0.64, -1.69, 0], [k * 0.64, 1.35, 0], 0.096, 5)
  }
}
export async function fixtures() {
  for (const [name, draw] of [
    ['spokes', spokeLights],
    ['lens', fresnel],
  ]) {
    reset(0)
    draw()
    await save(name)
  }
}
