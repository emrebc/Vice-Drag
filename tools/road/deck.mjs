import { BoxGeometry, CylinderGeometry } from 'three'
import { Model } from './mesh.mjs'
import { pavement, concrete } from './pavement.mjs'

// Fastener shapes and material for a recessed illuminated Miami expressway lamp.
function luminaire(g, side, d) {
  const x = side * 11.84,
    z = -d,
    hot = side < 0 ? 'Sodium' : 'Mercury',
    tint = side < 0 ? 0xffc699 : 0xb5edff
  const steel = 0x85939e,
    black = 0x293a49
  const b = g.box.bind(g),
    rod = g.bar.bind(g)
  b('Steel', black, x, 1.068, z, 0.44, 0.08, 0.51)
  b('Steel', steel, x, 1.13, z, 0.34, 0.08, 0.41)
  for (const s of [-1, 1])
    for (const t of [-1, 1])
      rod(
        'Steel',
        steel,
        [x + s * 0.126, 1.14, z + 0.145 * t],
        [x + s * 0.126, 1.25, z + 0.145 * t],
        0.029,
        6,
        0.029,
        true,
      )
  rod('Steel', steel, [x, 1.12, z], [x, 1.77, z], 0.167, 12, 0.128)
  rod('Steel', steel, [x, 1.77, z], [x, 7.86, z], 0.122, 14, 0.075)
  for (const h of [1.23, 1.71, 7.16, 7.51, 7.75])
    rod('Steel', black, [x, h, z], [x, h + 0.042, z], h > 7 ? 0.082 : 0.159, 12)
  b('Steel', black, x - side * 0.143, 1.44, z, 0.055, 0.26, 0.15)
  b('Paint', 0xafb9c4, x - side * 0.171, 1.44, z, 0.007, 0.2, 0.11)
  let last = [x, 7.82, z]
  for (let a = 1; a <= 8; a++) {
    const t = (Math.PI * 0.5 * a) / 8,
      next = [x - side * 1.25 * (1 - Math.cos(t)), 7.82 + 1.25 * Math.sin(t), z]
    rod('Steel', steel, last, next, 0.076, 10)
    last = next
  }
  rod('Steel', steel, last, [side * 8.96, 9.07, z], 0.076, 12, 0.057)
  rod('Steel', black, [x, 7.52, z], [x - side * 1.9, 9.05, z], 0.027, 6)
  const bulb = 8.8 * side
  b('Steel', black, bulb, 9.04, z, 1.19, 0.137, 0.51)
  b('Steel', steel, bulb + side * 0.056, 9.122, z, 0.94, 0.054, 0.43)
  b('Paint', tint, bulb, 8.971, z, 1.15, 0.036, 0.485)
  b(hot, 0xffffff, bulb - 0.073 * side, 8.941, z, 0.864, 0.074, 0.423)
  for (let i = -2; i <= 2; i++) b('Steel', steel, bulb + 0.16 * i, 9.158, z, 0.035, 0.023, 0.4)
}

function barriers(g, side) {
  const b = g.box.bind(g),
    rod = g.bar.bind(g)
  const flash = side === -1 ? 'Gold markers' : 'Pearl markers'
  const x = (v) => side * v
  const lightTint = side === -1 ? 0xffb67c : 0xcceeff
  // Extrude the chamfered Jersey profile in 6-m concrete pours.
  const section = [
    [11.4, -0.15],
    [11.4, 0.135],
    [11.56, 0.405],
    [11.64, 0.99],
    [11.706, 1.052],
    [12.105, 1.052],
    [12.14, 0.98],
    [12.14, -0.15],
  ]
  for (let i = 0; i < 32; i++) {
    const d = i * 6,
      a = -d - 0.008,
      c = -d - 5.992
    const m = i % 4 === 1 || i % 4 === 2 ? lightTint : 0xa6add1
    for (let j = 0; j < section.length - 1; j++) {
      const [a0, y0] = section[j],
        [a1, y1] = section[j + 1]
      const near = side === 1 ? c : a,
        far = side === 1 ? a : c
      const batch = g.batches.get('Formwork')
      g.quad('Formwork', [x(a0), y0, near], [x(a0), y0, far], [x(a1), y1, far], [x(a1), y1, near], m, [
        0,
        1 - y0,
        1,
        1 - y0,
        1,
        1 - y1,
        0,
        1 - y1,
      ])
      for (let k = 0; k < 4; k++) {
        const y = k < 2 ? y0 : y1
        const shadow = y <= 0.14 ? 0.51 : y > 0.98 && y < 1 ? 0.76 : 1
        const grime = shadow * (0.907 + 0.093 * Math.cos(2.63 * i + 0.7 * side))
        for (let c = 0; c < 3; c++) {
          const o = batch.colors.length - 16 + 4 * k + c
          batch.colors[o] = Math.round(batch.colors[o] * grime)
        }
      }
    }
    const z = -d - 3
    b('Rubber', 0x26324b, x(11.85), 0.402, -d - 0.016, 0.53, 1.2, 0.032)
    b('Rubber', 0x242d3a, x(11.508), 0.081, z, 0.196, 0.154, 1.17)
    b('Steel', 0x394455, x(11.196), 0.006, z, 0.363, 0.012, 1.185)
    for (let k = -4; k <= 4; k++) b('Rubber', 0x0d1621, x(11.2), 0.015, z + 0.126 * k, 0.296, 0.013, 0.062)
    for (const s of [-1, 1]) {
      const z0 = z + s * 2.014
      b('Steel', 0x445362, x(11.62), 0.771, z0, 0.112, 0.15, 0.112)
      b(flash, 0xffffff, x(11.62), 0.776, z0 + 0.065, 0.103, 0.089, 0.018)
    }
    b('Steel', 0x455262, x(11.994), 1.106, z, 0.119, 0.256, 0.142)
    rod('Steel', 0x8a97a6, [x(11.994), 1.237, -d], [x(11.994), 1.237, -(d + 6)], 0.069, 8)
    rod('Steel', 0x4a5874, [x(11.94), 1.12, -d], [x(11.94), 1.12, -(d + 6)], 0.027, 8)
  }
}
// Interchangeable edges share one asphalt and lamp model across the entire run.
export async function parapet(bridge) {
  const g = new Model(bridge ? 'Bay span railing' : 'Jersey curb')
  if (!bridge) {
    g.define('Formwork', { ...(await concrete()), rough: 0.89, emission: 0x101728 })
    g.define('Pearl markers', { base: 0xd2dfef, emission: 0xbfdeff, strength: 1.6 })
    g.define('Gold markers', { base: 0xffb31f, emission: 0xff8518, strength: 1.8 })
    for (const side of [-1, 1]) barriers(g, side)
    return g
  }
  for (const side of [-1, 1]) {
    const x = side * 11.72
    // A single straight 192 m chord would cut through the graded deck.
    g.part('Rubber', new BoxGeometry(0.64, 0.245, 192, 1, 1, 64).translate(x, 0.031, -96), 0x52596c)
    g.part('Steel', new BoxGeometry(0.6, 0.028, 192, 1, 1, 64).translate(x, 0.163, -96), 0xb2c3d1)
    for (const [h, r, col] of [
      [0.52, 0.042, 0x556b78],
      [0.93, 0.065, 0xaac1cc],
    ]) {
      g.part(
        'Steel',
        new CylinderGeometry(r, r, 192, 10, 64, true).rotateX(Math.PI / 2).translate(x, h, -96),
        col,
      )
    }
    for (let i = 0; i < 32; i++) {
      const z = -3 - i * 6
      g.box('Steel', 0x708491, x, 0.55, z, 0.128, 0.8, 0.142)
      g.box('Steel', 0x425569, x, 0.195, z, 0.346, 0.063, 0.363)
      g.box('Steel', 0x93a7b8, x, 0.865, z, 0.19, 0.105, 0.17)
    }
    for (let d = side < 0 ? 12 : 60; d < 192; d += 96) {
      g.box('Steel', 0x6e7e93, 11.84 * side, 0.59, -d, 0.48, 0.904, 0.61)
      g.box('Steel', 0x3b475b, 11.84 * side, 0.21, -d, 0.55, 0.155, 0.75)
    }
  }
  return g
}

// Vary the batch tint and the wheel paths over the complete 192 m segment.
// UV movement falls to zero at markings and tile boundaries.
function roadSurface(g) {
  const b = g.batches.get('Macadam')
  // The vertex shader bends the road along its length. Sample every 75 cm
  // while keeping the 24 m texture repeats and the transverse lane grid.
  const columns = 36,
    rows = 32
  for (let j = 0; j < 8; j++) {
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c <= columns; c++) {
        const index = b.vertices.length / 3
        const x = 22.8 * (c / columns - 0.5)
        const d = 24 * (j + r / rows)
        const phase = ((d % 192) * Math.PI) / 96
        const lane = Math.round(x / 3.8)
        const bend = Math.sin(phase * 4 + lane * 2.865)
        const interior = Math.max(0, 1 - Math.abs(x - lane * 3.8) / 1.23) * Math.sin((Math.PI * r) / rows)
        const warp = interior * Math.sin(phase * 9 + lane * 5.3)
        const pool = Math.sin(phase * 3 + x * 0.62) * Math.cos(phase * 4 - x * 1.28)
        const temper = 0.54 * Math.cos(x * 0.58 - phase * 4) + 0.46 * Math.sin(phase * 6 + x * 0.417)
        const shade = 0.955 + 0.071 * pool + 0.032 * Math.cos(phase * 9 + lane * 0.77)
        const channel = (q) => Math.min(255, Math.round(255 * q * shade))
        b.vertices.push(x, 0, -d)
        b.normals.push(0, 1, 0)
        b.colors.push(
          channel(1 - 0.072 * temper),
          channel(1 - 0.023 * temper),
          channel(1 + 0.07 * temper),
          255,
        )
        b.uv.push(c / columns + (interior * bend * 0.083) / 22.8, 1 - r / rows + (0.442 * warp) / 24)
        if (r > 0 && c > 0) {
          const a = index - columns - 2
          b.indices.push(a, a + 1, index, a, index, index - 1)
        }
      }
  }
}
export async function deck() {
  const g = new Model('Northeast causeway')
  const [albedo, normal, packed, mask] = await pavement()
  g.define('Macadam', { rough: 1, metal: 0, albedo, normal, packed, mask, emission: 0x6e78a2 })
  g.define('Sodium', { base: 0xffe6c8, emission: 0xffbb76, strength: 3.3 })
  g.define('Mercury', { base: 0xbdefff, emission: 0xa6e7ff, strength: 3.1 })
  roadSurface(g)
  // A full-length chord would poke out underneath a curved carriageway.
  g.part('Rubber', new BoxGeometry(24.16, 1.01, 192, 1, 1, 64).translate(0, -0.52, -96), 0x383548)
  for (const side of [-1, 1]) {
    // Four poles per section. Opposite sides alternate every 48 m.
    for (let d = side < 0 ? 12 : 60; d < 192; d += 96) luminaire(g, side, d)
  }
  return g
}
