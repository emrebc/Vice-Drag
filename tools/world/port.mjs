import { T, c, s, box, rod, tri, quad, wall, lid, slab, outline, sign, add, mix } from './mesh.mjs'

// Ocean liner. Starboard and port sides share each frame's widths. Outward
// flare increases toward the fo'c'sle. Both ends of the hull are closed.
export function liner(x, z) {
  const h = -3.5
  const sections = [
    [-82, 10.6, 2],
    [-77, 13, 0],
    [-66, 14.3, 0],
    [-50, 15, 0],
    [25, 15, 0],
    [42, 14.75, 0],
    [55, 13, -2],
    [66, 10, -4],
    [74, 6, -6.3],
    [79, 2, -8.4],
    [81, 0.3, -9.1],
  ]
  const frame = (side, i, t) => {
    const [a, w, d] = sections[i]
    return [x + side * w * (0.89 + 0.11 * t), h - 0.31 + t * 9.62, z + a + (1 - t) * d]
  }
  const boot = [0, 0.13, 0.24, 0.27, 0.75, 0.802, 0.985, 1]
  for (const side of [-1, 1]) {
    for (let i = 1; i < sections.length; i++) {
      for (let j = 1; j < boot.length; j++) {
        const a = boot[j - 1],
          b = boot[j]
        const m = [3, 1, 17, 4, 25, 4, 22][j - 1]
        const points = [frame(side, i - 1, a), frame(side, i, a), frame(side, i, b), frame(side, i - 1, b)]
        quad(m, ...(side < 0 ? points : points.reverse()))
      }
      if (side === 1) quad(2, frame(-1, i - 1, 1), frame(-1, i, 1), frame(1, i, 1), frame(1, i - 1, 1))
      const a = frame(side, i - 1, 1),
        b = frame(side, i, 1)
      const count = Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / 3.5)
      for (let k = 0; k < count; k++) {
        const base = mix(a, b, k / count)
        rod(4, base, add(base, [0, 1.14, 0]), 0.066, 5)
      }
      for (let k = 1; k < 4; k++) {
        const dy = [0, k * 0.38, 0]
        rod(k === 3 ? 22 : 4, add(a, dy), add(b, dy), 0.062, 4)
      }
    }
    const last = side < 0 ? 0 : sections.length - 1
    quad(4, frame(-side, last, 0), frame(side, last, 0), frame(side, last, 1), frame(-side, last, 1))
    for (let k = 0; k < 39; k++) {
      const a = z - 54 + 2.56 * k
      const mid = [x + side * 14.75, h + 5.03, a]
      rod(1, add(mid, [-0.6, 0, 0]), add(mid, [0.5, 0, 0]), 0.59, 8)
      const p = outline(mid[0] + side * 0.32, mid[2], 0.28, 0.89, 0.12, 2)
      slab(k % 4 === 1 ? 15 : 25, p, mid[1] - 0.37, 0.74, true)
    }
    // Davits, bright lifeboat shells and glazing along the embarkation deck.
    for (let i = 0; i < 9; i++) {
      const sx = x + side * 13.42,
        sz = z - 54 + i * 11.2
      const p = outline(sx, sz, 3.4, 9.2, 1.66, 5)
      slab(11, p, h + 10, 1.04, true)
      wall(18, p, h + 10.47, 0.23)
      const cabin = outline(sx, sz, 3.16, 8.1, 1.5, 4)
      slab(25, cabin, h + 11, 0.74)
      slab(4, cabin, h + 11.73, 0.24)
      for (const dir of [-1, 1]) {
        rod(4, [sx - side * 2, h + 13.43, sz + dir * 2.42], [sx, h + 11.87, sz + dir * 2.42], 0.14, 6)
        rod(
          4,
          [sx - side * 1.93, h + 9.37, sz + dir * 4.76],
          [sx - side * 2, h + 13.43, sz + dir * 4.76],
          0.19,
          6,
        )
      }
    }
  }
  const openings = outline(x, z - 8, 23, 121, 6, 5)
  wall('glass', openings, h + 9.31, 4.53, 0, 0.5, 1 / 32, 1 / 16)
  for (let i = 0; i < 6; i++) {
    const len = 126 - i * 3.1,
      deck = h + 13.72 + 3.07 * i
    const rooms = outline(x, z - 5, 22, len - 3, 5, 6)
    const rail = outline(x, z - 5, 26, len, 6, 6)
    slab(4, rail, deck, 0.4, true)
    wall('resort', rooms, deck + 0.36, 2.71, 0, (i + 1) / 8, 1 / 25.6, 0.125)
    wall(1, rail, deck + 0.4, 0.67)
    wall(i === 0 || i === 5 ? 17 : 8, rail, deck + 1.12, 0.13)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 29; j++) {
        const zz = z - 5 + (len - 15) * (j / 28 - 0.5)
        box(8, x + side * 12.52, deck + 1.71, zz, 0.47, 2.78, 0.14, false)
        if (i === 0 || i === 5) box(22, x + side * 12.8, deck + 2.63, zz, 0.42, 0.12, 0.16)
      }
    }
  }
  const bridge = outline(x, z + 40, 32, 11.4, 4, 7)
  slab(4, bridge, h + 31.83, 0.62, true)
  wall(25, bridge, h + 32.45, 3.2)
  for (const [a, b] of bridge) box(1, a, h + 34, b, 0.24, 3.1, 0.24, false)
  for (let j = 0; j < 6; j++) box(1, x - 10 + j * 4, h + 34, z + 45.74, 0.21, 3.1, 0.26, false)
  slab(4, bridge, h + 35.65, 0.46)
  wall(17, bridge, h + 36.11, 0.23)
  const terrace = outline(x, z - 14, 22.8, 98, 5.5, 6)
  slab(4, terrace, h + 31.83, 0.6, true)
  for (let j = 0; j < 3; j++) {
    const p = outline(x, z + 11, 18 - j * 3.3, 36 - j * 4, 3.01, 5)
    slab(4, p, h + 32.44 + j * 2.98, 0.53, true)
    wall('glass', p, h + 33 + j * 2.98, 2.42, 0, 0.076, 1 / 32, 1 / 16)
    wall(22, p, h + 35.29 + j * 2.98, 0.29)
  }
  // A twin-stack funnel, domed radar and two antenna arrays.
  for (let i = 0; i < 2; i++) {
    const q = z - 27 - i * 10
    const radius = 5.38 - 1.2 * i
    const a = [x, h + 32, q],
      b = [x, h + 47 - i * 4, q - 2.76]
    rod(25, a, b, radius, 18, radius * 0.85)
    for (let j = 0; j < 3; j++)
      rod(j === 1 ? 16 : 21, mix(a, b, 0.44 + j * 0.094), mix(a, b, 0.484 + j * 0.094), radius * 0.97, 18)
    for (let j = 0; j < 3; j++) rod(1, add(b, [0.0, -0.8, j * 1.67]), add(b, [0.0, 0.8, j * 1.67]), 0.73, 12)
  }
  for (const dx of [-1, 1]) {
    const base = [x + dx * 7, h + 36, z + 39]
    rod(8, base, add(base, [0, 2, 0]), 0.88, 8)
    for (let k = 0; k < 7; k++) {
      const a = (k - 3) * 0.37,
        b = a + 0.37
      rod(4, add(base, [0, 3.4 + 2 * s(a), 0]), add(base, [0, 3.4 + 2 * s(b), 0]), 2 * c(a), 12, 2 * c(b))
    }
  }
  const mast = [x, h + 41.4, z + 18],
    tip = add(mast, [0, 10, 0])
  rod(8, mast, tip, 0.61, 8, 0.13)
  for (let k = 0; k < 4; k++) {
    const reach = 4.41 - k * 0.82
    const y = mast[1] + 1.95 * k
    rod(4, [x - reach, y, mast[2]], [x + reach, y, mast[2]], 0.16, 6)
  }
  box(20, ...tip, 0.44, 0.37, 0.44)
  for (const dir of [-1, 1]) {
    const end = [x, h + 11, z + dir * 74]
    const prev = dir === 1 ? [x, h + 37, z + 42] : [x, h + 47, z - 32]
    for (const [a, b] of [
      [tip, prev],
      [prev, end],
    ]) {
      rod(1, a, b, 0.038, 4)
      const count = Math.round(Math.hypot(a[1] - b[1], a[2] - b[2]) / 1.86)
      for (let i = 1; i < count; i++) box(i % 7 === 0 ? 16 : 22, ...mix(a, b, i / count), 0.22, 0.22, 0.22)
    }
  }
  sign(9, x, h + 19, z + 58.76, 11.74, -0.18)
}

// Octagonal lantern room with stacked galleries, beacon and an external railing.
export function lighthouse(x, z) {
  const level = 25
  const a = (h) => [x, h, z]
  const ring = (r, y, t) => [x + c(t) * r, y, z + s(t) * r]
  const crown = outline(x, z, 15, 15, 3, 4)
  slab(0, crown, -2.4, 1.74)
  wall(17, crown, -0.82, 0.24)
  for (let i = 0; i < 7; i++) {
    rod(i % 2 ? 6 : 4, a(-0.66 + i * 3.7), a(-0.66 + (i + 1) * 3.7), 5.14 - 0.38 * i, 24, 5.14 - 0.38 * (i + 1))
    const r = 5.14 - 0.38 * (i + 0.47),
      y = 0.72 + i * 3.7
    for (let j = 0; j < 3; j++) {
      const t = (T * (j + 0.39)) / 3
      rod(1, ring(r - 0.21, y, t), ring(r + 0.17, y, t), 0.61, 12)
      box(22, ...ring(r + 0.22, y, t), 0.57, 0.65, 0.57)
    }
  }
  rod(8, a(level), a(level + 1.2), 2.55, 24, 3.84)
  for (let i = 0; i < 2; i++) {
    const y = level + 1.22 + i * 4.4
    rod(i === 0 ? 17 : 16, a(y), a(y + 0.23), 3.8, 24)
    for (let j = 0; j < 24; j++) {
      const t = (j * T) / 24
      rod(4, ring(3.52, y, t), ring(3.52, y + 1.2, t), 0.063)
      rod(5, ring(3.52, y + 1.2, t), ring(3.52, y + 1.2, t + T / 24), 0.077)
    }
  }
  rod(15, a(level + 1.45), a(level + 5.65), 0.77, 20)
  for (let j = 0; j < 10; j++)
    rod(1, ring(2.28, level + 1.45, (j * T) / 10), ring(2.28, level + 5.65, (j * T) / 10), 0.115, 5)
  rod(6, a(level + 5.87), a(level + 9.08), 3.66, 24, 0.1)
  rod(1, a(level + 9), a(level + 11), 0.15, 6)
  box(20, ...a(level + 11), 0.32, 0.48, 0.32)
}

// A pair of ship-to-shore gantries on the far side of the shipping channel.
// Triangulated truss, counterweight, suspended spreader and beacon lamps.
export function gantry(z, reach = 44) {
  const x = -151,
    deck = 33,
    top = 54
  const point = (u, v, w) => [x + u, v, z + w]
  const beam = (m, p, q, r) => rod(m, point(...p), point(...q), r, 5)
  const body = (m, p, w, h, d) => box(m, ...point(...p), w, h, d)
  for (const dx of [-1, 1])
    for (const dz of [-1, 1]) {
      const u = dx * 11,
        w = dz * 7
      body(1, [u, -0.3, w], 3.6, 3.8, 6.9)
      beam(8, [u, 1, w], [dx * 6, deck, w], 1.13)
      beam(9, [u, 4, w], [dx * -6, deck, w], 0.57)
      body(22, [u, 2.4, w + 0.9], 1.22, 0.33, 2.14)
    }
  for (const dz of [-1, 1]) {
    const w = dz * 6
    beam(8, [-7, deck, w], [0, top, w], 0.66)
    beam(8, [7, deck, w], [0, top, w], 0.66)
    beam(5, [0, top, w], [reach - 3, deck + 3, w], 0.19)
    beam(5, [0, top, w], [-17, deck + 3, w], 0.19)
    for (let i = 0; i < 15; i++) {
      const a = -23 + (reach + 23) * (i / 15),
        b = -23 + (reach + 23) * ((i + 1) / 15)
      beam(5, [a, deck, w], [b, deck + 3, w], 0.32)
      beam(1, [a, deck + 3, w], [b, deck, w], 0.25)
    }
    for (const k of [0, 3]) body(8, [(reach - 23) * 0.5, deck + k, w], reach + 23, 0.8, 0.79)
    body(dz === 1 ? 17 : 9, [(reach - 23) * 0.5, deck - 0.52, w], reach + 23, 0.2, 0.33)
    body(20, [0, top + 0.41, w], 0.68, 0.9, 0.68)
    body(20, [reach, deck + 3, w], 0.53, 0.55, 0.62)
  }
  for (const H of [deck, top]) beam(8, [0, H, -6], [0, H, 6], 0.59)
  body(0, [-16, deck + 3, 0], 11.1, 6.1, 10.4)
  body(22, [-10.3, deck + 4, 0], 0.4, 0.69, 6.4)
  body(8, [reach * 0.68, deck - 2.2, 0], 7, 4.6, 13.7)
  body(22, [reach * 0.68 + 3.51, deck - 1.81, 0], 0.72, 0.84, 5.7)
  for (const w of [-5, 5])
    for (const u of [-1.7, 1.7]) {
      beam(1, [reach * 0.68 + u, deck - 3, w], [reach * 0.68 + u, 12, w], 0.088)
    }
  body(11, [reach * 0.68, 11.56, 0], 5.41, 1.2, 13.66)
  body(22, [reach * 0.68 + 2.7, 11.63, 0], 0.53, 0.23, 11.7)
}
