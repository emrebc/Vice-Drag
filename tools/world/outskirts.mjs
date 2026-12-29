// Six independent 192 m verge scenes. All positions remain in road coordinates
// until the path transform. Keep the guideway and overpass envelopes clear.
import sharp from 'sharp'
import { Model } from '../road/mesh.mjs'
import { CylinderGeometry, TorusGeometry, SphereGeometry } from 'three'
import { readFileSync } from 'node:fs'
const pi = Math.PI,
  tau = 2 * pi,
  { sin, cos } = Math
let seed = 48156,
  model,
  block
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const range = (a, b) => a + (b - a) * rand(),
  pick = (a) => a[Math.floor(rand() * a.length)]
const at = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t)
const tint = (rgb, f) =>
  [16, 8, 0].reduce((out, n) => out + (Math.min(255, Math.round(((rgb >> n) & 255) * f)) << n), 0)
const image = (name, w, h = w) => sharp(readFileSync('.local/world/' + name)).resize(w, h)
const palm = await image('fronds.png', 512).png().toBuffer()
const bay = await image('bay.webp', 384).webp({ quality: 90 }).toBuffer()
const windows = await image('glass.webp', 512).webp({ quality: 90 }).toBuffer()
const bark = await image('bark.webp', 256).webp({ quality: 85 }).toBuffer()
const finish = async (data, w, h, n = 3) =>
  sharp(data, { raw: { width: w, height: h, channels: n } })
    .png()
    .toBuffer()
// Wavelets in a shallow canal. The normal field is periodic along each edge.
async function waterNormals() {
  const size = 256,
    buf = Buffer.alloc(size * size * 3)
  const waves = Array.from({ length: 26 }, () => [
    Math.round(range(-5, 5)),
    Math.round(range(4, 66)),
    range(0, tau),
  ])
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const off = (size * j + i) * 3
      let u = 0,
        v = 0
      for (const [kx, ky, p] of waves) {
        const h = sin(p + (tau * (kx * i + ky * j)) / size)
        u += h * kx * 0.24
        v += h * ky * 0.057
      }
      buf[off] = 128 + u
      buf[off + 1] = 128 + v
      buf[off + 2] = 254
    }
  return finish(buf, size, size)
}
const waves = await waterNormals()
// Alpha-cut branch clusters are distributed on many different planes, never
// a single row of billboard trees. Preserve a few holes inside each cluster.
async function leaves() {
  const n = 256,
    data = Buffer.alloc(n * n * 4)
  function mark(x, y, r, col) {
    for (let j = Math.max(0, Math.floor(y - r)); j < Math.min(n, y + r); j++)
      for (let i = Math.max(0, Math.floor(x - r)); i < Math.min(n, x + r); i++) {
        const d = Math.hypot(i - x, j - y)
        if (d >= r) continue
        const o = 4 * (i + j * n)
        data[o] = col >> 16
        data[o + 1] = (col >> 8) & 255
        data[o + 2] = col & 255
        data[o + 3] = Math.min(255, (r - d) * 300)
      }
  }
  function shoot(x, y, a, d, r, k) {
    const bend = range(-0.34, 0.34)
    for (let i = 0; i < 16; i++) {
      const angle = a + (bend * i) / 16
      x += (cos(angle) * d) / 16
      y += (sin(angle) * d) / 16
      mark(x, y, r * (1 - i / 42), 0x362d41)
      if (k < 2) {
        const col = tint(
          pick([0x185049, 0x244453, 0x2d4745, 0x1c3747]),
          (1.15 - y * 0.0026) * range(0.72, 1.28),
        )
        mark(x + range(-7, 7), y + range(-6, 6), range(1.5, 5), col)
      }
    }
    if (k > 0)
      for (const turn of [-0.71, 0, 0.73])
        shoot(x, y, a + bend + turn + range(-0.33, 0.33), d * range(0.63, 0.87), r * 0.71, k - 1)
  }
  for (let i = 0; i < 7; i++) shoot(127, 206, -2.53 + 0.317 * i, range(28, 51), 2.9, 4)
  return finish(data, n, n, 4)
}
const copse = await leaves()
const A = 'costa.fabric',
  P = 'costa.palm',
  L = 'costa.canopy',
  B = 'costa.bark',
  W = 'costa.horizon',
  R = 'Ripples',
  G = 'costa.ground',
  T = 'Steel',
  N = 'Tube',
  H = 'Warm',
  X = 'Beacons'
const box = (c, x, y, z, w, h, d, m = A, ...rot) => model.box(m, c, x, y, z, w, h, d, ...rot)
const tube = (c, a, b, r, n = 6, m = A, r2 = r, cap = false) => model.bar(m, c, a, b, r, n, r2, cap)
const quad = (m, c, a, b, d, e, uv) => model.quad(m, a, b, d, e, c, uv)
const glow = (m, x, y, z, w, h, l) => box(0xffffff, x, y, z, w, h, l, m)
const line = (m, p, q, r) => tube(0xffffff, p, q, r, 6, m)
const halo = (m, x, y, z, r) => model.part(m, new SphereGeometry(r, 10, 6).translate(x, y, z))
function plate(m, col, x, y, z, rx, rz, h) {
  model.part(m, new CylinderGeometry(rx, rx, h, 32).scale(1, 1, rz / rx).translate(x, y, z), col)
}
function ring(m, col, x, y, z, r, t, n = 32) {
  model.part(m, new TorusGeometry(r, t, 5, n).rotateX(pi / 2).translate(x, y, z), col)
}
async function soil() {
  const n = 256,
    data = Buffer.alloc(n * n * 3)
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = rand(),
        t = 0.65 + 0.34 * v + 0.15 * sin(i * 0.049) * sin(j * 0.0736) + 0.1 * sin((j + i) * 0.19635)
      const k = 3 * (i * n + j)
      data[k] = 203 * t
      data[k + 1] = 192 * t
      data[k + 2] = 208 * t
    }
  return finish(data, n, n)
}
const dirt = await soil()
function scene(i) {
  block = i
  seed = 3491 + i * 781
  model = new Model('Wetlands ' + i)
  model.doc.getRoot().getAsset().copyright = 'Vice Drag • Coastal wetlands. Palm tree bark © Poly Haven CC0.'
  for (const [name, albedo] of [
    [A, null],
    [P, palm],
    [B, bark],
    [L, copse],
    [G, dirt],
    [W, windows],
  ]) {
    model.define(name, { albedo, unlit: true })
    if (name === P || name === L)
      model.batches.get(name).m.setDoubleSided(true).setAlphaMode('MASK').setAlphaCutoff(0.38)
  }
  model.define(R, { albedo: bay, normal: waves, rough: 0.185, metal: 0.36, base: 0x7299bd })
  for (const [name, intensity, col] of [
    [N, 1.85, 0x2dd6f5],
    [H, 2.12, 0xffbf74],
    [X, 2.45, 0xff3b4d],
  ]) {
    model.define(name, { base: col, emission: col, strength: intensity, rough: 0.44 })
  }
}
const corridor = (id, s, t) => {
  if (id === 3 && Math.abs(t - 96) < 30) return true
  if (
    (id === 0 && s === 1 && t > 63 && t < 154) ||
    (id === 2 && s === -1 && t > 46 && t < 124) ||
    (id === 5 && s === -1 && t < 55) ||
    (id === 5 && s === 1 && t < 94)
  )
    return true
  return false
}
function ground() {
  for (const side of [-1, 1]) {
    const plots = block === 0 || block === 5 || block === 3 || (block === 2 && side === 1)
    const x = (v) => side * v
    // Beds meet the concrete slab at y=-.32 and the canals at y=-2.65.
    function profile(i) {
      const d = i * 4
      const tapered = sin((pi * d) / 192) ** 0.7
      return [
        [12.6, -0.32],
        [14.1, -0.41],
        [16.3, -0.94],
        [24, -1.53],
        [28, -2.4],
        [31, -2.98],
        [44, -3.15],
        [54, -3.15],
        [69, -3.15],
        [83, -3.15],
        [99, -3.15],
      ].map(([u, y]) => {
        if (u >= 28 && plots) y = -2.4
        else if (u >= 28) {
          // The canal shallows to a common bank profile at the joints.
          // Match the dry-side seam even where the next block has no water.
          const depth = Math.min(1, d / 12, (192 - d) / 12)
          y = -2.4 + (y + 2.4 + 0.16 * sin(1.71 * i + block) * tapered) * depth
        }
        return [x(u), y, -d]
      })
    }
    let a = profile(0)
    for (let i = 1; i <= 48; i++) {
      let b = profile(i)
      for (let j = 0; j < a.length - 1; j++) {
        const color = [0x3b4148, 0x313f43, 0x2e4244, 0x364744, 0x242e40][j] || 0x282b3b
        const p = side > 0 ? [a[j], a[j + 1], b[j + 1], b[j]] : [a[j + 1], a[j], b[j], b[j + 1]]
        quad(
          G,
          color,
          ...p,
          p.flatMap((v) => [v[0] / 3, v[2] / 3]),
        )
      }
      const z0 = -i * 4,
        z1 = z0 + 4
      if (!plots) {
        const lo = side > 0 ? 26 : -99,
          hi = side > 0 ? 99 : -26
        for (let k = 0; k < 5; k++) {
          let x0 = lo + ((hi - lo) * k) / 5,
            x1 = x0 + (hi - lo) / 5
          const p = [
            [x0, -2.66, z1],
            [x1, -2.66, z1],
            [x1, -2.66, z0],
            [x0, -2.66, z0],
          ]
          quad(
            R,
            0xb5c9dc,
            ...p,
            p.flatMap((v) => [v[0] / 10, v[2] / 8]),
          )
        }
      }
      a = b
    }
    // Small volcanic limestone patches and bunches of sawgrass on the bank.
    for (let i = 0; i < 122; i++) {
      const d = range(1, 191),
        u = range(13.8, 23.4)
      if (block === 3 && Math.abs(d - 96) < 28.8) continue
      const y = -0.58 - (u - 14.1) * 0.106
      const col = pick([0x213842, 0x2c434a, 0x465044, 0x192b37])
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4 + rand(),
          r = range(0.17, 0.58),
          h = range(0.42, 1.14)
        const p = [x(u), y, -d],
          v = 0.08 * sin(a),
          w = 0.08 * cos(a)
        quad(
          A,
          tint(col, range(0.72, 1.25)),
          p,
          [p[0] + v, p[1], p[2] + w],
          [p[0] + cos(a) * r, p[1] + h, p[2] - sin(a) * r],
          [p[0] + cos(a) * r * 0.37 - v, p[1] + h * 0.6, p[2] - sin(a) * r * 0.37 - w],
        )
      }
      if (i % 6 === 0)
        model.part(
          A,
          new SphereGeometry(range(0.23, 0.49), 6, 4).scale(1, 0.52, 1.5).translate(x(u), y + 0.08, -d),
          pick([0x414754, 0x343d51]),
        )
    }
  }
}
function tree(x, y, z, height, radius = height * 0.34, compact = false) {
  const stem = [x, y, z],
    top = [x + range(-0.5, 0.5), y + 0.76 * height, z + range(-0.5, 0.5)]
  tube(0x2b2431, stem, top, 0.022 * height, compact ? 5 : 9, A, 0.008 * height)
  const n = compact ? 7 : 13
  for (let j = 0; j < n; j++) {
    const a = j * 2.4,
      f = j / n,
      r = (1 - f * 0.7) * radius
    const start = at(stem, top, 0.49 + f * 0.48)
    const end = [x + cos(a) * r, y + height * (0.63 + f * 0.27), z + sin(a) * r]
    tube(0x292732, start, end, 0.009 * height, 4, A, 0.002 * height)
    const h = radius * range(0.81, 1.44),
      w = radius * range(0.58, 0.97)
    for (let k = 0; k < 2; k++) {
      const t = a + pi * 0.5 * k,
        dx = cos(t) * w,
        dz = sin(t) * w
      const [u, v, b] = end
      quad(
        L,
        pick([0xb1b0b8, 0x84849b, 0x938598, 0x90a3b9]),
        [u - dx, v - h * 0.46, b - dz],
        [u + dx, v - h * 0.46, b + dz],
        [u + dx * 0.84, v + h * 0.69, b + dz * 0.84],
        [u - dx * 0.84, v + h * 0.69, b - dz * 0.84],
      )
    }
  }
}
function palmTree(x, y, z, height) {
  const radius = range(0.158, 0.23),
    lean = range(-1.2, 1.2),
    drift = range(-1, 1)
  const pt = (t) => [x + lean * t * (2 - t), y + t * height, z + drift * t]
  const trunk = (t, a) => {
    const p = pt(t),
      r = radius * (0.8 + 0.2 * (1 - t) + 0.37 * (1 - t) ** 12 + 0.17 * t ** 8)
    return [p[0] + r * cos(a), p[1], p[2] - r * sin(a)]
  }
  for (let j = 0; j < 7; j++)
    for (let k = 0; k < 9; k++) {
      const t = j / 7,
        q = (j + 1) / 7,
        f = t * height * 0.48,
        l = q * height * 0.48,
        u = k / 9,
        v = (k + 1) / 9
      quad(B, 0x958da9, trunk(t, tau * u), trunk(t, tau * v), trunk(q, tau * v), trunk(q, tau * u), [
        u,
        -f,
        v,
        -f,
        v,
        -l,
        u,
        -l,
      ])
    }
  const [u, v, w] = pt(1),
    size = height * 0.17 + 1.76
  tube(0x513d39, pt(0.96), [u, v + 0.26, w], radius * 1.2, 7, A, radius * 1.5)
  for (let j = 0; j < 16; j++) {
    const a = 2.399 * j + lean,
      f = j / 16,
      thet = 1.1 - f * 1.84 + range(-0.18, 0.18),
      q = size * range(0.74, 1.1)
    const wind = range(-0.14, 0.12),
      row = (j % 2) * 0.5
    function edge(t, side) {
      const l = q * t * cos(thet),
        h = q * (t * sin(thet) - 0.46 * t * t),
        b = q * (wind * t * t + side * 0.192)
      return [u + l * cos(a) - b * sin(a), v + h - 0.14 * q * Math.abs(side), w + l * sin(a) + b * cos(a)]
    }
    for (let k = 0; k < 5; k++)
      for (let l = -1; l < 1; l++) {
        const t = k / 5,
          p = (k + 1) / 5,
          r = row + (l + 1) * 0.25
        quad(
          P,
          pick([0x9b9fcb, 0xa6b5bc, 0xa2a1ba]),
          edge(t, l),
          edge(p, l),
          edge(p, l + 1),
          edge(t, l + 1),
          [t, r, p, r, p, r + 0.25, t, r + 0.25],
        )
      }
  }
}

// Cedar distribution line. The short cantilevers and porcelain discs keep
// each circuit on its own catenary, with shared endpoints at block seams.
function distribution() {
  const x = -32,
    y = 12.7
  const pole = (d, height) => {
    const z = -d
    tube(0x423240, [x, -3.2, z], [x, height + 0.27, z], 0.21, 9, A, 0.125)
    tube(0x817265, [x, height + 0.25, z], [x, height + 0.34, z], 0.15, 8, T, 0.15, true)
    box(0x493d45, x, height - 0.38, z, 4.35, 0.24, 0.19)
    for (const side of [-1, 1]) {
      tube(0x413b44, [x, height - 1.61, z], [x + 1.52 * side, height - 0.44, z], 0.057, 5)
      for (const dx of [0.58, 1.89]) {
        const u = x + side * dx
        tube(0x42404b, [u, height - 0.31, z], [u, height, z], 0.057, 6)
        for (let k = 0; k < 3; k++)
          tube(
            0x666277,
            [u, height - 0.23 + k * 0.082, z],
            [u, height - 0.19 + k * 0.082, z],
            0.128,
            7,
            A,
            0.1,
          )
      }
    }
    if (d === 24 || d === 168) {
      tube(0x585969, [x + 0.48, height - 2.64, z], [x + 0.48, height - 1.4, z], 0.34, 14, T, 0.34, true)
      for (const dy of [-2.64, -2.28, -1.43]) ring(T, 0x888998, x + 0.48, height + dy, z, 0.34, 0.029, 16)
      for (const dz of [-0.16, 0.16])
        tube(0x504348, [x + 0.48, height - 1.41, z + dz], [x + 0.48, height - 1, z + dz], 0.085, 7)
      box(0x483341, x + 0.19, height - 1.62, z, 0.62, 0.125, 0.2)
      box(0x483341, x + 0.19, height - 2.57, z, 0.62, 0.125, 0.2)
    }
  }
  const spans =
    block === 3
      ? [
          [-24, y],
          [24, y],
          [58, 16],
          [134, 16],
          [168, y],
          [216, y],
        ]
      : [
          [-24, y],
          [24, y],
          [72, y],
          [120, y],
          [168, y],
          [216, y],
        ]
  // Underground crossing at the quay. Resume aerial lines beyond the welcome sign.
  if (block === 5) spans.splice(0, 2)
  for (const [d, h] of spans) if (d > 0 && d < 192) pole(d, h)
  for (let k = 1; k < spans.length; k++) {
    const [a, u] = spans[k - 1],
      [b, v] = spans[k]
    // Stop the mesh at 0 and -192; the other block continues the same span.
    if (block === 3 && a === 58) continue
    for (const dx of [-1.89, -0.58, 0.58, 1.89]) {
      const wire = (d) => {
        const t = (d - a) / (b - a)
        return [x + dx, u * (1 - t) + v * t - (b - a) * 0.091 * t * (1 - t), -d]
      }
      const lo = Math.max(a, 0.025),
        hi = Math.min(b, 191.975)
      for (let j = 0; j < 8; j++)
        tube(0x151422, wire(lo + ((hi - lo) * j) / 8), wire(lo + ((hi - lo) * (j + 1)) / 8), 0.024, 4)
    }
  }
}
// A trussed inland signal tower, with red obstructors and three rack faces.
function relay(x, z, h) {
  const section = (f, k) => [
    x + cos((k * tau) / 3) * (0.64 + 1.53 * (1 - f) ** 2),
    -3 + h * f,
    z + sin((k * tau) / 3) * (0.64 + 1.53 * (1 - f) ** 2),
  ]
  for (let j = 0; j < 13; j++) {
    const stain = j > 7 && j % 2 ? 0x804453 : 0x42435b
    for (let k = 0; k < 3; k++) {
      const a = section(j / 13, k),
        b = section((j + 1) / 13, k),
        d = section(j / 13, k + 1),
        e = section((j + 1) / 13, k + 1)
      tube(stain, a, b, 0.113, 7)
      tube(stain, a, d, 0.086, 6)
      tube(0x373c53, a, e, 0.071, 5)
      tube(0x373c53, b, d, 0.071, 5)
      if (j === 12 || j === 11) {
        const slot = at(a, b, 0.7),
          u = (slot[0] - x) * 0.85,
          v = (slot[2] - z) * 0.85
        tube(0x474960, slot, [slot[0] + u, slot[1], slot[2] + v], 0.069, 6)
        box(0x746c81, slot[0] + u, slot[1], slot[2] + v, 0.28, 1.62, 0.55, T, 0, (-k * tau) / 3)
      }
      if (j > 0 && j % 5 === 0) halo(X, ...a, 0.155)
    }
  }
  tube(0x474757, [x, h - 4, z], [x, h + 0.42, z], 0.18, 8, T, 0.065)
  halo(X, x, h + 0.46, z, 0.25)
  for (const sign of [-1, 1]) {
    const u = x + sign * 1.25
    tube(0x676379, [x, h - 12, z], [u, h - 12, z], 0.11)
    model.part(A, new SphereGeometry(0.96, 20, 9).scale(0.41, 1, 1).translate(u, h - 12, z), 0x666982)
  }
}
function waterTower(x, z, h) {
  const r = 4.68
  for (let i = 0; i < 6; i++) {
    const p = (j, t) => [
      x + cos((j * tau) / 6) * (4.42 - 0.91 * t),
      -2.72 + (h + 1.95) * t,
      z + sin((j * tau) / 6) * (4.42 - 0.91 * t),
    ]
    tube(0x5c5864, p(i, 0), p(i, 1), 0.182, 9, A, 0.133)
    for (let j = 0; j < 3; j++) {
      tube(0x585164, p(i, j / 3), p(i + 1, j / 3), 0.079)
      tube(0x4a455b, p(i, j / 3), p(i + 1, (j + 1) / 3), 0.047)
      tube(0x4a455b, p(i + 1, j / 3), p(i, (j + 1) / 3), 0.047)
    }
  }
  tube(0x464460, [x, -3, z], [x, h, z], 0.52, 12)
  tube(0x504f63, [x, h - 2.19, z], [x, h, z], 1.1, 40, A, r)
  tube(0x79788c, [x, h, z], [x, h + 4.6, z], r, 40, A, r)
  for (let j = 0; j < 40; j++) {
    const a = (j * tau) / 40
    tube(0x676476, [x + r * cos(a), h, z + r * sin(a)], [x + r * cos(a), h + 4.54, z + r * sin(a)], 0.034, 5)
    tube(0x4b4a60, [x + 5 * cos(a), h, z + 5 * sin(a)], [x + 5 * cos(a), h + 1.04, z + 5 * sin(a)], 0.039, 5)
  }
  for (const y of [h, h + 0.52, h + 1.04]) ring(A, 0x686379, x, y, z, 5, 0.049, 40)
  ring(A, 0x3e465b, x, h + 3.87, z, r, 0.154, 40)
  ring(A, 0x95385a, x, h + 3.55, z, r, 0.137, 40)
  plate(A, 0x4b4760, x, h, z, 5.15, 5.15, 0.18)
  tube(0x655264, [x, h + 4.6, z], [x, h + 6.31, z], 4.89, 40, A, 0.31, true)
  tube(0x514456, [x, h + 6.28, z], [x, h + 7.14, z], 0.19, 8, T, 0.09)
  halo(X, x, h + 7.21, z, 0.174)
  for (let i = 0; i < 2; i++)
    tube(0x64657b, [x - 4.54, -2.4, z + i * 0.56], [x - 4.54, h, z + i * 0.56], 0.06)
  for (let i = 0; i < h + 2; i += 0.45)
    tube(0x787897, [x - 4.54, i - 2, z], [x - 4.54, i - 2, z + 0.56], 0.037)
}
// A distant, humid skyline with occasional aircraft beacons. The facade
// atlas is municipal glazing, with scale held in metres rather than per wall.
function glazing(x1, z1, x2, z2, y, h, cols, rows, col = 0xffffff) {
  const u = rand(),
    v = rand(),
    k = u + cols / 12,
    l = v + rows / 15
  quad(W, col, [x1, y, z1], [x2, y, z2], [x2, y + h, z2], [x1, y + h, z1], [u, l, k, l, k, v, u, v])
}
function skyline(side, dist, count, height) {
  for (let j = 0; j < count; j++) {
    const x = side * (dist + range(0, 18)),
      d = ((j + 0.5) * 192) / count
    const y = -3.14,
      z = -d,
      w = range(8, 14),
      len = range(7, Math.min(18, 180 / count)),
      h = range(0.34, 1) * height
    const color = pick([0x0f132b, 0x141834, 0x212036, 0x15172d])
    box(color, x, y + h / 2, z, w, h, len)
    const a = x - side * (w / 2 + 0.012),
      b = z + len / 2 + 0.016
    glazing(x - w / 2, b, x + w / 2, b, -2, h - 2, Math.round(w / 3.5), Math.round(h / 3.5), 0x948eaa)
    glazing(
      a,
      z - (side * len) / 2,
      a,
      z + (side * len) / 2,
      -2,
      h - 2,
      Math.round(len / 3.2),
      Math.round(h / 3.7),
      0x847d9f,
    )
    box(color, x, h - 2.24, z, w * 0.69, 2.18, len * 0.7)
    if (j % 3 === 0) {
      tube(0x4d4156, [x, h - 1.26, z], [x, h + 2, z], 0.091, 5)
      halo(X, x, h + 2.07, z, 0.12)
    }
    if (j % 4 === 0) glow(j % 8 === 0 ? N : H, x, h - 4.25, b + 0.04, w, 0.095, 0.07)
  }
}
function parking(x, z, w, l, rangeY = -2.38) {
  box(0x27243a, x, rangeY - 0.14, z, w, 0.28, l)
  for (const s of [-1, 1]) {
    box(0x505266, x + w * 0.5 * s, rangeY, z, 0.16, 0.19, l)
    box(0x505266, x, rangeY, z + s * l * 0.5, w, 0.19, 0.16)
  }
  for (let j = -l * 0.35; j < l * 0.35; j += 3.24)
    box(0x70677a, x - w * 0.36, rangeY + 0.018, z + j, 5.2, 0.02, 0.13)
}
function pump(x, z) {
  const y = -2.32
  box(0x79767b, x, y + 0.17, z, 1.46, 0.31, 3.17)
  box(0xa73848, x, y + 0.82, z, 1.02, 0.98, 1.65)
  box(0xbeb1b0, x, y + 1.67, z, 1.03, 0.87, 1.67)
  for (const s of [-1, 1]) {
    box(0x161e2c, x + s * 0.53, y + 1.69, z, 0.035, 0.56, 1.04)
    glow(N, x + s * 0.56, y + 1.75, z, 0.023, 0.18, 0.47)
    const p = [x + s * 0.47, y + 1.8, z + 0.71]
    for (let i = 0; i < 10; i++) {
      const hose = (t) => [p[0] + s * 0.4 * sin(t * pi), p[1] - 1.14 * sin(pi * t), p[2] + 0.14 * t]
      tube(0x171729, hose(i / 10), hose((i + 1) / 10), 0.041, 5)
    }
    tube(0xb27739, [x, y + 0.2, z + s * 1.3], [x, y + 1.2, z + s * 1.3], 0.098, 8)
  }
}
function forecourt() {
  const x = 39,
    z = -105
  parking(46, z, 33, 80)
  // Split fascia and inset overhead light troughs.
  for (const [y, w, h, d, c] of [
    [3.79, 13, 0.39, 46, 0x606386],
    [4.15, 13.56, 0.68, 46.25, 0xb22742],
    [4.67, 13.83, 0.36, 46.51, 0xd7ae8d],
  ]) {
    box(c, x, y, z, w, h, d)
  }
  for (const s of [-1, 1]) {
    glow(X, x + s * 6.81, 4.18, z, 0.086, 0.28, 46.26)
    glow(H, x, 4.55, z + s * 23.287, 13.85, 0.14, 0.08)
    glow(H, x + s * 6.92, 4.59, z, 0.072, 0.13, 46.53)
    for (let k = -1; k < 2; k++) {
      const u = x + s * 3.39,
        p = z + k * 14.4
      box(0x847793, u, 0.72, p, 0.65, 5.92, 0.65)
      box(0xc9adb4, u, 3.32, p, 0.69, 0.49, 2.49)
      glow(H, u, 3.29, p - s * 1.65, 2.16, 0.094, 1.12)
      pump(u, p + 2.13)
      pump(u, p - 2.13)
      plate(A, 0x3c354c, u, -2.364, p, 2.85, 5.75, 0.016)
    }
  }
  const a = 56
  box(0x5a536d, a, 0.38, z, 12, 5.52, 37)
  box(0x744457, a, 3.29, z, 12.47, 0.66, 37.5)
  box(0xb67a6d, a, 3.63, z, 12.61, 0.13, 37.87)
  glow(N, a - 6.28, 3.2, z, 0.08, 0.115, 37.56)
  for (let j = 0; j < 11; j++) {
    const k = z - 15 + j * 3
    box(0x6f5b61, a - 6.1, 0.12, k, 0.19, 4.66, 2.97)
    box(pick([0xe6a45b, 0x9d8e8a, 0xd19766, 0xc87c63]), a - 6.24, 0.19, k, 0.2, 3.52, 2.81)
    glow(H, a - 6.36, 1.78, k, 0.06, 0.095, 2.78)
    for (let n = 0; n < 4; n++) box(0x654e62, a - 6.35, -0.82 + n * 0.34, k, 0.08, 0.21, 2.39)
  }
  for (let i = 0; i < 3; i++) {
    box(0x393856, a, 4.1, z - 7 + 8 * i, 2.8, 1.45, 4.5)
    for (let k = 0; k < 6; k++) box(0x111b34, a - 1.44, 3.63 + k * 0.183, z - 7 + 8 * i, 0.11, 0.061, 3.75)
  }
}

// Low, long roadside motor lodge. Rooms open onto an exterior gallery;
// individual shutters, beams, railings, casements and wall sconces.
function motel(x, z) {
  const s = Math.sign(x),
    u = (t) => x - s * t
  parking(x - 3 * s, z, 25, 81)
  box(0x625776, x, 1.86, z, 12, 8.41, 59)
  for (const floor of [0, 1]) {
    const y = -2.22 + floor * 4.22
    box(0x54475d, u(1.1), y + 0.08, z, 14.38, 0.24, 59.59)
    box(0x272436, u(8.38), y + 0.02, z, 0.21, 0.14, 59.8)
    for (let j = -6; j <= 6; j++) {
      const d = z + j * 4.39
      const tintRoom = pick([0x382c47, 0xc1885f, 0xe69f66, 0x4a567e, 0xa36050])
      box(0x211f36, u(6.075), y + 1.81, d, 0.17, 2.89, 3.37)
      box(tintRoom, u(6.188), y + 2.1, d + 0.49, 0.08, 1.82, 1.91)
      for (let k = 0; k < 4; k++)
        box(tint(tintRoom, 0.75), u(6.244), y + 2.1, d - 0.31 + k * 0.54, 0.034, 1.83, 0.09)
      box(0x256072, u(6.222), y + 1.428, d - 1.117, 0.134, 2.64, 0.955)
      box(0xdfb490, u(6.308), y + 1.41, d - 1.46, 0.073, 0.125, 0.113)
      box(0x9b8686, u(7.95), y + 2.1, d + 1.956, 0.25, 4.2, 0.23)
      if (floor) {
        box(0x3d3950, u(8.01), y + 1.32, d, 0.11, 0.095, 4.405)
        for (let n = 0; n < 9; n++) box(0x68516c, u(8.01), y + 0.71, d - 1.97 + n * 0.47, 0.048, 1.13, 0.047)
      }
      if (j % 2 === 0) {
        glow(H, u(6.46), y + 2.34, d + 1.73, 0.19, 0.54, 0.154)
        box(0x624955, u(6.42), y + 2.68, d + 1.73, 0.43, 0.13, 0.39)
      }
    }
  }
  // Parapet fluting and shaped entrance fin.
  box(0x735e78, u(1), 6.48, z, 15.4, 0.62, 60.17)
  box(0x353553, u(1), 6.95, z, 15.75, 0.39, 60.6)
  glow(N, u(8.92), 6.922, z, 0.118, 0.15, 60.63)
  glow(N, u(1), 6.922, z + 30.348, 15.752, 0.15, 0.102)
  for (let j = 0; j < 9; j++) {
    const d = z + 21 + j * 0.47
    const h = 9.3 + 3.91 * sin(((j + 1) * pi) / 10)
    box(0x596286, u(8.65), h / 2 - 2.34, d, 1.46, h, 0.45)
    glow(j % 3 === 0 ? H : N, u(9.411), h / 2 - 1.96, d, 0.063, h - 0.92, 0.092)
  }
  for (let j = -1; j <= 1; j++) {
    box(0x35304e, x, 7.53, z + j * 15, 2.89, 1.22, 3.67)
    for (let i = 0; i < 4; i++) box(0x24223a, u(1.474), 7.16 + i * 0.22, z + j * 15, 0.09, 0.086, 3.31)
  }
}
function depot(x, z) {
  const u = (t) => x - Math.sign(x) * t
  box(0x444258, x, 2.5, z, 20, 9.81, 51)
  box(0x282538, x, 7.52, z, 20.72, 0.71, 51.48)
  for (const s of [-1, 1]) box(0x585267, x, 7.84, z + 25.72 * s, 20.9, 0.29, 0.13)
  for (let i = -3; i <= 3; i++) {
    const p = z + i * 6.75
    box(0x222232, u(10.16), 0.71, p, 0.43, 6.2, 5)
    box(0x49435a, u(10.4), 0.75, p, 0.124, 5.86, 4.32)
    for (let k = 0; k <= 10; k++) box(0x2a263a, u(10.49), -1.74 + k * 0.53, p, 0.053, 0.063, 4.32)
    box(0x34324e, u(11.1), 4.69, p, 2.37, 0.24, 5.77)
    glow(i % 4 === 0 ? N : H, u(11.83), 4.54, p, 0.65, 0.135, 2.6)
    for (const a of [-1, 1])
      tube(0x93754d, [u(11.1), -2.43, p + 2.19 * a], [u(11.1), -0.73, p + 2.19 * a], 0.11, 6, A, 0.11, true)
  }
  for (let j = -4; j <= 4; j++) box(0x504d61, x + 2.17 * j, 2.52, z + 25.61, 0.13, 9.9, 0.22)
  for (let j = -2; j <= 2; j++) {
    const p = z + j * 10
    box(0x292943, x, 8.34, p, 4.7, 1.17, 3.85)
    for (const side of [-1, 1])
      tube(0x625a71, [x + side * 1.23, 8.8, p], [x + side * 1.23, 9.45, p], 0.78, 16, T, 0.92, true)
  }
}
function jetty(x, z) {
  const s = Math.sign(x),
    p = (t) => x + s * t
  for (let k = 0; k < 40; k++)
    box(pick([0x4a3949, 0x343347, 0x46344c]), p(k * 0.47), -1.55, z, 0.456, 0.26, 3.3)
  for (let k = 0; k < 6; k++)
    for (const side of [-1, 1]) {
      const a = p(k * 3.6),
        b = z + 1.52 * side
      tube(0x473a3c, [a, -3.29, b], [a, -0.35, b], 0.165, 8, A, 0.147, true)
      if (k % 2 === 1) glow(H, a, -0.266, b, 0.194, 0.132, 0.194)
      if (k < 5) tube(0x716378, [a, -0.57, b], [p((k + 1) * 3.6), -0.57, b], 0.078)
    }
  for (const side of [-1, 1]) {
    for (const l of [-1, 1]) box(0x3b3042, p(15 + 2.8 * l), 0.32, z + side * 1.65, 0.18, 3.88, 0.18)
    box(0x3f485a, p(15), 2.83, z + 1.18 * side, 7.84, 0.27, 2.83, A, 0.46 * side)
    box(0x2b273a, p(15), 1.81, z + side * 2.24, 7.69, 0.26, 0.18)
  }
  glow(H, p(15), 1.84, z, 1.44, 0.158, 0.24)
}
// Shallow-draft skiff moored to a marsh jetty. The folded chine and
// tubular poling platform read as silhouettes across the moonlit water.
function skiff(x, z) {
  const hull = (t, side, v) => {
    const bow = Math.max(t * 2 - 1, 0)
    return [
      x + side * (0.84 + 0.29 * v) * (1 - 0.91 * bow ** 2.4),
      -2.8 + v * 0.86 + 0.31 * bow ** 2,
      z + 3.35 - 6.7 * t,
    ]
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 18; j++) {
      const a = j / 18,
        b = (j + 1) / 18
      const part = (v, w, c) => {
        const p = [hull(a, side, v), hull(b, side, v), hull(b, side, w), hull(a, side, w)]
        quad(A, c, ...(side === 1 ? p : p.reverse()))
      }
      part(0, 0.79, 0x384863)
      part(0.79, 0.92, 0x267478)
      part(0.92, 1, 0x8a8694)
      tube(0x6e6c77, hull(a, side, 1), hull(b, side, 1), 0.037, 5)
      const p = [hull(a, -1, 1), hull(a, 1, 1), hull(b, 1, 1), hull(b, -1, 1)]
      if (side === 1) quad(A, 0x675e68, ...p)
    }
    for (const d of [-1, 1]) {
      tube(
        0x857886,
        [x + 0.52 * side, -1.94, z + 0.15 + d * 0.67],
        [x + 0.49 * side, 0.47, z + d * 0.51],
        0.053,
        6,
      )
      tube(
        0x786f80,
        [x + 0.87 * side, -1.94, z + 2.93],
        [x + 0.74 * side, -0.47, z + 2.41 + d * 0.44],
        0.061,
        6,
      )
    }
  }
  box(0x4e5466, x, -1.36, z, 1.04, 1.13, 0.88)
  box(0x4f5263, x, -0.47, z + 2.41, 1.74, 0.12, 1.11)
  box(0x305468, x, 0.54, z, 1.6, 0.17, 1.96)
  box(0x282a34, x, -2.16, z + 3.41, 0.62, 1.27, 0.61)
  tube(0x888497, [x, 0.56, z], [x + 0.52, 2.73, z + 0.35], 0.035, 6)
  halo(H, x, 0.67, z + 0.61, 0.086)
  tube(0x8e7c75, [x + 1.13, -1.87, z + 1.39], [x + 1.93, -0.39, z + 2.38], 0.024, 5)
}
function marsh(side) {
  for (let i = 0; i < 5; i++) {
    const d = 20 + i * 37 + range(-4, 4),
      x = side * range(53, 88),
      r = range(3.2, 6.02)
    const blob = new SphereGeometry(1, 14, 5).scale(r, 0.62, r * 1.96).translate(x, -2.71, -d)
    model.part(A, blob, 0x1d3139)
    for (let k = 0; k < 5; k++) {
      const z = -d + range(-4.1, 4.1),
        size = range(4.15, 10)
      tree(x + range(-1.8, 1.8), -2.39, z, size, size * 0.27, true)
    }
  }
  for (let i = 0; i < 69; i++) {
    const d = range(2, 190)
    const x = side * range(23.3, 29.42)
    const u = range(0.76, 1.42)
    for (let j = 0; j < 7; j++) {
      const z = -d + range(-0.67, 0.67),
        a = x + range(-0.63, 0.63)
      const end = [a + range(-0.38, 0.38), -2.41 + u * range(0.37, 1.32), z + range(-0.32, 0.32)]
      const p = [a, -2.72, z]
      quad(
        A,
        pick([0x4c4b42, 0x454e45, 0x3a4944]),
        p,
        [a + 0.124, -2.72, z],
        end,
        at([a - 0.15, -2.72, z], end, 0.41),
      )
    }
  }
}
function stand(side, dist, start, end, num, heights, compact = false) {
  for (let j = 0; j < num; j++) {
    const d = start + ((end - start) * (j + rand() * 0.77)) / num,
      u = range(dist - 3.2, dist + 3.2)
    if ((block === 3 && Math.abs(d - 96) < 42) || (u < 28 && corridor(block, side, d))) continue
    const y = u > 28 ? -2.58 : u > 24 ? -2.29 : -1.02 - (u - 16) * 0.087
    tree(side * u, y, -d, range(...heights), undefined, compact)
  }
}
function verge(side, trees) {
  for (const d of trees) {
    if (corridor(block, side, d)) continue
    const u = range(18.8, 22.4)
    palmTree(u * side, -1.08 - (u - 16) * 0.105, -d, range(8.9, 15.87))
  }
}
function lights(side, dist, list) {
  for (let d of list) {
    const x = side * dist,
      h = range(4.15, 5.8)
    tube(0x464653, [x, -2.53, -d], [x, h, -d], 0.12, 8, T, 0.07)
    tube(0x464653, [x, h, -d], [x - side * 1.71, h + 0.37, -d], 0.083, 6, T, 0.049)
    box(0x4e5266, x - side * 1.65, h + 0.39, -d, 0.87, 0.17, 0.51)
    glow(H, x - side * 1.65, h + 0.27, -d, 0.76, 0.115, 0.45)
  }
}
function sector(i) {
  scene(i)
  ground()
  distribution()
  if (i === 0) {
    skyline(1, 76, 10, 39)
    skyline(-1, 72, 9, 27)
    motel(54, -61)
    depot(-58, -114)
    waterTower(-47, -30, 18)
    stand(1, 45, 119, 172, 7, [5, 9])
    stand(-1, 24, 15, 179, 16, [3, 7])
    verge(1, [15, 42, 59, 163, 178])
    verge(-1, [23, 82, 149, 172])
    lights(1, 33, [24, 57, 91])
    lights(-1, 38, [74, 121, 151])
  } else if (i === 1) {
    marsh(-1)
    marsh(1)
    jetty(26, -97)
    skiff(38, -100.51)
    relay(-44, -136, 36)
    stand(-1, 22, 13, 185, 16, [3, 8])
    stand(1, 22, 12, 81, 7, [3, 7])
    stand(1, 21, 118, 178, 7, [3, 6])
    verge(1, [46, 71, 138])
    verge(-1, [25, 118, 153, 171])
  } else if (i === 2) {
    marsh(-1)
    jetty(-26, -40)
    forecourt()
    waterTower(58, -161, 20.2)
    stand(-1, 22, 10, 176, 15, [3, 7])
    stand(1, 22, 9, 43, 9, [4, 10])
    stand(1, 22, 152, 183, 6, [3, 6])
    stand(1, 80, 14, 181, 21, [5, 11], true)
    verge(1, [15, 57, 75, 141, 154, 175])
    verge(-1, [29, 143, 163])
    lights(1, 30, [61, 99, 145])
  } else if (i === 3) {
    stand(-1, 21, 10, 180, 29, [4, 10])
    stand(1, 22, 10, 179, 26, [3, 8])
    stand(1, 51, 10, 182, 24, [5, 12], true)
    stand(-1, 59, 10, 182, 23, [4, 11], true)
    relay(58, -27, 32)
    verge(1, [12, 44, 142, 177])
    verge(-1, [26, 48, 157, 181])
  } else if (i === 4) {
    marsh(1)
    marsh(-1)
    jetty(-26, -124)
    skiff(-39, -127.6)
    stand(1, 22, 12, 174, 20, [3, 6])
    stand(-1, 22, 17, 92, 11, [3, 6])
    stand(-1, 22, 142, 176, 6, [3, 7])
    verge(1, [27, 92, 126, 170])
    verge(-1, [43, 77, 148])
  } else {
    skyline(-1, 78, 10, 48)
    skyline(1, 75, 9, 43)
    waterTower(-51, -38, 19.46)
    depot(52, -122)
    motel(-52, -136)
    stand(-1, 22, 12, 93, 9, [3, 9])
    stand(1, 43, 12, 54, 11, [4, 12])
    verge(1, [102, 116, 151, 175])
    verge(-1, [25, 44, 89, 116, 165, 181])
    lights(-1, 37, [105, 143, 170])
    lights(1, 34, [102, 127, 156])
  }
}
for (let i = 0; i < 6; i++) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(String(i))) continue
  sector(i)
  await model.export('public/world/outskirts-' + i + '.glb')
}
