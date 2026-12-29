// Furnished balconies and the two sunrise medallions.
import { tri } from './mesh.mjs'
import { midnight, bronze, sand, steel, shade, brass, face, wedge, block } from './resort.mjs'

// Cast stepped rim, eleven raised rays and a sunrise above three waves.
// Only the core uses the warm diffuser already batched with the street lamps.
function sunrise(p, u, v) {
  const point = (theta, r, d) => p(u + r * Math.cos(theta), v + r * Math.sin(theta), d)
  const rim = [
    [1.76, 1.57],
    [1.81, 1.63],
    [1.92, 1.63],
    [2.0, 1.54],
    [2.12, 1.54],
    [2.12, 1.06],
  ]
  for (let i = 0; i < 40; i++) {
    const a = (i * Math.PI) / 20,
      b = ((i + 1) * Math.PI) / 20
    wedge(midnight, p(u, v, 1.57), point(a, ...rim[0]), point(b, ...rim[0]))
    for (let j = 0; j < rim.length - 1; j++) {
      face(
        [steel, sand, bronze, brass, shade][j],
        point(a, ...rim[j]),
        point(a, ...rim[j + 1]),
        point(b, ...rim[j + 1]),
        point(b, ...rim[j]),
      )
    }
    if (i < 20) tri(22, p(u, v, 1.65), point(a, 0.64, 1.65), point(b, 0.64, 1.65))
  }
  for (let i = 0; i < 11; i++) {
    const mid = ((i + 0.5) * Math.PI) / 11
    const length = i % 2 ? 1.36 : 1.64
    const ray = (z) => [
      point(mid - 0.075, 0.77, z),
      point(mid - 0.05, length, z),
      point(mid + 0.05, length, z),
      point(mid + 0.075, 0.77, z),
    ]
    const front = ray(1.7),
      rear = ray(1.56)
    face(i % 2 ? bronze : sand, ...front)
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4
      face(brass, rear[k], rear[j], front[j], front[k])
    }
  }
  for (let k = 0; k < 3; k++) {
    block(p, k === 0 ? sand : steel, u, v - 0.19 - 0.37 * k, 1.65, 3.07 - 0.43 * k, 0.15, 0.14)
    const length = 2.45 - 0.47 * k
    for (const side of [-1, 1])
      block(
        p,
        k === 0 ? sand : bronze,
        u + side * (2 + length / 2),
        v + 0.32 - 0.39 * k,
        1.39,
        length,
        0.18,
        0.26,
      )
  }
}

function table(p, u, v, w) {
  const at = (a, r, h) => p(u + r * Math.cos(a), v + h, w - r * Math.sin(a))
  const rings = [
    [0.24, 0],
    [0.055, 0.1],
    [0.055, 0.68],
    [0.37, 0.756],
  ]
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7,
      b = ((i + 1) * Math.PI) / 7
    for (let k = 0; k < 3; k++) {
      face(
        [brass, steel, bronze][k],
        at(a, ...rings[k]),
        at(b, ...rings[k]),
        at(b, ...rings[k + 1]),
        at(a, ...rings[k + 1]),
      )
    }
    wedge(sand, p(u, v + 0.756, w), at(a, ...rings[3]), at(b, ...rings[3]))
    wedge(shade, p(u, v, w), at(b, ...rings[0]), at(a, ...rings[0]))
  }
}
function cafe(p, u, y, w, color) {
  table(p, u, y, w)
  for (const side of [-1, 1]) {
    const seat = u + side * 0.82
    for (const x of [-0.21, 0.21])
      for (const z of [-0.22, 0.22]) block(p, brass, seat + x, y + 0.22, w + z, 0.06, 0.44, 0.06)
    block(p, color, seat, y + 0.48, w, 0.57, 0.145, 0.6)
    block(p, color, seat + side * 0.245, y + 0.8, w, 0.095, 0.56, 0.6)
    block(p, bronze, seat + side * 0.245, y + 1.11, w, 0.11, 0.085, 0.62)
  }
}

function cabana(p, center, level) {
  for (const dir of [-1, 1]) {
    for (const d of [0.47, 2.98]) block(p, steel, center + dir * 3.65, level + 1.42, d, 0.21, 2.84, 0.21)
    block(p, brass, center + dir * 3.65, level + 2.93, 1.75, 0.23, 0.24, 3.39)
    const side = center + dir * 3.65
    const a = p(side, level + 2.81, 2.4),
      b = p(side, level + 2.37, 2.87),
      c = p(side, level + 2.81, 2.87)
    wedge(steel, a, dir === 1 ? c : b, dir === 1 ? b : c)
  }
  for (let j = 0; j < 15; j++)
    block(p, j % 3 ? bronze : sand, center, level + 3.1, 0.15 + j * 0.226, 8.1, 0.14, 0.14)
}

export function terraceTrim(west, south, y, step) {
  const street = (u, v, w) => [west - w, v, south + u]
  const bay = (u, v, w) => [west + u, v, south + w]
  sunrise(street, -15.5, y + step * 6)
  sunrise(bay, 10.2, y + step * 6)
  cabana((u, v, w) => street(u, v, w - 3.94), -24, y + 13 * step)
  cabana((u, v, w) => bay(u, v, w - 3.94), 17.5, y + 13 * step)
  for (const floor of [3, 4, 5, 7, 8, 10, 11]) {
    const level = y + floor * step
    const depth = floor <= 5 ? 2.22 : floor <= 8 ? 1.96 : 1.68
    cafe(street, -7.49, level + 0.06, depth * 0.505, floor % 2 ? steel : sand)
    // Stagger privacy screens at alternate ends of the bank. Keep openings
    // clear of the balcony planters and the corner sight line.
    const screen = floor % 3 === 1 ? -9.84 : -3.89
    for (let j = 0; j < 7; j++)
      block(street, bronze, screen, level + 1.18, 0.34 + (j * (depth - 0.64)) / 6, 0.11, 2.24, 0.095)
    block(street, sand, screen, level + 2.35, depth / 2, 0.16, 0.105, depth - 0.32)
    block(street, shade, screen, level + 0.13, depth / 2, 0.17, 0.14, depth - 0.32)
    block(street, brass, screen, level + 1.18, depth - 0.2, 0.17, 2.24, 0.145)
  }
}

// Continuous bronze reveal under each projecting slab. The bevel is seen
// mainly from below as the car approaches the corner.
export function balconyCove(ribs, depth) {
  const profile = [
    [-0.234, depth - 0.06],
    [-0.32, depth - 0.13],
    [-0.32, depth - 0.34],
    [-0.236, depth - 0.44],
  ]
  for (let i = 1; i < ribs.length; i++) {
    const a = ribs[i - 1],
      b = ribs[i]
    for (let j = 0; j < 3; j++) {
      face(
        [brass, sand, bronze][j],
        a(...profile[j + 1]),
        b(...profile[j + 1]),
        b(...profile[j]),
        a(...profile[j]),
      )
    }
  }
}
