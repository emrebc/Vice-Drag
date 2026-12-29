// South-west corner of the Aurora. Local +U goes right along the facade,
// +V up and +W out towards the approaching driver. Dimensions are metres.
import { quad, tri } from './mesh.mjs'
import { midnight, bronze, sand, steel, shade, brass, back, face, wedge, block } from './resort.mjs'

// Each station follows the same normal, so the rolled lip, bronze mouldings
// and enamel letter faces all meet at the tangent of the two straight wings.
const radius = 5.8
const arc = (Math.PI / 4) * (radius + 1.93)
function corner(west, south) {
  return (u, v, w) => {
    const t = ((1 + Math.max(-1, Math.min(1, u / arc))) * Math.PI) / 4
    return [
      west + radius - (radius + w) * Math.cos(t) + Math.max(0, u - arc),
      v,
      south - radius + (radius + w) * Math.sin(t) + Math.min(0, u + arc),
    ]
  }
}

// Sweep a stepped profile. The front of each strip runs left to right.
function marquee(p) {
  const profile = [
    [2.34, -0.04],
    [2.34, 1.92, shade],
    [2.43, 2.13, brass],
    [2.55, 2.13, bronze],
    [2.62, 2.03, sand],
    [2.66, 1.96, steel],
    [2.77, 1.96, brass],
    [2.84, 1.93, shade],
    [5.02, 1.93, midnight],
    [5.08, 2.01, steel],
    [5.18, 2.01, bronze],
    [5.24, 2.23, sand],
    [5.36, 2.23, brass],
    [5.47, 2.1, steel],
    [5.49, 1.87, shade],
    [5.57, 1.87, bronze],
    [5.57, -0.04, back],
  ]
  const ends = [-12.55, 14.13]
  const stops = [ends[0], ...Array.from({ length: 21 }, (_, i) => arc * (i / 10 - 1)), ends[1]]
  for (let j = 1; j < profile.length; j++) {
    const [v0, w0] = profile[j - 1],
      [v1, w1, color] = profile[j]
    for (let i = 1; i < stops.length; i++) {
      const l = stops[i - 1],
        r = stops[i]
      face(color, p(l, v0, w0), p(r, v0, w0), p(r, v1, w1), p(l, v1, w1))
    }
    if (v1 === v0) continue
    for (const u of ends) {
      const side = [p(u, v0, 0), p(u, v0, w0), p(u, v1, w1), p(u, v1, 0)]
      face(steel, ...(u < 0 ? side : side.reverse()))
    }
  }
  for (const dir of [-1, 1]) {
    for (const j of [-1, 0, 1]) {
      const length = (dir < 0 ? 5.18 : 6.76) - 0.83 * Math.abs(j)
      block(
        p,
        j ? bronze : sand,
        dir * (arc + 0.42 + length / 2),
        3.92 + j * 0.34,
        2.0,
        length,
        j ? 0.085 : 0.14,
        0.18,
      )
    }
  }
}

// The six letters are bent, bevelled channels. A continuous diffuser avoids
// pin lights and keeps the strokes legible when they are only a few pixels tall.
function letterStroke(p, center, path, loop = false) {
  const sections = path.map(([u, v], i) => {
    const normal = ([x, y], [a, b]) => {
      const d = Math.hypot(a - x, b - y)
      return [(y - b) / d, (a - x) / d]
    }
    const prior = path[i - 1] ?? (loop ? path.at(-1) : path[0])
    const next = path[i + 1] ?? (loop ? path[0] : path.at(-1))
    const a = i || loop ? normal(prior, path[i]) : normal(path[i], next)
    const b = i < path.length - 1 || loop ? normal(path[i], next) : a
    const scale = 1 / (1 + a[0] * b[0] + a[1] * b[1])
    const edge = (r, w) => p(center + u + (a[0] + b[0]) * scale * r, 3.93 + v + (a[1] + b[1]) * scale * r, w)
    return [
      edge(-0.103, 1.89),
      edge(-0.103, 2.087),
      edge(-0.075, 2.124),
      edge(0.075, 2.124),
      edge(0.103, 2.087),
      edge(0.103, 1.89),
    ]
  })
  if (loop) sections.push(sections[0])
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    for (let j = 0; j < 5; j++) {
      const points = [a[j], b[j], b[j + 1], a[j + 1]]
      if (j === 2) quad(22, ...points)
      else face([bronze, brass, null, sand, shade][j], ...points)
    }
  }
  if (!loop) {
    for (const [a, b, c, d, e, f] of [sections[0], sections.at(-1).slice().reverse()]) {
      face(steel, a, b, e, f)
      face(brass, b, c, d, e)
    }
  }
}

function hotelName(p) {
  const arcPoints = (x, y, rx, ry, first, sweep, steps) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = first + (sweep * i) / steps
      return [x + Math.cos(t) * rx, y + Math.sin(t) * ry]
    })
  const half = Math.PI
  for (const x of [-4.8, 4.8]) {
    letterStroke(p, x, [
      [-0.7, -0.77],
      [0, 0.68],
      [0.7, -0.77],
    ])
    letterStroke(p, x, [
      [-0.361, -0.285],
      [0.361, -0.285],
    ])
  }
  letterStroke(p, -2.88, [[-0.58, 0.766], ...arcPoints(0, -0.2, 0.58, 0.53, half, half, 12), [0.58, 0.766]])
  for (const x of [-0.96, 2.88]) {
    letterStroke(p, x, [
      [-0.52, -0.77],
      [-0.52, 0.714],
      ...arcPoints(0.075, 0.293, 0.458, 0.421, half / 2, -half, 10),
      [-0.426, -0.128],
    ])
    letterStroke(p, x, [
      [0.058, -0.172],
      [0.605, -0.765],
    ])
  }
  letterStroke(p, 0.96, arcPoints(0, 0, 0.648, 0.735, 0, 2 * half, 24).slice(0, -1), true)
}
// Two-storey glass on the upper deck gives way to recessed lounge windows
// below the canopy. The radii follow the profile of a cast brass frame.
function shopfront(p, u, tile) {
  const level = 0.29
  const profile = [
    [1.98, 0],
    [1.98, 0.18, shade],
    [1.9, 0.25, bronze],
    [1.8, 0.25, sand],
    [1.74, 0.195, brass],
    [1.66, 0.195, steel],
    [1.66, 0.044, shade],
  ]
  const station = (cos, sin, y) => profile.map(([r, d]) => p(u + r * cos, y + r * sin, d))
  let last = station(-1, 0, -2.26)
  const point = (a, r, d) => p(u + r * Math.cos(a), level + r * Math.sin(a), d)
  for (let i = 0; i <= 17; i++) {
    const a = Math.PI * (1 - i / 16)
    const next = i === 17 ? station(1, 0, -2.26) : station(Math.cos(a), Math.sin(a), level)
    for (let k = 1; k < profile.length; k++) face(profile[k][2], last[k - 1], last[k], next[k], next[k - 1])
    if (i > 0 && i <= 16) wedge(i % 4 === 1 ? back : midnight, p(u, level, 0.052), next.at(-1), last.at(-1))
    last = next
  }
  for (let k = 1; k <= 5; k++) {
    const a = (k * Math.PI) / 6
    const corners = (d) => [
      point(a - 0.09, 0.23, d),
      point(a - 0.021, 1.685, d),
      point(a + 0.021, 1.685, d),
      point(a + 0.09, 0.23, d),
    ]
    const f = corners(0.136),
      b = corners(0.035)
    face(bronze, ...f)
    face(steel, b[0], b[1], f[1], f[0])
    face(shade, b[2], b[3], f[3], f[2])
  }
  // Use a full pane for the lower glass and an opaque spandrel behind
  // the arch. Skip the window rail printed along the base of the atlas tile.
  const panel = (color, half, bottom, top, d) =>
    face(color, p(u - half, bottom, d), p(u + half, bottom, d), p(u + half, top, d), p(u - half, top, d))
  panel(midnight, 2.11, -2.34, 2.325, 0.018)
  const x = (tile % 8) / 8,
    y = Math.floor(tile / 8) / 8
  panel([x + 0.008, y + 0.01, x + 0.116, y + 0.087], 1.671, -2.27, level, 0.051)
  block(p, bronze, u, -2.28, 0.1, 4.06, 0.17, 0.42)
  block(p, brass, u, -1.0, 0.11, 0.11, 2.5, 0.1)
  block(p, bronze, u, level, 0.144, 3.47, 0.13, 0.15)
  block(p, sand, u, level + 1.815, 0.24, 0.28, 0.41, 0.15)
}

// Stepped glass lanterns in recessed bronze housings. Their amber faces
// share the existing warm diffuser. No additional point lights.
function lantern(p, u) {
  block(p, steel, u, -0.02, 0.085, 0.49, 3.72, 0.2)
  block(p, brass, u, 0.14, 0.215, 0.27, 2.75, 0.12)
  for (const i of [-1, 0, 1]) {
    const mid = u + i * 0.105
    const h = 0.63 - Math.abs(i) * 0.21
    quad(
      22,
      p(mid - 0.044, 0.025, 0.29),
      p(mid + 0.044, 0.025, 0.29),
      p(mid + 0.044, h, 0.29),
      p(mid - 0.044, h, 0.29),
    )
  }
  block(p, bronze, u, -0.035, 0.247, 0.44, 0.14, 0.24)
  block(p, sand, u, -0.18, 0.23, 0.31, 0.15, 0.18)
}

function vestibule(west, south) {
  // The chord meets both straight storefronts just past the three metre radius.
  const p = (u, v, w) => [
    west + 3 + (u - 3.11 - w) * Math.SQRT1_2,
    v,
    south - 3 + (u + 3.11 + w) * Math.SQRT1_2,
  ]
  for (const dir of [-1, 1]) {
    const x = dir * 1.97
    const edge = (h, w) => p(x, h, w)
    const a = [edge(-2.4, -0.935), edge(-2.4, 0), edge(2.35, 0), edge(2.35, -0.935)]
    face(steel, ...(dir < 0 ? a : a.reverse()))
    const span = dir < 0 ? 2 : 4
    face(
      [span / 8 + 0.012, 0.26, span / 8 + 0.114, 0.334],
      p(dir * 0.98 - 0.99, -2.32, 0.018),
      p(dir * 0.98 + 0.99, -2.32, 0.018),
      p(dir * 0.98 + 0.99, 2.34, 0.018),
      p(dir * 0.98 - 0.99, 2.34, 0.018),
    )
    block(p, bronze, x, 0, 0, 0.26, 4.74, 0.38)
    block(p, sand, x, 0, 0.2, 0.083, 4.6, 0.07)
    block(p, brass, 0.19 * dir, -0.99, 0.25, 0.062, 0.94, 0.062)
    for (const h of [-1.37, -0.61]) block(p, steel, 0.19 * dir, h, 0.14, 0.072, 0.072, 0.24)
  }
  block(p, bronze, 0, -0.83, 0.07, 0.13, 3.04, 0.1)
  block(p, brass, 0, 0.68, 0.1, 3.88, 0.16, 0.15)
  block(p, steel, 0, -2.35, 0.06, 4.25, 0.15, 0.72)
  block(p, brass, 0, 2.28, 0.21, 4.31, 0.24, 0.47)

  // Repeat the sunrise from the upper floors in the fanlight over the doors.
  const at = (a, r, w) => p(r * Math.cos(a), 0.8 + r * Math.sin(a), w)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 16,
      b = ((i + 1) * Math.PI) / 16
    tri(22, p(0, 0.8, 0.158), at(a, 0.443, 0.158), at(b, 0.443, 0.158))
    if (i % 2 === 0) {
      const c = ((i + 2) * Math.PI) / 16
      face(brass, at(a, 1.218, 0.109), at(a, 1.274, 0.109), at(c, 1.274, 0.109), at(c, 1.218, 0.109))
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) * Math.PI) / 9
    face(
      sand,
      at(a - 0.089, 0.55, 0.12),
      at(a - 0.04, 1.14, 0.12),
      at(a + 0.04, 1.14, 0.12),
      at(a + 0.089, 0.55, 0.12),
    )
  }
}

export function hotelLobby(x, z) {
  const west = x - 16,
    south = z + 20.5
  const p = corner(west, south)
  marquee(p)
  hotelName(p)
  const street = (u, v, w) => [west - w, v, z + u]
  const bay = (u, v, w) => [x + u, v, south + w]
  const glass = [3, 5, 14, 11, 7, 12, 18, 25, 3]
  for (const [i, u] of [-15.1, -10.6, 10.6, 15.1].entries()) shopfront(street, u, glass[i])
  for (let i = 0; i < 5; i++) shopfront(bay, (i - 2) * 5.2, glass[i + 4])
  for (const side of [-1, 1]) {
    lantern(street, side * 12.85)
    lantern(bay, side * 2.6)
    lantern(bay, side * 7.8)
  }
  vestibule(west, south)
}
