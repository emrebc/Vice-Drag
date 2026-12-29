// Atlantic service road over the expressway. Build with node tools/road/crossing.mjs.
// Coordinates are relative to the 192 m straight sector. The deck remains untouched.
import { parkwayGuide } from './signs.mjs'
import { Model } from './mesh.mjs'
import { concrete } from './pavement.mjs'
import { Vector3 } from 'three'
import sharp from 'sharp'
import assert from 'node:assert/strict'

const g = new Model('South cut · County road overpass')
const box = g.box.bind(g),
  rod = g.bar.bind(g)
const stone = 'Salt concrete',
  steel = 'Steel',
  paint = 'Paint',
  rubber = 'Rubber'
const seam = 0x303337,
  dull = 0x5b646b,
  plate = 0x92989b,
  inox = 0xa9b2b4
const pale = 0xdedcce,
  ash = 0xb8b8ae,
  grey = 0x8c9295,
  green = 0x438889
const white = 0xffffff
const Z = -96,
  span = 14.45,
  bank = 31.25,
  deck = 8.28,
  edge = 7.2
const sides = [-1, 1]
const mix = (a, b, t) => a + (b - a) * t

// Same local scans as the underlying expressway. One set of slab maps supplies
// every column, footing, bridge girder and abutment, with metre-scaled UVs.
const maps = await concrete()
g.define(stone, { ...maps, rough: 0.88, metal: 0 })
const diffuser = Buffer.alloc(96 * 64 * 3)
for (let j = 0; j < 64; j++)
  for (let i = 0; i < 96; i++) {
    const u = (i - 47.5) / 48,
      v = (j - 31.5) / 32
    const k = Math.round(255 * (0.85 * Math.exp(-2 * u ** 6 - 3 * v ** 4) + 0.15 * Math.exp(-u * u - v * v)))
    diffuser.fill(k, 3 * (j * 96 + i), 3 * (j * 96 + i + 1))
  }
g.define('Sodium lens', {
  base: 0xbeafa0,
  mask: await sharp(diffuser, { raw: { width: 96, height: 64, channels: 3 } })
    .webp({ lossless: true })
    .toBuffer(),
  emission: 0xffb273,
  strength: 2.93,
  rough: 0.49,
})
g.define('Coast enamel', { base: white, rough: 0.43, metal: 0.31, emission: 0x0a2021, strength: 0.36 })

function face(m, tint, a, b, c, d, aim) {
  const u = new Vector3(...b).sub(new Vector3(...a))
  const v = new Vector3(...d).sub(new Vector3(...a))
  if (u.cross(v).dot(new Vector3(...aim)) > 0) g.quad(m, a, b, c, d, tint)
  else g.quad(m, a, d, c, b, tint)
}
// Chamfered octagonal pier sections. One axis grows into a hammerhead cap.
function pier(x, z, levels) {
  function corners([y, w, h, d]) {
    return [
      [w - d, h],
      [-w + d, h],
      [-w, h - d],
      [-w, -h + d],
      [-w + d, -h],
      [w - d, -h],
      [w, -h + d],
      [w, h - d],
    ].map(([a, b]) => [x + a, y, z + b])
  }
  for (let j = 1; j < levels.length; j++) {
    const a = corners(levels[j - 1]),
      b = corners(levels[j])
    for (let k = 0; k < 8; k++) {
      const n = (k + 1) % 8
      face(stone, levels[j][4], a[k], a[n], b[n], b[k], [
        a[k][0] + a[n][0] - 2 * x,
        0,
        a[k][2] + a[n][2] - 2 * z,
      ])
    }
  }
}
for (const side of sides) {
  const x = side * span
  for (const n of sides) {
    const z = Z + n * 3.86
    box(stone, grey, x, -2.56, z, 3.58, 2.22, 4.12)
    pier(x, z, [
      [-1.58, 1.29, 1.31, 0.28],
      [-1.08, 1.29, 1.31, 0.28, ash],
      [-0.83, 0.87, 0.97, 0.22, grey],
      [0.41, 0.87, 0.97, 0.22, ash],
      [0.52, 0.8, 0.89, 0.18, pale],
      [3.71, 0.8, 0.89, 0.18, pale],
      [3.85, 0.85, 0.96, 0.2, ash],
      [4.88, 1.04, 1.76, 0.28, pale],
      [5.05, 1.04, 1.76, 0.28, grey],
    ])
    for (const h of [1.17, 2.62, 3.79]) {
      box(stone, grey, x, h, z, 1.616, 0.025, 1.43)
      box(stone, grey, x, h, z, 1.204, 0.025, 1.795)
    }
    // Grooved anti-corrosion paint along the column reveals and survey studs.
    const xi = x - side * 0.803
    for (const dz of [-0.63, 0.63]) box('Coast enamel', green, xi, 2.12, z + dz, 0.016, 3.13, 0.066)
    for (const dz of [-0.35, 0.35])
      for (const y of [0.95, 2.34, 3.51])
        rod(steel, dull, [xi, y, z + dz], [xi - side * 0.019, y, z + dz], 0.036, 10, 0.029, true)
    box(steel, dull, xi - side * 0.037, 2.11, z, 0.071, 0.81, 0.49)
    box(steel, plate, xi - side * 0.075, 2.11, z, 0.016, 0.76, 0.43)
    for (const dz of [-0.16, 0.16])
      for (const dy of [-0.31, 0.31])
        rod(
          steel,
          seam,
          [xi - side * 0.085, 2.11 + dy, z + dz],
          [xi - side * 0.116, 2.11 + dy, z + dz],
          0.024,
          6,
          0.024,
          true,
        )
    for (const dy of [-0.17, 0, 0.17]) box(steel, seam, xi - side * 0.087, 2.08 + dy, z, 0.011, 0.033, 0.25)
    // Scuppers descend outside the columns, with two radiused elbows.
    const drain = x + side * 0.88
    let last = [drain, -1.81, z]
    for (const pt of [
      [drain, 3.48, z],
      [drain + side * 0.05, 3.67, z],
      [drain + side * 0.23, 3.91, z],
      [drain + side * 0.34, 4.15, z],
      [drain + side * 0.34, 7.91, z],
    ]) {
      rod(steel, plate, last, pt, 0.112, 16)
      last = pt
    }
    for (const h of [0.52, 1.85, 3.21]) {
      rod(steel, dull, [drain, h, z], [drain, h + 0.075, z], 0.131, 16)
      box(steel, dull, x + side * 0.81, h + 0.031, z, 0.074, 0.164, 0.365)
    }
  }
  box(stone, pale, x, 5.36, Z, 2.095, 1.22, 13.7)
  box(stone, ash, x, 5.93, Z, 2.18, 0.093, 13.83)
  box(stone, grey, x, 4.792, Z, 2.146, 0.106, 13.63)
  for (const n of sides) {
    const z = Z + n * 6.9
    box('Coast enamel', green, x, 5.39, z, 1.88, 0.132, 0.117)
    for (const u of [-0.77, 0.77]) box(steel, plate, x + u, 5.39, z + n * 0.07, 0.2, 0.34, 0.05)
  }
}

// Each prestressed unit has a continuous soffit, tapered transition, web,
// top flange and a separate elastomer bearing at its two ends.
const profile = [
  [6.14, 0.354],
  [6.21, 0.435],
  [6.407, 0.435],
  [6.565, 0.147],
  [7.486, 0.147],
  [7.67, 0.506],
  [7.762, 0.614],
  [7.875, 0.614],
]
const units = [-6.05, -4.035, -2.018, 0, 2.018, 4.035, 6.05]
const spans = [
  [-bank, -span],
  [-span, span],
  [span, bank],
]
for (const [lo, hi] of spans) {
  const a = lo + 0.05,
    b = hi - 0.05,
    c = (a + b) / 2,
    w = b - a
  box(stone, pale, c, 7.989, Z, w, 0.296, 2 * edge)
  for (const [idx, offset] of units.entries()) {
    const z = Z + offset
    const tint = idx === 6 || idx === 0 ? pale : ash
    for (const side of sides) {
      for (let j = 0; j < profile.length - 1; j++) {
        const [y, r] = profile[j],
          [v, q] = profile[j + 1]
        face(
          stone,
          j === 1 ? tint : j < 3 ? ash : j === 3 ? tint : grey,
          [a, y, z + side * r],
          [b, y, z + side * r],
          [b, v, z + side * q],
          [a, v, z + side * q],
          [0, 0, side],
        )
      }
      const x = side < 0 ? a : b
      for (let j = 0; j < profile.length - 1; j++) {
        const [y, r] = profile[j],
          [v, q] = profile[j + 1]
        face(stone, grey, [x, y, z - r], [x, y, z + r], [x, v, z + q], [x, v, z - q], [side, 0, 0])
      }
      const shoe = x - side * 0.42
      box(steel, dull, shoe, 6.107, z, 0.75, 0.068, 0.702)
      box(rubber, seam, shoe, 6.043, z, 0.671, 0.092, 0.676)
      box(steel, plate, shoe, 5.988, z, 0.796, 0.029, 0.79)
      for (const dz of [-0.342, 0.342])
        for (const dx of [-0.33, 0.33])
          rod(steel, dull, [shoe + dx, 5.997, z + dz], [shoe + dx, 6.086, z + dz], 0.031, 6, 0.031, true)
    }
    face(
      stone,
      grey,
      [a, 6.14, z - 0.354],
      [b, 6.14, z - 0.354],
      [b, 6.14, z + 0.354],
      [a, 6.14, z + 0.354],
      [0, -1, 0],
    )
  }
  const steps = lo === -span ? 4 : 2
  for (let k = 0; k <= steps; k++) {
    const x = mix(a + 0.41, b - 0.41, k / steps)
    for (let i = 1; i < units.length; i++) {
      const z = Z + (units[i] + units[i - 1]) * 0.5
      box(stone, ash, x, 7.052, z, 0.211, 1.166, 1.847)
      box(steel, dull, x, 6.47, z, 0.245, 0.042, 1.32)
    }
  }
  // Tidal blue fascia, expansion joints and the small metal drip cap.
  for (const side of sides) {
    box('Coast enamel', green, c, 7.855, Z + side * 7.193, w, 0.316, 0.098)
    box(steel, inox, c, 8.021, Z + side * 7.215, w, 0.052, 0.119)
    box(steel, dull, c, 7.689, Z + side * 7.173, w, 0.058, 0.13)
    box(stone, ash, c, 7.684, Z + side * 6.92, w, 0.376, 0.481)
    for (let m = 0; m < Math.ceil(w / 3); m++) {
      const x = mix(a, b, (m + 0.5) / Math.ceil(w / 3))
      box(steel, dull, x, 7.85, Z + side * 7.25, 0.129, 0.309, 0.03)
      for (const y of [7.745, 7.943])
        rod(steel, plate, [x, y, Z + side * 7.269], [x, y, Z + side * 7.293], 0.023, 6, 0.021, true)
    }
  }
}
// Joint seals visible between piers and approach slabs.
for (const x of [-bank, -span, span, bank]) {
  box(rubber, seam, x, 8.051, Z, 0.094, 0.436, 14.32)
  for (const s of sides) box(steel, dull, x + 0.058 * s, 8.278, Z, 0.026, 0.016, 13.88)
}

// The approaches drop with a short vertical easement rather than a sharp kink.
const end = 95.25
function grade(x) {
  const s = Math.max(0, Math.abs(x) - bank)
  return deck - 0.059 * (s < 10 ? (s * s) / 20 : s - 5)
}
function along(m, tint, a, b, y, z, h, depth) {
  const left = grade(a),
    right = grade(b)
  box(
    m,
    tint,
    (a + b) * 0.5,
    (left + right) * 0.5 + y,
    z,
    Math.hypot(b - a, right - left),
    h,
    depth,
    0,
    0,
    Math.atan2(right - left, b - a),
  )
}
for (const s of sides) {
  const x = bank * s
  box(stone, ash, x + 0.64 * s, 1.273, Z, 2.05, 9.395, 14.51)
  box(stone, pale, x + 0.997 * s, 6.912, Z, 1.22, 2.345, 14.51)
  box(stone, grey, x + 0.095 * s, 5.894, Z, 1.39, 0.167, 14.73)
  for (const sign of sides) {
    const z = Z + 7.31 * sign
    for (let i = 0; i < 5; i++) {
      const xx = x + s * (0.64 + 2.39 * i)
      box(stone, i % 2 ? ash : pale, xx, 2.01, z, 2.38, 10.9 - i * 0.15, 0.281)
      box(stone, grey, xx, 7.442 - i * 0.075, z, 2.38, 0.145, 0.34)
      const bedZ = z + 0.152 * sign
      for (let j = 0; j < 7; j++) {
        const rowY = 6.57 - j * 1.39
        box(stone, grey, xx, rowY, bedZ, 2.333, 0.026, 0.022)
        for (const d of [-0.93, 0.93])
          rod(
            steel,
            dull,
            [xx + d, rowY - 0.18, bedZ],
            [xx + d, rowY - 0.18, bedZ + sign * 0.033],
            0.038,
            8,
            0.031,
            true,
          )
      }
    }
    // A wing wall meets the sloping embankment at the outer verge.
    for (let i = 0; i < 16; i++) {
      const xx = x + s * (i * 4),
        nx = xx + s * 4
      const section = (u) => {
        const t = Math.abs(u) - bank,
          f = Math.min(1, t / 12),
          top = grade(u) - 0.244
        return [
          [u, top, Z + sign * 7.025],
          [u, top - 0.487, Z + sign * 7.12],
          [u, top - 1.191, Z + sign * (7.36 + 0.39 * f)],
          [u, top - 2.72, Z + sign * (7.62 + 1.65 * f)],
          [u, 0.23, Z + sign * (8.23 + 6.6 * f)],
          [u, -3.8, Z + sign * (8.76 + 8.07 * f)],
        ]
      }
      const a = section(xx),
        b = section(nx)
      for (let n = 0; n < a.length - 1; n++)
        face(stone, [0x50535a, 0x57624b, 0x4b6143, 0x3d573c, 0x353939][n], a[n], b[n], b[n + 1], a[n + 1], [
          0,
          0,
          sign,
        ])
    }
  }
}

// New Jersey barriers, box-section rail, and the inward-turned safety screen.
const paved = [
  ...Array.from({ length: 16 }, (_, i) => [-end + 4 * i, -end + 4 * (i + 1)]),
  ...spans,
  ...Array.from({ length: 16 }, (_, i) => [bank + 4 * i, bank + 4 * (i + 1)]),
]
for (const [a, b] of paved) {
  const ramp = Math.abs((a + b) / 2) > bank
  along(rubber, 0x4a4542, a + 0.024, b - 0.024, -0.069, Z, 0.142, 13.757)
  if (ramp) along(stone, ash, a - 0.011, b + 0.011, -0.292, Z, 0.321, 14.202)
  for (const s of sides) {
    // Lane edges, centre lines and raised curbs on the upper road surface.
    along(paint, 0xeadfc8, a, b, 0.004, Z + s * 5.062, 0.007, 0.146)
    along(paint, 0xe6b13f, a, b, 0.004, Z + s * 0.104, 0.007, 0.104)
    along(stone, ash, a + 0.018, b - 0.018, 0.018, Z + s * 6.282, 0.254, 1.677)
    const z = Z + s * 6.883
    const count = Math.ceil((b - a) / 4.8)
    for (let j = 0; j < count; j++) {
      const x = mix(a, b, j / count) + 0.012,
        y = mix(a, b, (j + 1) / count) - 0.012
      const wall = [
        [0.072, 0.306],
        [0.281, 0.306],
        [0.493, 0.197],
        [0.893, 0.167],
        [0.943, 0.115],
      ]
      for (let k = 0; k < wall.length - 1; k++) {
        const [p, q] = wall[k],
          [r, t] = wall[k + 1]
        for (const side of sides)
          face(
            stone,
            k === 0 ? grey : k === 1 ? ash : pale,
            [x, grade(x) + p, z + side * q],
            [y, grade(y) + p, z + side * q],
            [y, grade(y) + r, z + side * t],
            [x, grade(x) + r, z + side * t],
            [0, 0, side],
          )
      }
      along(stone, pale, x, y, 0.936, z, 0.017, 0.24)
      for (const step of [0, 0.5]) {
        const post = mix(x, y, step)
        box(steel, dull, post, grade(post) + 0.978, z, 0.234, 0.075, 0.205)
        box(steel, plate, post, grade(post) + 1.166, z, 0.116, 0.375, 0.128)
      }
    }
    rod(steel, inox, [a, grade(a) + 1.34, z], [b, grade(b) + 1.34, z], 0.065, 10)
    rod(steel, dull, [a, grade(a) + 1.15, z], [b, grade(b) + 1.15, z], 0.028, 8)
  }
}
for (const s of sides) {
  const p = (x, y) => [x, deck + y, Z + s * (6.89 - 0.33 * Math.max(0, y - 2.19))]
  const n = 16
  for (let i = 0; i <= n; i++) {
    const x = mix(-16, 16, i / n)
    rod(steel, dull, p(x, 1.06), p(x, 2.19), 0.049, 8)
    rod(steel, dull, p(x, 2.19), p(x, 2.661), 0.049, 8)
    box(steel, plate, x, deck + 1.372, Z + s * 6.89, 0.17, 0.125, 0.115)
    if (i === n) break
    // Welded panels stop above the centre lane. Rods have no glow.
    for (let j = 1; j < 10; j++) rod(steel, 0x595e62, p(x + j * 0.2, 1.374), p(x + j * 0.2, 2.19), 0.008, 5)
  }
  for (const h of [1.653, 1.925, 2.19, 2.411, 2.66])
    rod(steel, h > 2.5 ? plate : dull, p(-16, h), p(16, h), h > 2.5 ? 0.044 : 0.014, 8)
}

// A pair of service conduits and junction boxes run the full width of the span.
for (const s of sides) {
  const cableZ = Z + s * 5.062
  for (const u of [-0.11, 0.11])
    rod(steel, dull, [-bank, 6.826, cableZ + u], [bank, 6.826, cableZ + u], 0.063, 12)
  for (let j = -10; j <= 10; j++) {
    const x = j * 3
    box(steel, plate, x, 6.733, cableZ, 0.092, 0.061, 0.577)
    for (const u of sides)
      rod(steel, plate, [x, 6.75, cableZ + 0.23 * u], [x, 7.857, cableZ + 0.23 * u], 0.024, 6)
  }
  for (const x of [-11.88, 11.88]) {
    box(steel, plate, x, 6.809, cableZ, 0.73, 0.318, 0.56)
    box(steel, dull, x, 6.642, cableZ, 0.67, 0.043, 0.52)
  }
}

// Low-profile sealed sodium housings. No tiny glowing filaments that alias
// down the carriageway. Lens profiles are mipmapped through the regular importer.
for (const x of [-6, 6]) {
  for (const side of sides) {
    const a = x + side * 0.605
    box(steel, seam, a, 6.188, Z, 0.136, 0.084, 0.655)
    rod(steel, dull, [a, 6.118, Z], [a, 6.359, Z], 0.05, 10)
  }
  box(steel, seam, x, 6.086, Z, 1.721, 0.137, 0.636)
  box(steel, plate, x, 6.013, Z, 1.548, 0.056, 0.544)
  box('Sodium lens', white, x, 5.978, Z, 1.441, 0.069, 0.467)
  for (const side of sides) box('Sodium lens', white, x, 6.055, Z + side * 0.318, 1.344, 0.111, 0.022)
  for (const outward of sides)
    for (let i = 0; i < 5; i++)
      box(steel, dull, x + outward * (0.676 + i * 0.039), 6.073, Z, 0.013, 0.171, 0.654)
}

// Raised service-road masts, with swept elbows and shielded broad optics.
for (const s of sides) {
  const x = 20.8 * s,
    z = Z + 6.63 * s
  const bottom = grade(x)
  const axis = (dy, dz = 0) => [x, bottom + dy, z - s * dz]
  box(steel, dull, x, bottom + 0.274, z, 0.56, 0.267, 0.58)
  rod(steel, plate, axis(0.25), axis(1.83), 0.162, 14, 0.137)
  rod(steel, plate, axis(1.83), axis(7.23), 0.122, 14, 0.073)
  for (const h of [1.06, 1.44, 1.83, 7.17])
    rod(steel, seam, axis(h), axis(h + 0.042), h > 3 ? 0.078 : 0.15, 14)
  let point = axis(7.23)
  for (let i = 1; i <= 12; i++) {
    const a = ((Math.PI / 2) * i) / 12,
      next = axis(7.23 + 1.3 * Math.sin(a), 1.3 - 1.3 * Math.cos(a))
    rod(steel, plate, point, next, 0.07, 10)
    point = next
  }
  rod(steel, plate, point, axis(8.53, 3.15), 0.069, 10, 0.048)
  rod(steel, dull, axis(6.84), axis(8.53, 2.15), 0.028, 8)
  const capZ = z - s * 3.26
  box(steel, dull, x, bottom + 8.477, capZ, 0.458, 0.18, 1.12)
  box(steel, plate, x, bottom + 8.544, capZ, 0.432, 0.088, 0.913)
  box('Sodium lens', white, x, bottom + 8.356, capZ, 0.416, 0.111, 1.022)
}

await parkwayGuide(g, Z + edge + 0.94)
for (const [name, b] of g.batches) {
  for (let i = 0; i < b.vertices.length; i += 3) {
    const [x, y, z] = b.vertices.slice(i, i + 3)
    assert.ok(y >= 5.9 || Math.abs(x) > 12.6, 'The underpass must clear the entire road: ' + name)
    assert.ok(Math.abs(z - Z) <= 18, 'Outside the assigned embankment: ' + name)
  }
}
await g.export('public/road/crossing.glb')
