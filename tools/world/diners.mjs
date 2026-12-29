// The two diners wrap different corner lots. The upper floors remain the
// original towers. The front, return, and 45-degree corner have local axes.
import { T, c, s, quad, rod } from './mesh.mjs'
import {
  frame,
  block,
  arc,
  turn,
  orb,
  plate,
  trim,
  brand,
  uv,
  labelUV,
  windowUV,
  signboard,
} from './shop-parts.mjs'

function counter(p, x, width, bell) {
  const color = bell ? 36 : 43
  block(p, 32, x, -0.08, 0.065, width, 4.55, 0.16)
  plate(p, windowUV(bell ? 1 : 0), x, -0.03, 0.157, width - 0.22, 3.87)
  trim(p, 34, x, -0.06, 0.19, width - 0.16, 4.06, 0.096, 0.12)
  for (const d of [-1, 1]) {
    block(p, 33, x + d * width * 0.477, -0.07, 0.25, 0.108, 4.38, 0.27)
    block(p, 47, x + d * width * 0.477, -0.07, 0.394, 0.036, 4.22, 0.04)
    block(p, 43, x + d * width * 0.24, -0.07, 0.211, 0.06, 3.98, 0.07)
  }
  block(p, 35, x, -1.37, 0.44, width, 0.135, 0.64)
  block(p, color, x, -1.92, 0.29, width, 0.94, 0.32)
  for (let j = 1; j <= 9; j++)
    block(p, bell ? 34 : 42, x + width * (j / 10 - 0.5), -1.925, 0.487, 0.062, 0.85, 0.075)
  block(p, 47, x, 0.77, 0.215, width, 0.066, 0.12)
  // Slatted sun hood with a rolled outside lip.
  const half = width / 2
  for (let j = 0; j < 8; j++) {
    const a = x - half + (j * width) / 8,
      b = a + width / 8
    const mat = j % 2 === 0 ? (bell ? 37 : 42) : bell ? 39 : 35
    const top = [p(a, 2.38, 0.06), p(a, 1.69, 1.54), p(b, 1.69, 1.54), p(b, 2.38, 0.06)]
    quad(mat, ...top)
    quad(32, ...top.reverse())
    quad(mat, p(a, 1.48, 1.54), p(b, 1.48, 1.54), p(b, 1.69, 1.54), p(a, 1.69, 1.54))
  }
  rod(34, p(x - half, 1.49, 1.55), p(x + half, 1.49, 1.55), 0.049, 6)
  for (const i of [-1, 1]) {
    const u = x + i * (half - 0.18)
    rod(33, p(u, 0.98, 0.19), p(u, 1.62, 1.49), 0.044, 6)
    // Outdoor swivel stools. The two feet meet the paving at -2.4 m.
    turn(
      p,
      x + i * 0.67,
      -2.4,
      1.23,
      [
        [0.31, 0],
        [0.31, 0.065, 33],
        [0.13, 0.137, 47],
        [0.078, 0.18, 33],
        [0.078, 0.64, 47],
        [0.34, 0.68, 33],
        [0.36, 0.73, 47],
        [0.34, 0.83, bell ? 37 : 42],
        [0, 0.83, bell ? 37 : 42],
      ],
      12,
    )
  }
}
function facade(p, bell, street) {
  const main = bell ? 36 : 43,
    accent = bell ? 18 : 17
  const length = street ? 34.96 : 25.9
  const count = street ? 7 : 5,
    pitch = length / count
  // Letterbox course with a ribbed frieze, separated by glazed transoms.
  block(p, main, 0, 3.88, 0.13, length, 3.13, 0.28)
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * pitch
    if (i === Math.floor(count / 2) || (street && i === 1)) {
      block(p, 32, x, -0.04, 0.23, pitch, 4.66, 0.49)
      for (const k of [-1, 1]) {
        const door = x + 1.01 * k
        plate(p, windowUV(bell ? 1 : 0), door, -0.56, 0.53, 2, 3.55)
        trim(p, 47, door, -0.56, 0.58, 2.04, 3.58, 0.12, 0.17)
        block(p, 34, door - k * 0.69, -0.95, 0.73, 0.072, 0.82, 0.15)
      }
      plate(p, labelUV(i === 1 ? 3 : 2), x, 1.82, 0.54, 3.6, 1)
      trim(p, 34, x, 1.82, 0.57, 3.72, 1.12, 0.07, 0.12)
    } else counter(p, x, pitch - 0.09, bell)
    const end = i === 0 || i === count - 1
    if (end) continue
    for (const k of [-1, 0, 1]) {
      const v = x + k * 1.12
      block(p, bell ? 34 : 33, v, 3.88, 0.32, 0.94, 2.53, 0.12)
      if (bell) {
        for (let j = 0; j < 6; j++) block(p, j === 2 ? 39 : 36, v, 2.9 + 0.38 * j, 0.43, 0.81, 0.22, 0.17)
      } else {
        for (let j = 0; j < 4; j++) block(p, 43, v - 0.31 + j * 0.207, 3.88, 0.47, 0.106, 2.37, 0.21)
      }
    }
  }
  for (const [y, d, h, m] of [
    [2.39, 0.81, 0.2, 33],
    [2.57, 0.83, 0.13, accent],
    [5.24, 0.65, 0.19, 35],
    [5.43, 0.81, 0.13, main],
  ]) {
    block(p, m, 0, y, d * 0.5, length + 0.1, h, d)
  }
  if (street) {
    if (bell) signboard(p, uv(1024, 768, 1024, 256), 0, 3.92, 1.09, 10.18, 2.38, 18)
    else brand(p, 'burgershot', 0, 3.92, 1.09, 7.37, 33)
  }
}

// Fifties-style dimensional roof ornament. The reference logo itself is
// printed separately, from the supplied PNG, on both shop fronts.
function hamburger(p) {
  const q = frame(0, 10.67, 0.12, 0, p)
  turn(
    q,
    0,
    0,
    0,
    [
      [0, -1.52],
      [1.68, -1.52, 46],
      [1.97, -1.47, 38],
      [2.08, -1.28, 38],
      [2.09, -1.07, 39],
      [1.97, -0.98, 35],
      [1.94, -0.91, 46],
      [2.15, -0.84, 46],
      [2.15, -0.5, 46],
      [1.95, -0.42, 46],
      [2.14, -0.38, 39],
      [2.14, -0.24, 39],
      [1.92, -0.14, 39],
      [2.1, -0.06, 46],
      [2.07, 0.24, 46],
      [2.12, 0.3, 37],
      [2.14, 0.48, 37],
      [2.08, 0.54, 40],
      [2.2, 0.6, 40],
      [2.04, 0.74, 40],
      [2.12, 0.82, 35],
      [2.17, 0.97, 39],
      [2.09, 1.19, 38],
      [1.89, 1.42, 38],
      [1.61, 1.61, 38],
      [1.18, 1.75, 38],
      [0.68, 1.83, 38],
      [0, 1.86, 39],
    ],
    36,
    0.59,
  )
  for (let j = 0; j < 19; j++) {
    const t = j * 2.39996,
      r = 0.32 + 1.36 * Math.sqrt((j + 0.7) / 19)
    orb(q, 35, c(t) * r, 1.896 - r * r * 0.115, 0.59 * s(t) * r, 0.099, 0.058, 0.044, 4, 7)
  }
  for (let j = 0; j < 22; j++) {
    const t = (T * j) / 22
    orb(q, j % 3 ? 40 : 41, 2.08 * s(t), 0.64 + 0.086 * c(t * 7), 1.2 * c(t), 0.292, 0.135, 0.19, 4, 7)
  }
  // Downturned cheese points visible from either side of the corner.
  for (const [u, v] of [
    [-1.38, -0.59],
    [-0.42, -0.78],
    [0.83, -0.65],
  ]) {
    const z = 1.329 * Math.sqrt(1 - (u * u) / 5)
    quad(
      39,
      q(u - 0.11, v, z + 0.081),
      q(u + 0.11, v, z + 0.081),
      q(u + 0.54, -0.22, z - 0.056),
      q(u - 0.47, -0.22, z - 0.056),
    )
  }
}
function bellTower(p) {
  const q = frame(0, 10.6, 0.24, 0, p)
  arc(q, 34, 0, 1.45, 0.07, 0.43, 0.54, 0.126, 0, T, 20)
  turn(
    q,
    0,
    0,
    0,
    [
      [0, -1.26],
      [1.9, -1.26, 46],
      [2, -1.21, 34],
      [2, -1.04, 39],
      [1.87, -0.91, 35],
      [1.74, -0.84, 38],
      [1.57, -0.68, 39],
      [1.42, -0.41, 39],
      [1.34, -0.03, 39],
      [1.31, 0.47, 39],
      [1.28, 0.69, 39],
      [1.21, 0.95, 39],
      [1.03, 1.18, 39],
      [0.76, 1.37, 39],
      [0.47, 1.47, 39],
      [0.32, 1.48, 34],
      [0.27, 1.63, 35],
      [0, 1.67, 39],
    ],
    32,
    0.64,
  )
  orb(q, 38, 0, -1.37, 0.07, 0.453, 0.436, 0.401, 9, 18)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const v = 0.47 * j - 0.05
      rod(22, q(1.77 * side, v, 0.35), q((2.47 - 0.23 * j) * side, v + 0.116 * j, 0.35), 0.079, 7)
    }
    arc(q, 37, side * 0.63, 1.83, 0.1, 0.52, 0.59, 0.13, 0, Math.PI, 12)
  }
}
export function diner(side, z) {
  const bell = side > 0
  const corner = frame(side * 30.31, 0, z + 20.19, (-side * Math.PI) / 4)
  const street = frame(side * 30, 0, z, (-side * Math.PI) / 2)
  const front = frame(side * 46, 0, z + 20.5)
  facade(street, bell, true)
  facade(front, bell, false)
  const m = bell ? 36 : 43,
    accent = bell ? 18 : 17
  // Chamfered corner: end returns carry the angled fascia to both walls.
  for (const dir of [-1, 1]) {
    block(corner, 33, dir * 5.58, 0.87, -0.32, 0.32, 6.45, 0.38)
    block(corner, 47, dir * 5.58, 0.87, -0.101, 0.093, 6.45, 0.105)
    block(corner, m, dir * 6.06, 4.98, -2.47, 0.28, 4.39, 5.09)
    for (const y of [3.31, 6.52]) rod(34, corner(dir * 6.02, y, -0.32), corner(dir * 2.31, y, -2.16), 0.081)
    block(corner, 33, dir * 1.16, 8.15, -0.56, 0.29, 5.99, 0.46)
    block(corner, 34, dir * 1.16, 8.15, -0.28, 0.082, 5.99, 0.11)
  }
  // Recess the two doors beneath the fascia, in front of the rounded
  // structural corner. This keeps the soffit and the print clear of its rim.
  block(corner, m, 0, 0.105, -0.38, 6.3, 4.93, 0.74)
  for (const k of [-1, 1]) {
    plate(corner, windowUV(bell ? 1 : 0), 1.24 * k, -0.29, 0.031, 2.41, 3.82)
    trim(corner, 47, 1.24 * k, -0.29, 0.105, 2.43, 3.91, 0.11, 0.118)
    block(corner, 34, 0.27 * k, -0.62, 0.21, 0.067, 0.94, 0.16)
  }
  plate(corner, labelUV(2), 0, 2.036, 0.1, 3.56, 0.71)
  block(corner, 32, 0, 5.02, -0.34, 12.35, 4.54, 0.81)
  block(corner, m, 0, 2.67, -0.54, 12.85, 0.33, 2.37)
  for (let k = -5; k <= 5; k++) block(corner, 22, k * 1.06, 2.487, 0.16, 0.45, 0.06, 0.16)
  for (const y of [2.95, 7.08]) block(corner, accent, 0, y, 0.129, 12.26, 0.086, 0.12)
  if (bell) signboard(corner, uv(1024, 768, 1024, 256), 0, 5.01, 0.53, 11.58, 3.42, 18)
  else brand(corner, 'burgershot', 0, 5, 0.48, 10.31, 37)
  const disk = (x, y, w) => corner(x, 10.58 - w, y - 0.38)
  turn(
    disk,
    0,
    0,
    0,
    [
      [0, -0.48],
      [2.96, -0.48, 32],
      [3, -0.38, 33],
      [3, -0.06, m],
      [2.97, 0.06, 34],
      [2.85, 0.13, m],
      [0, 0.13, m],
    ],
    36,
  )
  arc(corner, accent, 0, 10.58, -0.189, 2.79, 2.79, 0.087, 0, T, 36, 6)
  if (bell) bellTower(corner)
  else hamburger(corner)
}
