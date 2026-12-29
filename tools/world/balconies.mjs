// Pressure-formed aprons and rails along the original 3.18 m floor courses.
import { c, s, rod, quad } from './mesh.mjs'
import { frame, block, turn, orb, tube } from './shop-parts.mjs'
function veranda(p, u, y, capri, dir) {
  const q = frame(u, y, 0, 0, p)
  const edge = []
  const L = capri ? 2.066 : 2.812
  const depth = capri ? 1.61 : 1.43
  // Fan-shaped returns at the Nautilus, faceted loggias at Capri.
  for (const k of [-1, 1]) {
    const n = capri ? 2 : 4
    const a = []
    for (let j = 0; j <= n; j++) {
      const t = ((j / n) * Math.PI) / 2
      a.push([k * (L - 0.677 + 0.677 * c(t)), 0.558 + depth * s(t)])
    }
    edge.push(...(k === 1 ? a.reverse() : a))
  }
  const m = capri ? 44 : 43,
    stripe = capri ? 45 : 42
  const path = [
    edge[0],
    ...edge.slice(1, edge.length / 2),
    [0, depth + 0.558],
    ...edge.slice(edge.length / 2),
  ]
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1],
      b = path[j]
    const at = (v, y) => q(v[0], y, v[1])
    for (const [h, z, m0] of [
      [0.037, 0.28, m],
      [0.28, 0.363, stripe],
      [0.363, 0.421, 47],
    ]) {
      quad(m0, at(a, h), at(b, h), at(b, z), at(a, z))
    }
    // Extruded deck, top and soffit; retain the existing moulding inside it.
    for (const h of [0.041, 0.414]) {
      const verts = [q(a[0], h, 0.411), at(a, h), at(b, h), q(b[0], h, 0.411)]
      quad(m, ...(h < 0.2 ? verts.reverse() : verts))
    }
    for (const h of [0.762, 1.328]) rod(h < 1 ? 33 : 34, at(a, h), at(b, h), h < 1 ? 0.034 : 0.051, 5)
    rod(33, at(a, 0.389), at(a, 1.328), 0.042, 5)
  }
  for (const k of [-1, 1]) {
    const x = k * (L - 0.674)
    block(q, 34, x, 0.841, depth + 0.552, 0.12, 0.91, 0.12)
    if (capri) {
      for (const j of [-1, 1]) {
        const a = [k * 0.625, 0.725, 2.176],
          b = [k * 0.625, 1.346, 2.176],
          d = [k * 0.625 + j * 0.464, 1.036, 2.176]
        tube(q, 47, [a, d, b], 0.032, 4)
      }
    }
  }
  if (!capri) {
    for (let j = -2; j <= 2; j++) block(q, 33, j * 0.721, 0.856, depth + 0.559, 0.067, 0.91, 0.073)
  }
  const x = dir * (L - 0.47)
  block(q, 33, x, 1.166, 0.212, 0.327, 1.405, 0.41)
  block(q, capri ? 19 : 17, x, 1.415, 0.433, 0.132, 0.856, 0.083)
}
function lanterns(p, x) {
  const q = frame(x, 0, 0, 0, p)
  block(q, 43, 0, 1.44, 1.57, 6.09, 0.307, 3.35)
  block(q, 34, 0, 1.576, 3.247, 6.123, 0.077, 0.118)
  for (let i = -2; i <= 2; i++) {
    const v = i % 2 === 0 ? 0.481 : 0.088
    rod(34, q(i * 1.19, 1.318, 2.5), q(i * 1.19, v, 2.5), 0.034, 5)
    turn(
      q,
      i * 1.19,
      v,
      2.5,
      [
        [0.251, -0.245],
        [0.354, -0.114, 34],
        [0.352, 0.042, 22],
        [0.176, 0.187, 34],
        [0.083, 0.21, 33],
      ],
      10,
    )
  }
}
export function hotelUpgrade(side, front, z, stories) {
  const p = frame(front * side, 0, z, (-side * Math.PI) / 2)
  for (const dir of [-1, 1]) {
    for (let i = 0; i < stories; i++) {
      veranda(p, dir * (side === 1 ? 14.5 : 11.412), 1.85 + i * 3.18, side === 1, dir)
    }
    if (side < 0) lanterns(p, dir * 10.716)
    else {
      // A vine pergola over the two low sun decks.
      const y = 1.85 + stories * 3.18 + 1.19
      const deck = frame(dir * 9.36, y, -2.15, 0, p)
      for (let k of [-1, 1]) {
        for (const w of [-1.536, 1.536]) {
          block(deck, 33, k * 3.59, 1.32, w, 0.18, 2.7, 0.21)
          block(deck, 34, k * 3.59, 2.66, w, 0.29, 0.181, 0.313)
        }
        block(deck, 44, 0, 2.823, k * 1.543, 8.14, 0.173, 0.267)
        block(deck, 19, 0, 2.846, k * 1.697, 8.11, 0.081, 0.043)
      }
      for (let j = -7; j <= 7; j++) block(deck, 47, 0.553 * j, 3.01, 0, 0.22, 0.266, 4.297)
      for (const j of [-1, 0, 1]) {
        const a = j * 2.54
        block(deck, 33, a, 0.21, 1.46, 2.36, 0.56, 0.837)
        for (let i = -2; i <= 2; i++)
          orb(deck, 40, a + i * 0.43, 0.713, 1.439, 0.276, 0.45 + 0.114 * c(i * 2.35), 0.311, 4, 7)
      }
      lanterns(p, dir * 10.13)
    }
  }
}
