// Pelican Bay Bridge • low tide, the last of the rain caught in cyan pylon washes.
// Ten independent, straight 192 m bays. Run from the root with node tools/world/bay-bridge.mjs.
// The tiled deck supplies pavement and lamps. Open guard rails use road/rails.glb.
import assert from 'node:assert/strict'
import { bridgeHeight, bridgeGrade, seaLevel as sea, tile } from '../../src/route.ts'
import sharp from 'sharp'
import { Model } from '../road/mesh.mjs'
import { concrete } from '../road/pavement.mjs'
import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, Quaternion, Vector3 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const tau = Math.PI * 2,
  { cos, sin } = Math
let seed = 77101,
  g
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const range = (a, b) => a + (b - a) * random()
const pick = (xs) => xs[Math.floor(random() * xs.length)]
const mix = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u)
const sides = [-1, 1],
  white = 0xffffff
const S = 'Steel',
  P = 'Paint',
  B = 'Salt concrete',
  W = 'Water',
  L = 'Mint diffuser',
  I = 'Pearl',
  A = 'Incandescent',
  F = 'Fronds',
  G = 'Curtain wall',
  R = 'Aviation',
  C = 'Cable'
const metal = 0xa9b9bc,
  slate = 0x384359,
  al = 0xd4e1e4,
  zinc = 0x687989,
  ash = 0xd1d5d6,
  tar = 0x1a2638
const texture = (file, n) => sharp('.local/world/' + file).resize(n)
const [maps, windows, fronds, bay] = await Promise.all([
  concrete(),
  texture('glass.webp', 384).webp({ quality: 95 }).toBuffer(),
  texture('fronds.png', 512).png().toBuffer(),
  texture('bay.webp', 256).removeAlpha().raw().toBuffer(),
])
// Periodic normals for the sky reflection and low wavelets in the moon path.
async function surface() {
  const n = 256,
    data = Buffer.alloc(n * n * 3)
  const waves = Array.from({ length: 27 }, () => [
    Math.round(range(-12, 12)),
    Math.round(range(6, 96)),
    range(0, tau),
  ])
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let u = 0,
        v = 0
      for (const [a, b, t] of waves) {
        const z = sin(t + (tau * (x * a + y * b)) / n)
        u += z * a * 0.146
        v += z * b * 0.024
      }
      const k = 3 * (x + y * n)
      data[k] = 127 + u
      data[k + 1] = 127 + v
      data[k + 2] = 254
    }
  return sharp(data, { raw: { width: n, height: n, channels: 3 } })
    .webp({ quality: 97 })
    .toBuffer()
}
const normals = await surface()
const stone = {}
for (const [name, size] of [
  ['albedo', 512],
  ['normal', 512],
  ['packed', 256],
])
  stone[name] = await sharp(maps[name]).resize(size).webp({ quality: 90 }).toBuffer()
const extent = 400
const sparks = []
const hues = {
  [I]: [184, 211, 255],
  [L]: [55, 245, 218],
  [R]: [255, 58, 97],
  [A]: [255, 163, 78],
  rose: [255, 61, 153],
  lilac: [161, 134, 255],
}
const reflect = (x, d, kind, power = 1, spread = 1) =>
  sparks.push({
    x,
    d: d + 192 * block,
    color: hues[kind],
    power,
    spread,
    range: Math.min(190, Math.abs(x) * 1.57 + 21),
  })
let block

function begin(i) {
  seed = 8932 + i * 1143
  block = i
  // The next section also casts reflections back onto the current water.
  g = new Model(
    [
      'Mangrove inlet',
      'Oyster key',
      'South sail',
      'Ferry channel',
      'Champagne bow',
      'Reef passage',
      'Sound of lights',
      'North sail',
      'Waterfront',
      'Bayside landing',
    ][i],
  )
  g.doc.getRoot().getAsset().copyright =
    'Vice Drag • Pelican Bay Bridge. Concrete Layers 02 © Rob Tuytel, Poly Haven CC0.'
  g.define(B, { ...(i === 2 || i === 7 ? { ...stone, scale: maps.scale } : {}), rough: 0.78 })

  if (i === 0 || i === 5 || i === 6 || i === 7 || i === 8 || i === 9)
    g.define(G, {
      albedo: windows,
      mask: windows,
      rough: 0.34,
      metal: 0.21,
      emission: 0xbad6ff,
      strength: i >= 8 ? 0.96 : 0.65,
    })
  if (i === 0 || i === 9) {
    g.define(F, { albedo: fronds, rough: 0.78 })
    g.batches.get(F).m.setDoubleSided(true).setAlphaMode('MASK').setAlphaCutoff(0.41)
  }
  for (const [m, h, f] of [
    [L, i === 7 ? 0x45bdff : 0x39efd3, 1.35],
    [A, 0xffb674, i === 4 ? 1.23 : 1.86],
    [R, 0xff4532, 1.22],
    [I, 0xc4ecff, 1.09],
    [C, 0x56959e, 0.45],
  ])
    g.define(m, { base: h, emission: h, strength: f, rough: 0.38, metal: 0.14 })
}
const box = (x, y, z, w, h, d, col = metal, m = S, ...rot) => g.box(m, col, x, y, z, w, h, d, ...rot)
const rod = (a, b, r, col = metal, m = S, n = 10, r2 = r, cap = false) => g.bar(m, col, a, b, r, n, r2, cap)
const tube = (a, b, r, m = L) => rod(a, b, r, white, m, 8)
const line = (a, b, w, d, col = metal, m = S) => {
  const axis = new Vector3(...b).sub(new Vector3(...a))
  const shape = new BoxGeometry(w, axis.length(), d)
  shape.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize()))
  g.part(m, shape.translate(...mix(a, b, 0.5)), col)
}
const disc = (x, y, z, rx, rz, h, col = metal, m = S, n = 24) =>
  g.part(m, new CylinderGeometry(rx, rx, h, n).scale(1, 1, rz / rx).translate(x, y, z), col)
const z0 = -96
function pedestal(s) {
  const x = 16.3 * s
  const base = sea - bridgeHeight(block * tile - z0)
  box(x, base / 2 - 1.2, z0, 7.6, -base + 0.36, 11.8, slate, B)
  box(x, base - 0.25, z0, 9.7, 1.55, 13.84, ash, B)
  box(x, -0.81, z0, 6.71, 0.51, 10.25, metal, B)
  box(x, 0.57, z0, 5.8, 2.83, 8.9, ash, B)
  box(x, 1.68, z0, 6.12, 0.32, 9.23, slate, S)
  box(x, 2.03, z0, 5.64, 0.43, 8.44, metal, S)
  for (const q of sides)
    for (let k = -3; k <= 3; k++) {
      const p = x + q * 2.59,
        z = z0 + k * 1.11
      rod([p, 2.14, z], [p, 2.35, z], 0.09, zinc, S, 10, 0.09, true)
      rod([p, 2.31, z], [p, 2.45, z], 0.122, slate, S, 6, 0.122, true)
    }
  for (const h of [0.29, 1.23]) {
    box(x, h, z0 + 4.492, 4.97, 0.086, 0.095, zinc)
    for (const sign of sides) box(x + sign * 2.916, h, z0, 0.07, 0.086, 8.89, slate)
  }
  for (const q of sides) {
    box(x + q * 2.24, 1.056, z0 + 4.5, 0.36, 0.53, 0.1, tar)
    box(x + q * 2.24, 1.056, z0 + 4.56, 0.28, 0.34, 0.082, white, A)
  }
}
// Faceted concrete box sections with a chamfer at each edge. Each cross
// section inclines at the same rate as the visible recesses and cable saddles.
const axis = (y) => 16.3 + Math.min(1, Math.max(0, (y - 2.12) / 9.88)) * 0.81 - Math.max(0, y - 12) * 0.334
function section(s, h, w, d) {
  const x = s * axis(h),
    a = w / 2,
    b = d / 2,
    r = 0.35
  return [
    [a, b - r],
    [a - r, b],
    [-a + r, b],
    [-a, b - r],
    [-a, -b + r],
    [-a + r, -b],
    [a - r, -b],
    [a, -b + r],
  ].map(([u, v]) => [x + u, h, z0 + v])
}
function shaft(s) {
  const levels = [
    [2.16, 4.79, 7.6],
    [4.1, 4.56, 6.79],
    [12, 4.1, 5.88],
    [22, 3.65, 5.23],
    [34, 3.23, 4.54],
    [48.3, 2.8, 4.02],
    [50.8, 2.37, 3.66],
  ]
  const rings = levels.map((a) => section(s, ...a))
  for (let j = 1; j < rings.length; j++) {
    const low = rings[j - 1],
      high = rings[j]
    for (let k = 0; k < 8; k++) {
      const l = (k + 1) % 8
      g.quad(B, low[k], high[k], high[l], low[l], k % 2 ? 0xf0f5ff : 0xb9ccd8)
    }
    for (const side of sides) {
      const edge = ([y, w, d], offset) => [s * (axis(y) + side * (w / 2 - 0.68)), y, z0 + d / 2 + offset]
      const a = levels[j - 1],
        b = levels[j]
      line(edge(a, 0.018), edge(b, 0.018), 0.39, 0.083, slate)
      line(edge(a, 0.083), edge(b, 0.083), side === 1 ? 0.134 : 0.212, 0.067, white, side === 1 ? I : L)
    }
  }
  const u = axis(50.76) * s
  box(u, 50.76, z0, 2.49, 0.33, 3.78, slate)
  box(u, 51.01, z0, 2.18, 0.18, 3.41, white, I)
  box(u, 51.205, z0, 1.82, 0.23, 3.08, metal)
  disc(u, 51.58, z0, 0.23, 0.23, 0.62, zinc)
  disc(u, 52.05, z0, 0.18, 0.18, 0.35, white, R, 12)
  for (let j = 0; j < 9; j++) {
    const base = 4.13 + j * 0.87
    line(
      [s * (axis(base) - 2.07), base, z0 + 3.43 - 0.051 * j],
      [s * (axis(base) + 2.07), base, z0 + 3.43 - 0.051 * j],
      0.086,
      0.075,
      zinc,
    )
  }
  // Pier cap with sealed lamps and a cantilever inspection platform over the water.
  const x = 19.77 * s
  box(x, 3.05, z0, 3.45, 0.235, 4.74, zinc)
  for (const q of sides) {
    line([s * 18.2, 1.17, z0 + q * 2.1], [s * 21.4, 3.02, z0 + q * 2.1], 0.21, 0.235, slate)
    for (let k = 0; k < 5; k++) {
      const x = s * (18.8 + 0.641 * k)
      rod([x, 3.1, z0 + q * 2.28], [x, 4.26, z0 + q * 2.28], 0.04)
    }
    for (const h of [3.71, 4.25]) rod([s * 18.4, h, z0 + q * 2.28], [s * 21.38, h, z0 + q * 2.28], 0.045)
  }
  for (const h of [3.71, 4.25]) rod([s * 21.38, h, z0 - 2.28], [s * 21.38, h, z0 + 2.28], 0.045)
}
function stay(s, q, i) {
  const x = s * 14.625
  const distance = 16.5 + 8.33 * i
  const y = 21.55 + i * 2.838
  const anchor = [x, 1.23, z0 + q * distance]
  const socket = [s * axis(y), y, z0 + q * (2.68 - 0.027 * (y - 22))]
  const point = (t) => mix(anchor, socket, t)
  const l = Math.hypot(...socket.map((v, i) => v - anchor[i]))
  // Off-white HDPE sheaths glow faintly with reflected teal in the distance.
  rod(anchor, socket, 0.139, 0xd7e6f3, C, 14)
  const ferrule = (a, b, r1, r2, col) => rod(point(a / l), point(b / l), r1, col, S, 16, r2, true)
  ferrule(0, 1.05, 0.395, 0.356, slate)
  ferrule(0.88, 1.26, 0.411, 0.411, metal)
  ferrule(1.24, 3.61, 0.331, 0.196, zinc)
  ferrule(2.15, 2.56, 0.33, 0.33, slate)
  for (let k = 0; k < 4; k++) ferrule(3.26 + k * 0.18, 3.36 + k * 0.18, 0.202, 0.202, metal)
  ferrule(l - 1.67, l - 0.28, 0.183, 0.346, slate)
  ferrule(l - 0.67, l + 0.34, 0.401, 0.45, metal)
  box(socket[0], y, socket[2], 1.05, 1.33, 0.56, slate)
  const z = anchor[2]
  box(x, 0.355, z, 1.65, 1.46, 2.02, ash, B)
  box(x, 1.126, z, 1.72, 0.19, 2.08, zinc)
  box(x, 1.234, z, 1.25, 0.115, 1.71, tar)
  for (const e of sides) {
    for (let k = 0; k < 4; k++) {
      const a = x + 0.728 * e,
        b = z - 0.814 + k * 0.534
      rod([a, 1.21, b], [a, 1.32, b], 0.068, al, S, 6, 0.068, true)
    }
    box(x + e * 0.742, 0.56, z - 0.85 * q, 0.086, 1.04, 0.88, slate, S, -0.28 * q)
  }
}
function sail() {
  for (const s of sides) {
    pedestal(s)
    shaft(s)
    for (const q of sides) for (let i = 0; i < 10; i++) stay(s, q, i)
  }
  if (block === 7) {
    // The city-side harp opens into a taller V brace, framing the arriving skyline.
    for (const s of sides) {
      line([s * 14.3, 20, z0], [0, 28.1, z0], 1.33, 2.11, ash, B)
      line([s * 14.3, 22.46, z0], [0, 28.1, z0], 0.42, 1.65, metal)
      tube([s * 14.3, 20, z0 + 1.14], [0, 28.1, z0 + 1.14], 0.164, L)
      tube([s * 14.3, 22.46, z0 + 0.94], [0, 28.1, z0 + 0.94], 0.109, I)
      for (let j = 1; j < 8; j++) {
        const t = j / 8
        line(
          [s * 14.3 * (1 - t), 20 + 8.1 * t, z0],
          [s * 14.3 * (1 - t), 22.46 + 5.64 * t, z0],
          0.11,
          0.52,
          al,
        )
      }
    }
    box(0, 43, z0, 13.38, 1.44, 3.84, ash, B)
    box(0, 43, z0 + 1.964, 11.7, 0.31, 0.153, white, I)
    return
  }
  // A curved lower tie gives a low, long silhouette from the driver's seat.
  // Box webs, arch fascia, soffit louvers and two inset illumination lines.
  function cross(x, offset, z) {
    return [x, 14.91 - 1.66 * (x / 16.5) ** 2 + offset, z0 + z]
  }
  for (let j = 0; j < 40; j++) {
    const x = -16.5 + (33 * j) / 40,
      y = x + 33 / 40
    const p = (h, z) => cross(x, h, z),
      q = (h, z) => cross(y, h, z)
    g.quad(B, p(0, 1.7), q(0, 1.7), q(1.83, 1.7), p(1.83, 1.7), 0xf1f0ed)
    g.quad(B, p(0, -1.7), p(1.83, -1.7), q(1.83, -1.7), q(0, -1.7), ash)
    g.quad(B, p(0, -1.7), q(0, -1.7), q(0, 1.7), p(0, 1.7), metal)
    g.quad(B, p(1.83, -1.7), p(1.83, 1.7), q(1.83, 1.7), q(1.83, -1.7), ash)
    for (const h of [0.22, 1.59]) {
      tube(p(h, 1.768), q(h, 1.768), 0.111, h < 1 ? L : I)
      rod(p(h, 1.7), q(h, 1.7), 0.139, slate)
    }
    line(p(0.4, 1.741), p(1.43, 1.741), 0.08, 0.11, zinc)
    if (j % 4 === 1) {
      box(x, p(0, 0)[1] - 0.127, z0, 0.53, 0.16, 2.31, slate)
      box(x, p(0, 0)[1] - 0.216, z0, 0.39, 0.052, 2.04, white, L)
    }
  }
  box(0, 44.5, z0, 12.66, 2.88, 3.6, ash, B)
  box(0, 44.5, z0 + 1.832, 11.63, 1.89, 0.116, tar)
  for (let j = -7; j <= 7; j++) box(j * 0.682, 44.5, z0 + 1.925, 0.43, 1.38, 0.118, white, L)
}
// Edge girder, access walk and ribs, all below the road. Never share surfaces
// with the road barriers, and leave the last lamp before each joint exposed.
function span(s, i) {
  const a = 0,
    b = tile
  const z = -(a + b) * 0.5
  const d = b - a
  const beam = (x, y, w, h, color, material = S) =>
    g.part(material, new BoxGeometry(w, h, d, 1, 1, 32).translate(s * x, y, z), color)
  beam(14.08, -0.473, 4.14, 0.44, ash, B)
  for (const x of [12.63, 15.56]) {
    beam(x, -1.134, 0.28, 1.68, zinc)
    for (const h of [-0.372, -1.936]) beam(x, h, 0.693, 0.16, slate)
  }
  for (let k = a + 3; k < b - 3; k += 6) {
    box(s * 14.21, -1, -k, 3.82, 1.34, 0.224, slate)
    line([s * 12.93, -1.84, -k], [s * 15.88, -0.38, -k], 0.27, 0.15, metal)

    box(s * 15.916, -0.14, -k, 0.27, 0.233, 0.35, tar)
  }

  for (const p of [12, 60, 108, 156]) {
    if (p < a + 7 || p > b - 7) continue
    box(s * 13.62, -2.315, -p, 2.732, 0.61, 3.24, ash, B)
    const bottom = sea - 1.65 - bridgeHeight(i * tile + p)
    disc(s * 13.62, (bottom - 2.4) / 2, -p, 1.19, 1.37, -2.4 - bottom, metal, B)
    disc(s * 13.62, bottom + 1.3, -p, 1.81, 2.02, 1.26, slate, B)
    box(s * 13.62, bottom + 2.0, -p, 3.45, 0.14, 3.56, ash, B)
  }
}
// Glass facades sampled from the city's glazing atlas. Keep this continuation
// lower than Downtown, increasing density on the way over the channel.
function pane(x1, z1, x2, z2, y, height, col) {
  const u = random(),
    v = random(),
    du = Math.hypot(x2 - x1, z2 - z1) / 35,
    dv = height / 49
  g.quad(G, [x1, y, z1], [x2, y, z2], [x2, y + height, z2], [x1, y + height, z1], col, [
    u,
    v + dv,
    u + du,
    v + dv,
    u + du,
    v,
    u,
    v,
  ])
}
function hotel(s, d, x, h, w, l, fancy = false) {
  const a = s * x,
    z = -d
  const c = pick([0x202b41, 0x43495b, 0x2e3955, 0x354259])
  const tint =
    block >= 8
      ? pick([0xffddbb, 0xffc69a, 0xf6dac3, 0xc2d8ff])
      : pick([0xa0aece, 0xf2c7a6, 0xc9bdcf, 0x859ec7])
  const sign = block >= 8 ? pick([A, A, I, 'rose']) : pick([I, A, 'lilac', L])
  reflect(s * (x - w * 0.45), d - l * 0.43, sign, 0.78, 1.55)
  const front = z + l * 0.5 + 0.018,
    side = a - s * (w * 0.5 + 0.018)
  box(a, (h - 2) / 2, z, w, h + 2, l, c, P)
  pane(a - w * 0.5, front, a + w * 0.5, front, 0.23, h - 0.45, tint)
  pane(side, z - s * l * 0.5, side, z + s * l * 0.5, 0.23, h - 0.45, tint)
  for (const q of sides) {
    const u = a + q * w * 0.5
    box(u, h * 0.5, z + l * 0.5, 0.48, h + 0.15, 0.56, slate, P)
    box(side, h * 0.5, z + q * l * 0.5, 0.42, h + 0.15, 0.48, slate, P)
  }
  for (let y = 3; y < h - 0.41; y += fancy ? 3.35 : 7.68) {
    const depth = fancy ? 1.44 : 0.25
    box(a, y, front + 0.1, w + 0.89, 0.186, depth, metal, P)
    box(side, y, z, depth, 0.166, l + 0.475, metal, P)
    if (fancy) {
      box(a, y + 0.46, front + 0.787, w - 0.1, 0.719, 0.055, 0x284667, S)
      box(a, y + 0.842, front + 0.787, w + 0.25, 0.076, 0.11, metal)
      for (let p = 1; p < w; p += 2.25)
        box(a + p - w * 0.5, y + 0.421, front + 0.84, 0.083, 0.853, 0.058, slate)
    }
  }
  box(a, h + 0.2, z, w + 1, 0.44, l + 0.75, metal, P)
  box(a, h + 1.19, z, w * 0.8, 1.78, l * 0.71, slate, P)
  for (let j = -1; j <= 1; j++) {
    const b = a + j * w * 0.227
    box(b, h + 2.36, z, 1.92, 0.83, 2.93, metal)
    disc(b, h + 2.804, z, 0.82, 0.83, 0.087, tar, S, 12)
  }
  if (fancy || random() > 0.5) {
    const m = block >= 8 ? pick([L, A, A, I]) : pick([L, I, A])
    box(a, h - 0.45, front + 0.29, w * 0.95, 0.179, 0.095, white, m)
    box(side - s * 0.31, h - 0.45, z, 0.098, 0.179, l, white, m)
  }
  if (fancy) {
    rod([a, h + 2.1, z - l * 0.2], [a, h + 7.2, z - l * 0.2], 0.132, metal, S, 9, 0.036)
    disc(a, h + 7.28, z - l * 0.2, 0.148, 0.148, 0.353, white, R, 8)
    for (const q of sides)
      box(a + q * (w * 0.5 - 0.57), h * 0.57, front + 0.322, 0.127, h * 0.76, 0.085, white, L)
  }
}
function quay(s, x, start, stop) {
  const d = stop - start,
    z = -(start + stop) / 2
  box(s * (x + 22), -1.92, z, 44, 2.71, d, 0x696371, P)
  box(s * x, -0.886, z, 0.442, 0.93, d, ash, P)
  for (let i = start + 4; i < stop - 1; i += 9.3) {
    const a = x * s
    reflect(a, i, A, 0.67, 0.78)
    rod([a, -1.61, -i], [a, 1.88, -i], 0.086, zinc, S, 8, 0.044)
    disc(a, 1.99, -i, 0.223, 0.223, 0.32, white, A, 8)
    disc(a, 2.19, -i, 0.303, 0.303, 0.11, zinc, S, 8)
  }
}
function shoreline(i) {
  for (const s of sides) {
    if (i === 0) {
      // The mangrove bank breaks away under the last few palms.
      for (let k = 0; k < 17; k++) {
        const a = k * 6,
          b = a + 6
        const inside = (d) => [12.257 * s, -0.38 - 1.46 * (d / 102) ** 2, -d]
        const outside = (d) => [(98 - 0.78 * d) * s, -0.62 - 1.12 * (d / 102), -d]
        const points = [inside(a), outside(a), outside(b), inside(b)]
        if (s < 0) points.reverse()
        g.quad(P, ...points, pick([0x233639, 0x243738, 0x26353d]))
      }
      for (const d of [9, 22, 29, 54, 61]) palm(s * range(18, 29), -1.2 - d * 0.02, -d, range(7, 12))
      for (let k = 0; k < 64; k++) {
        const d = range(4, 77),
          x = range(25, 85 - 0.71 * d),
          y = -1.27 - 1.91 * (d / 79) ** 2
        const bush = mergeVertices(new IcosahedronGeometry(1, 1))
        g.part(
          P,
          bush.scale(range(1.88, 4.5), range(1.63, 3.9), range(1.7, 4.1)).translate(s * x, y, -d),
          pick([0x245346, 0x24413e, 0x1f3840]),
        )
      }
      // Distant islands seen beyond the inlet.
      if (s === 1) {
        quay(s, 121, 68, 166)
        for (const d of [79, 109, 127, 148]) hotel(s, d, range(134, 147), range(7, 21), range(11, 18), 13)
      }
    } else if (i === 5 && s === -1) {
      // First distant city silhouette beyond the navigation channel.
      quay(s, 168, 64, 188)
      for (let j = 0; j < 6; j++)
        hotel(s, 77 + 19 * j, range(178, 196), [19, 32, 64, 39, 24, 36][j], range(13, 17), 15)
    } else if (i === 6 && s === 1) {
      quay(s, 152, 2, 169)
      for (let j = 0; j < 6; j++)
        hotel(s, 22 + 25 * j, range(169, 181), [27, 38, 53, 42, 55, 23][j], range(14, 22), 18)
    } else if (i === 7 && s === -1) {
      quay(s, 125, 16, 192)
      for (let j = 0; j < 6; j++)
        hotel(s, 34 + 28 * j, range(138, 155), [31, 53, 74, 45, 36, 29][j], range(13, 20), 19, j === 2)
    } else if (i === 8) {
      const dist = s > 0 ? 91 : 101
      quay(s, dist, s > 0 ? 26 : 0, 192)
      for (let j = 0; j < 6; j++)
        hotel(s, 39 + 27 * j, dist + range(15, 28), range(21, 56), range(14, 22), range(16, 20), j === 3)
      if (s === 1) rotunda(s * 75, 138, 42, 12)
      else rotunda(s * 73, 86, 33, 14)
    } else if (i === 9) {
      quay(s, 73, 0, 192)
      for (let j = 0; j < 7; j++)
        hotel(s, 14 + j * 27, range(88, 103), range(20, 52), range(13, 19), range(13, 18), j === 2 && s > 0)
      quay(s, s < 0 ? 37 : 43, 69, 192)
      for (let j = 0; j < 4; j++)
        hotel(s, 88 + 29 * j, range(54, 61), range(17, 38), range(13, 18), range(16, 22), j === 0 || j === 2)
      for (let d = 78; d < 190; d += range(8, 14))
        palm(s * range(s < 0 ? 37.92 : 43.82, s < 0 ? 40.32 : 45.25), -1.67, -d, range(9, 15))
      for (let j = 0; j < 10; j++) {
        const edge = (d) => [s * (38 - 0.429 * (d - 132)), -0.47 - 0.024 * (192 - d), -d]
        const bank = (d) => [s * 45, -0.51, -d]
        const d = 132 + j * 6
        const pts = [edge(d), bank(d), bank(d + 6), edge(d + 6)]
        if (s < 0) pts.reverse()
        g.quad(P, ...pts, 0x204442)
      }
      for (const d of [161, 170, 183]) palm(s * range(27, 34), -2.27, -d, range(11, 16))
    }
  }
}
function palm(x, y, z, h) {
  const a = range(-1.18, 1.18),
    b = range(-1.54, 1.54)
  const trunk = (t) => [x + a * t * (2 - t), y + h * t, z + t * b]
  for (let j = 0; j < 9; j++) {
    const p = trunk(j / 9),
      q = trunk((j + 1) / 9)
    rod(p, q, j === 0 ? 0.35 : 0.195, 0x786373, P, 9, 0.189)
    rod(mix(p, q, 0.91), q, 0.202, 0x342737, P, 9, 0.202)
  }
  const [u, v, w] = trunk(1)
  for (let j = 0; j < 15; j++) {
    const angle = 2.4 * j + b,
      pitch = 1.22 - j * 0.127 + range(-0.125, 0.125),
      size = (2.17 + h * 0.153) * range(0.78, 1.13)
    const tip = range(-0.16, 0.16)
    const edge = (t, s) => {
      const d = size * t * cos(pitch),
        r = size * (t * t * tip + 0.186 * s)
      return [
        u + d * cos(angle) - r * sin(angle),
        v + size * t * (sin(pitch) - 0.53 * t) - 0.086 * size * Math.abs(s),
        w + d * sin(angle) + r * cos(angle),
      ]
    }
    for (let i = 0; i < 4; i++)
      for (const e of [-1, 0]) {
        const t = i / 4,
          k = t + 0.25,
          r = (j % 2) * 0.5 + (e + 1) * 0.25
        g.quad(F, edge(t, e), edge(k, e), edge(k, e + 1), edge(t, e + 1), 0x9faabf, [
          t,
          r,
          k,
          r,
          k,
          r + 0.25,
          t,
          r + 0.25,
        ])
      }
  }
}
// Coastal cruiser. The upper sill catches a thin amber line from the cabin,
// leaving the bow dark. Keep the mooring buoy outside the navigation lane.
function cruiser(s, u, d, size) {
  reflect(s * u, d, A, 0.95, size)
  reflect(s * (u + 0.91 * size), d + 3.2 * size, I, 0.72, size * 0.75)
  const point = (x, y, z) => [s * u + x * size, sea + y * size, -d + z * size]
  const hull = (t, r) => {
    const width = 1.87 * (1 - 0.98 * t ** 4) * (1 - 0.036 * (1 - t))
    const y = 0.58 * t ** 3
    return [
      [width * r * 0.36, -0.819, 15 * t - 7.5],
      [width * r * 0.79, -0.076, 15 * t - 7.5],
      [width * r, 1.05 + y, 15 * t - 7.5],
      [width * r * 0.923, 1.18 + y, 15 * t - 7.5],
    ].map((c) => point(...c))
  }
  for (const q of sides) {
    for (let j = 0; j < 24; j++) {
      const p = hull(j / 24, q),
        r = hull((j + 1) / 24, q)
      for (let k = 0; k < 3; k++) {
        const face = [p[k], p[k + 1], r[k + 1], r[k]]
        if (q < 0) face.reverse()
        g.quad(P, ...face, [0x344358, 0xa6aec5, 0x838998][k])
      }
      const a = p[3],
        b = r[3],
        edge = (v) => [v[0], v[1] + size * 0.51, v[2]]
      rod(edge(a), edge(b), 0.026 * size, metal, S, 6)
      if (j % 3 === 1) rod(a, edge(a), 0.031 * size, metal, S, 6)
    }
    for (let j = 0; j < 5; j++) {
      const x = s * u + q * size * 1.84,
        z = -d + size * (j * 1.17 - 6.2)
      box(x, -2.66 + 0.685 * size, z, 0.056 * size, 0.34 * size, 0.811 * size, slate, P)
    }
  }
  const put = (x, y, z, w, h, l, c, m = P) => box(...point(x, y, z), w * size, h * size, l * size, c, m)
  put(0, 1.15, -2.58, 3.41, 0.21, 9.82, ash)
  put(0, 1.731, -1.32, 3.14, 1, 7.09, 0x566574)
  put(0, 2.536, -1.68, 3.06, 0.72, 5.37, 0x192838, S)
  put(0, 2.953, -1.64, 3.413, 0.215, 6.89, al)
  put(0, 2.86, -1.64, 3.248, 0.075, 6.07, white, A)
  for (const side of sides) {
    put(side * 1.57, 2.38, -1.8, 0.095, 0.33, 4.87, white, A)
    put(side * 1.832, 1.132, -2.32, 0.101, 0.121, 9.21, white, L)
  }
  put(0, 3.211, -1.65, 2.41, 0.414, 4.33, metal)
  put(0, 3.42, -1.564, 2.25, 0.2, 3.91, tar)
  for (const q of sides) {
    for (const z of [-3.8, -1.93, -0.278, 1.1]) put(q * 1.54, 2.571, z, 0.106, 0.78, 0.148, al)
    rod(point(q * 1.51, 2.06, 1.8), point(q * 1.51, 2.97, 0.86), 0.1 * size, ash)
  }
  rod(point(0, 3.34, -1.99), point(0, 5.41, -2.39), 0.078 * size, zinc, S, 8, 0.05)
  rod(point(-0.941, 4.45, -2.25), point(0.941, 4.45, -2.25), 0.108 * size, al, P, 10)
  put(0, 5.52, -2.39, 0.19, 0.23, 0.19, white, I)
  put(0, 0.42, -7.352, 3.523, 1.75, 0.35, ash)
}
function verify() {
  let min = Infinity
  const inner = (x, y, z) => {
    if (Math.abs(x) < 12.25) {
      const gap = y - bridgeHeight(block * tile - z)
      if (gap < -0.15) return
      min = Math.min(min, gap)
      assert.ok(gap >= 9.6, 'Clearance ' + [x, y, z])
    }
  }
  for (const [key, b] of g.batches) {
    if (!b.indices.length) continue
    const n = b.vertices.length / 3
    assert.equal(b.normals.length, n * 3)
    assert.ok(b.normals.every(Number.isFinite))
    if (b.textured) assert.equal(b.uv.length, n * 2)
    for (let i = 0; i < n; i++) {
      const [x, y, z] = b.vertices.slice(3 * i, 3 * i + 3)
      assert.ok(z >= -192.01 && z <= 0.01, 'Tile limits ' + [key, x, y, z])
      inner(x, y, z)
    }
    // Test intersections with both boundaries, including the long stay faces.
    for (let j = 0; j < b.indices.length; j += 3) {
      for (let edge = 0; edge < 3; edge++) {
        const a = b.indices[j + edge] * 3,
          c = b.indices[j + ((edge + 1) % 3)] * 3
        const dx = b.vertices[c] - b.vertices[a]
        if (!dx) continue
        for (const s of sides) {
          const f = (s * 12.25 - b.vertices[a]) / dx
          if (f >= 0 && f <= 1)
            inner(
              s * 12.249,
              b.vertices[a + 1] + (b.vertices[c + 1] - b.vertices[a + 1]) * f,
              b.vertices[a + 2] + (b.vertices[c + 2] - b.vertices[a + 2]) * f,
            )
        }
      }
    }
  }
  if (Number.isFinite(min)) console.log('Minimum central clearance (m)', min)
}
for (let i = 9; i >= 0; i--) {
  begin(i)
  for (const s of sides) span(s, i)
  // Paired hammerhead columns carry the whole slab, including the median.
  for (const d of [12, 60, 108, 156]) {
    box(0, -1.77, -d, 27.75, 1.57, 1.84, slate, B)
    box(0, -1.08, -d, 27.9, 0.28, 2.42, ash, B)
  }
  if (i === 2 || i === 7) sail()
  if (i === 4) bow()
  // These batches so far contain just the superstructure. Bend its
  // transverse framing with the pavement. Keep all water features level.
  const limits = new Map()
  for (const batch of g.batches.values()) {
    const { vertices: v, normals: n } = batch
    for (let j = 0; j < v.length; j += 3) {
      const d = i * tile - v[j + 2]
      v[j + 1] += bridgeHeight(d)
      const nz = n[j + 2] + bridgeGrade(d) * n[j + 1]
      const len = Math.hypot(n[j], n[j + 1], nz) || 1
      n[j] /= len
      n[j + 1] /= len
      n[j + 2] = nz / len
    }
    limits.set(batch, v.length)
  }
  shoreline(i)
  // Quays keep their freeboard above the water. Only the near banks
  // rise to meet the fixed ground at the two ends of the crossing.
  for (const batch of g.batches.values()) {
    const v = batch.vertices
    for (let j = limits.get(batch) ?? 0; j < v.length; j += 3) {
      const inland =
        i === 0 ? Math.max(0, 1 + v[j + 2] / 86) : i === 9 ? Math.max(0, 1 - (tile + v[j + 2]) / 57) : 0
      const edge = Math.max(0, Math.min(1, ((i === 0 ? 103 : 44) - Math.abs(v[j])) / 16))
      v[j + 1] += (sea + 1.2) * (1 - inland * edge)
    }
  }
  if (i === 0 || i === 9) {
    const z = i === 0 ? -1.5 : -tile + 1.5
    box(0, sea / 2 - 1.1, z, 31, -sea + 0.55, 3, slate, B)
    for (const s of sides) {
      box(15.4 * s, sea / 2 - 0.94, z, 2, -sea + 0.8, 3, ash, B)
      box(22.3 * s, sea / 2 - 0.72, z, 12.8, -sea + 0.45, 2.65, slate, B)
    }
  }
  fishingPier(i)
  passage(i)
  await water()
  verify()
  await g.export('public/world/bay-' + i + '.glb')
}

// The main navigation fairway uses a through arch instead of the two cable fans.
// Curved steel boxes, diagonal hangers and gold soffits face the water.
function bow() {
  const z = (i) => -10 - (i * 172) / 48
  const y = (i) => 0.28 + 33.7 * (1 - ((i - 24) / 24) ** 2)
  const pt = (s, i, r = 0, h = 0) => [s * (15.18 - y(i) * 0.139 + r), y(i) + h, z(i)]
  for (const s of sides) {
    for (const i of [0, 48]) {
      const a = pt(s, i)
      const base = sea - bridgeHeight(block * tile - a[2])
      box(a[0], base / 2 - 0.35, a[2], 5.4, 1.87 - base, 6.92, ash, B)
      box(a[0], base - 0.13, a[2], 7.45, 1.67, 9.12, slate, B)
      box(a[0], 0.71, a[2], 4.84, 0.41, 5.83, zinc)
      for (const e of sides) box(a[0] + 1.85 * e, 1.28, a[2], 0.63, 1.13, 5.26, slate)
    }
    for (let i = 0; i < 48; i++) {
      for (const r of [-0.85, 0.85]) {
        line(pt(s, i, r), pt(s, i + 1, r), 0.59, 0.67, 0xc2ab84, P)
        line(pt(s, i, r, 2.64), pt(s, i + 1, r, 2.64), 0.71, 0.72, 0xf6d7b5, P)
        line(pt(s, i, r, i % 2 ? 0 : 2.64), pt(s, i + 1, r, i % 2 ? 2.64 : 0), 0.29, 0.29, 0x976e55, S)
        tube(pt(s, i, r - 0.345), pt(s, i + 1, r - 0.345), 0.133, A)
        tube(pt(s, i, r - 0.416, 2.64), pt(s, i + 1, r - 0.416, 2.64), 0.102, I)
      }
      if (i % 2 === 0) line(pt(s, i, -0.87, 2.64), pt(s, i, 0.87, 2.64), 0.519, 0.44, metal)
      if (i > 1 && i < 47 && i % 2 === 0) {
        const node = pt(s, i)
        line(pt(s, i, -0.95), pt(s, i, 0.95), 0.52, 0.77, slate)
        for (const e of sides) {
          const foot = [s * 14.9, 0.33, z(i) + e * 3.45]
          rod(foot, node, 0.099, al, S, 10)
          rod(foot, mix(foot, node, 0.075), 0.282, metal, S, 14, 0.16, true)
          box(foot[0], 0.14, foot[2], 0.88, 0.94, 0.93, zinc)
          box(foot[0], 0.627, foot[2], 0.77, 0.137, 0.851, slate)
        }
      }
    }
    for (const d of [23, 57, 96, 121, 167]) reflect(s * 34, d, A, 0.88, 1.35)
  }
  // Perforated overhead diaphragms over 14 m above all lanes.
  for (let i = 6; i <= 42; i += 6) {
    const p = pt(-1, i, 0, 2.64),
      q = pt(1, i, 0, 2.64)
    const at = (x, h = 0) => [x, p[1] + h, p[2]]
    line(p, q, 0.58, 0.9, 0xb48e69)
    line(at(p[0], -1.91), at(q[0], -1.91), 0.47, 0.8, 0xcbb893)
    tube(at(p[0], -2.15), at(q[0], -2.15), 0.13, A)
    for (let j = 0; j < 14; j++) {
      const a = p[0] + (j * q[0]) / 7,
        b = a + q[0] / 7
      line(at(a, j % 2 ? -1.91 : 0), at(b, j % 2 ? 0 : -1.91), 0.243, 0.33, zinc)
    }
    if (i === 42) continue
    line(p, pt(1, i + 6, 0, 2.64), 0.29, 0.36, zinc)
    line(q, pt(-1, i + 6, 0, 2.64), 0.29, 0.36, zinc)
  }
}
// Tiered waterfront hotel with a crown garden, stacked balconies and a sail-shaped roof.
function rotunda(x, d, height, r) {
  const n = 28
  disc(x, -1.47, -d, r + 4, r + 4, 1.78, slate, B)
  disc(x, height * 0.5 - 1, -d, r, r, height + 2, tar, S, n)
  const at = (j, radius, y) => [x + radius * cos((j * tau) / n), y, -d + radius * sin((j * tau) / n)]
  for (let j = 0; j < n; j++) {
    const a = at(j, r + 0.049, 0),
      b = at(j + 1, r + 0.049, 0)
    pane(b[0], b[2], a[0], a[2], -0.29, height, 0.89 > random() ? 0xffd8b7 : 0xa292b0)
    if (j % 4 === 0) line(at(j, r + 0.17, 0), at(j, r + 0.17, height + 0.53), 0.371, 0.521, metal)
  }
  for (let k = 1; k < height; k += 3.38) disc(x, k, -d, r + 0.78, r + 0.78, 0.206, ash, P, n)
  disc(x, height, -d, r + 1, r + 1, 0.41, white, A, n)
  disc(x, height + 1.77, -d, r * 0.78, r * 0.78, 3.18, slate)
  disc(x, height + 3.51, -d, r * 0.913, r * 0.913, 0.423, metal)
  for (let j = 0; j < 8; j++)
    line(at(j * 3.5, r * 0.73, height + 3.41), [x, height + 12, -d], 0.131, 0.131, white, j % 2 ? I : A)
  reflect(x, d, A, 1.52, 2.34)
}
// A steel navigation station with a glowing Fresnel gallery on a small rocky key.
function beacon(x, d, scale) {
  const z = -d,
    u = scale
  const discAt = (h, r1, r2, color, m = P) => disc(x, sea + h * u, z, r1 * u, r1 * u, r2 * u, color, m)
  discAt(0.02, 9.5, 0.68, slate)
  for (let j = 0; j < 42; j++) {
    const a = (j * tau) / 42,
      f = range(8.4, 10),
      b = range(0.75, 1.81)
    g.part(
      P,
      mergeVertices(new IcosahedronGeometry(1, 0))
        .scale(b * u, b * u * 0.77, b * u)
        .translate(x + cos(a) * f * u, sea + 0.11, z + sin(a) * f * u),
      pick([0x393649, 0x645258, 0x49454b]),
    )
  }
  discAt(0.7, 3.54, 0.79, ash, B)
  for (let j = 0; j < 5; j++) {
    const post = (h) => [x, sea + h * u, z]
    rod(
      post(1 + j * 2.12),
      post(3.12 + j * 2.12),
      u * (2.51 - j * 0.19),
      j % 2 ? 0xb33239 : 0xfaf0df,
      P,
      22,
      u * (2.32 - j * 0.19),
    )
  }
  discAt(11.65, 2.17, 0.356, metal)
  discAt(12.79, 1.37, 2.01, white, A, 16)
  discAt(13.93, 1.93, 0.309, slate)
  rod([x, sea + 14 * u, z], [x, sea + 15.1 * u, z], 1.84 * u, 0x9b2936, P, 22, 0.152 * u, true)
  for (let j = 0; j < 12; j++) {
    const p = [x + u * 1.413 * cos((j * tau) / 12), sea + 11.81 * u, z + 1.413 * u * sin((j * tau) / 12)]
    rod(p, [p[0], p[1] + 2 * u, p[2]], 0.084 * u, tar, S, 6)
  }
  discAt(15.36, 0.113, 0.397, white, R)
  reflect(x, d, A, 1.72, 1.34)
  reflect(x + 4, d + 2, R, 0.79, 0.46)
}
// A catamaran heading obliquely across the channel. The two sails are
// double skinned and cambered across the chord, with contrasting luff tape.
function cutter(s, u, d, size, accent) {
  const phi = s * 1.01
  const p = (x, y, z) => [
    s * u + size * (x * cos(phi) - z * sin(phi)),
    sea + size * y,
    -d + size * (z * cos(phi) + x * sin(phi)),
  ]
  const hull = (x, y, z, w, h, l, col, m = P) =>
    box(...p(x, y, z), w * size, h * size, l * size, col, m, 0, -phi)
  for (const e of sides) {
    const a = p(e * 1.37, 0.389, -4.41),
      b = p(e * 1.37, 0.442, 3.632)
    rod(a, b, size * 0.48, ash, P, 12, size * 0.39, true)
    rod(b, p(e * 1.37, 0.894, 5.71), size * 0.394, ash, P, 12, 0.033)
    tube(p(e * 1.764, 0.535, -4.4), p(e * 1.764, 0.598, 3.65), size * 0.067, accent)
    rod(p(e * 1.35, 0.85, 0), p(0, 13.5, 0), size * 0.016, al, S, 5)
  }
  hull(0, 0.829, -0.612, 3.21, 0.182, 7.49, al)
  hull(0, 1.23, -1.9, 2.23, 0.681, 2.7, slate)
  hull(0, 1.44, -1.91, 2.29, 0.231, 2.71, white, A)
  hull(0, 1.68, -1.91, 2.63, 0.166, 3.03, ash)
  rod(p(0, 0.81, 0), p(0, 15.2, 0), 0.099 * size, metal, S, 10, 0.044 * size)
  hull(0, 15.25, 0, 0.154, 0.201, 0.164, white, I)
  for (const q of sides) {
    const shape = (t, v) =>
      p(
        0.53 * sin(Math.PI * t) * (1 - v),
        1.78 + (q < 0 ? 12.93 : 10.89) * v + 0.38 * t * (1 - v),
        q * (0.1 + (0.72 + 3.64 * t) * (1 - 0.973 * v)),
      )
    for (let k = 0; k < 13; k++) {
      const a = k / 13,
        b = (k + 1) / 13
      for (let j = 0; j < 6; j++) {
        const v = [shape(j / 6, a), shape((j + 1) / 6, a), shape((j + 1) / 6, b), shape(j / 6, b)]
        const material = k === 2 || k === 11 ? accent : P,
          col = material === P ? (q > 0 ? 0xb1bfd5 : 0xe5e5f7) : white
        g.quad(material, ...v, col)
        g.quad(material, ...v.reverse(), col)
      }
      tube(shape(1, a), shape(1, b), 0.037 * size, I)
    }
    rod(shape(0, 0), shape(0, 1), 0.067 * size, al, S, 7)
  }
  reflect(s * u, d, accent, 1.35, size * 0.8)
  reflect(s * u - 4, d + 1, A, 0.85, size * 0.79)
}
// An ocean liner changing bearing, with wraparound promenade decks, bridge
// windows, paired funnels, radar domes, and lifeboats outside the saloon.
function liner(s, x, d, angle) {
  const at = (u, y, v) => [
    s * x + u * cos(angle) - v * sin(angle),
    sea + y,
    -d + v * cos(angle) + u * sin(angle),
  ]
  const unit = (u, y, v, l, h, w, col, m = P) => box(...at(u, y, v), l, h, w, col, m, 0, -angle)

  const shape = [
    [-51, 4.1, 0.9],
    [-45, 8, 1],
    [-39, 8, 1],
    [26, 8, 1],
    [36, 7.1, 1.2],
    [48, 3.5, 1.8],
    [51, 0.07, 2.3],
  ]
  for (let i = 1; i < shape.length; i++)
    for (const e of sides) {
      const edge = ([u, w, h]) => [
        at(u * 0.95, -0.45, e * w * 0.66),
        at(u, 0.61, e * w * 0.93),
        at(u, 4.91 + h, e * w),
        at(u, 5.24 + h, e * w),
        at(u, 5.57 + h, e * w),
      ]
      const a = edge(shape[i - 1]),
        b = edge(shape[i])
      for (let k = 0; k < 4; k++) {
        const face = [a[k], b[k], b[k + 1], a[k + 1]]
        if (e < 0) face.reverse()
        g.quad([P, P, L, P][k], ...face, [0x853646, 0x273a59, white, 0xe1e5ed][k])
      }
    }
  // Closed transom, raised fo'c'sle and the waterline plating stay
  // visible even when a boat is seen at a very oblique approach angle.
  for (const [u, w, h] of [shape[0], shape.at(-1)]) {
    const side = (e) => [
      at(u * 0.95, -0.45, e * w * 0.66),
      at(u, 0.61, e * w * 0.93),
      at(u, 4.91 + h, e * w),
      at(u, 5.24 + h, e * w),
      at(u, 5.57 + h, e * w),
    ]
    const a = side(Math.sign(u)),
      b = side(-Math.sign(u))
    for (let k = 0; k < 4; k++)
      g.quad(k === 2 ? L : P, a[k], b[k], b[k + 1], a[k + 1], [0x853646, 0x273a59, white, 0xe1e5ed][k])
  }
  for (let k = 1; k < shape.length; k++) {
    const lip = ([u, w, h], e) => at(u, 5.57 + h, e * w)
    const a = shape[k - 1],
      b = shape[k]
    g.quad(P, lip(a, 1), lip(b, 1), lip(b, -1), lip(a, -1), ash)
  }
  for (const e of sides) {
    unit(-5, 1.19, e * 7.631, 62, 0.26, 0.41, white, I)
    for (let k = -8; k <= 5; k++) unit(k * 4.51, 3.78, e * 7.851, 1.36, 0.62, 0.173, white, k % 4 ? A : I)
  }
  unit(-1, 5.74, 0, 86, 1.1, 15.12, ash)
  for (let j = 0; j < 5; j++) {
    const len = 81 - 5.63 * j,
      h = 7.32 + 2.64 * j
    unit(-1, h, 0, len, 2.41, 13, 0x252e46)
    unit(-1, h + 1.21, 0, len + 1.73, 0.276, 14.36, ash)
    unit(-1, h + 1.04, 0, len + 1.58, 0.169, 14.241, white, j === 1 ? L : A)
    for (const e of sides) {
      for (let k = 0; k < Math.floor(len / 2.41); k++) {
        const a = -len * 0.5 + k * 2.41
        unit(a, h - 0.124, e * 6.51, 1.871, 1.05, 0.09, white, random() > 0.34 ? pick([I, A, A, A]) : S)
        unit(a - 0.99, h, e * 6.864, 0.214, 2.45, 0.366, al)
      }
    }
  }
  for (const e of sides)
    for (let k = -2; k <= 2; k++) {
      unit(k * 8.7, 7.92, e * 7.42, 6.6, 0.88, 1.84, 0xe27324)
      unit(k * 8.7, 8.51, e * 7.46, 5.54, 0.47, 1.39, al)
    }
  unit(21, 20.31, 0, 10.31, 2.39, 16.62, ash)
  unit(21, 20.57, 0, 10.44, 1.11, 16.73, 0x1f2939)
  unit(21, 21.71, 0, 10.97, 0.36, 17.31, white, I)
  for (const k of [-19, -8]) {
    unit(k, 22.34, 0, 4.21, 7.29, 6.34, 0xb72e4d)
    unit(k, 25.44, 0, 4.4, 1.4, 6.53, tar, S)
    unit(k, 24.4, 0, 4.29, 0.74, 6.49, white, R)
  }
  for (const k of [-33, 32]) {
    const a = at(k, 16, 0),
      b = at(k, 27, 0)
    rod(a, b, 0.239, al, S, 9, 0.096)
    unit(k, 27.08, 0, 0.34, 0.55, 0.34, white, I)
    unit(k, 24.45, 0, 4, 0.21, 0.29, al)
    rod(b, at(k + (k < 0 ? 11 : -11), 19, 0), 0.074, al, S, 7)
  }
  for (let j = -3; j <= 3; j++) {
    const [u, _, z] = at(11.99 * j, 0, 8)
    reflect(u, -z, j === 0 ? L : j % 2 ? I : A, 1.34, 2.05)
  }
}

// Place beacons outside the shipping lane. The spacing changes at every
// headland. Their water light is part of the continuous surface texture.
function buoy(s, x, d, kind) {
  const u = s * x
  disc(u, sea + 0.34, -d, 0.98, 0.98, 1.39, 0x93363f, P, 14)
  disc(u, sea + 0.27, -d, 1.16, 1.16, 0.24, tar, S, 14)
  disc(u, sea + 1, -d, 1.03, 1.03, 0.161, al, S, 14)
  for (let k = 0; k < 3; k++) {
    const a = (tau * k) / 3
    rod(
      [u + 0.71 * cos(a), sea + 0.93, -d + 0.71 * sin(a)],
      [u + 0.233 * cos(a), sea + 3.93, -d + 0.233 * sin(a)],
      0.081,
      metal,
      S,
      7,
    )
  }
  disc(u, sea + 3.74, -d, 0.51, 0.51, 0.13, al)
  disc(u, sea + 3.99, -d, 0.296, 0.296, 0.49, white, kind, 12)
  reflect(u, d, kind, 1.4, 0.93)
}
// Old low-level fishing piers run from the two lighthouse keys. The ends
// leave the channel open and give the suspension deck a scale reference.
function fishingPier(i) {
  const west = i >= 1 && i <= 3
  if (!west && i !== 6 && i !== 7 && i !== 8) return
  const side = west ? -1 : 1
  const x = side * (west ? 96 : 94)
  const head = west ? 1 : 6,
    tail = west ? 3 : 8
  const begin = i === head ? (west ? 72 : 144) : 0
  const end = i === tail ? (west ? 96 : 24) : tile
  const top = sea + 5.7
  const length = end - begin
  const mid = -(begin + end) / 2
  box(x, top - 0.29, mid, 6.25, 0.58, length, 0xaa9e8b, B)
  for (const s of sides) {
    box(x + 2.95 * s, top + 0.15, mid, 0.33, 0.36, length, slate)
    box(x + 2.95 * s, top + 0.93, mid, 0.115, 0.104, length, metal)
    for (let d = begin + 1.5; d < end; d += 3) box(x + 2.95 * s, top + 0.59, -d, 0.134, 0.83, 0.134, metal)
  }
  for (let d = begin; d < end; d += 24) {
    // Twin flared concrete bents with a dark tide mark and warm caps.
    for (const s of sides) {
      const a = x + 2.07 * s
      box(a, sea + 1.34, -d - 1.11, 1.04, 4.9, 1.58, ash, B)
      box(a, sea + 0.08, -d - 1.11, 1.37, 0.89, 2.01, slate, B)
      for (const t of sides)
        line(
          [a, top - 2.69, -d - 1.11],
          [a, top - 1.1, Math.min(-0.52, -d - 1.11 + 2.6 * t)],
          0.92,
          0.79,
          ash,
          B,
        )
    }
    box(x, top - 0.81, -d - 1.11, 6.47, 0.57, 1.9, metal, B)
    box(x - 3.14 * side, top - 0.66, -d - 1.11, 0.22, 0.24, 0.98, white, A)
    if (d % 48 === 0) {
      const a = x - 2.88 * side,
        z = -d - 4
      rod([a, top, z], [a, top + 3.8, z], 0.093, zinc, S, 8, 0.068)
      disc(a, top + 3.9, z, 0.34, 0.34, 0.35, white, A, 12)
      disc(a, top + 4.15, z, 0.48, 0.48, 0.14, slate, S, 12)
      reflect(x, d + 4, A, 1.18, 1.5)
    }
  }
  if (i === tail) {
    const z = -end + 2.5
    box(x, top - 0.32, z, 12.6, 0.65, 4.85, ash, B)
    for (const s of sides) {
      const a = x + s * 5.13
      disc(a, sea + 2.57, z, 0.71, 0.71, 6.47, ash, B)
      rod([a, top, z], [a, top + 2.1, z], 0.099, slate, S, 8)
      disc(a, top + 2.22, z, 0.24, 0.24, 0.45, white, west ? R : L, 10)
    }
    for (const dz of [-0.25, 3.31]) box(x, top + 0.34, -end + dz + 0.32, 12.4, 0.77, 0.244, slate, B)
  }
}

function passage(i) {
  const nav = [
    [
      [1, 39, 122, L],
      [-1, 53, 163, R],
    ],
    [
      [1, 44, 65, L],
      [-1, 43, 129, R],
    ],
    [
      [-1, 48, 36, R],
      [1, 44, 142, L],
    ],
    [
      [1, 51, 49, L],
      [-1, 37, 123, R],
    ],
    [
      [1, 48, 84, L],
      [-1, 54, 101, R],
    ],
    [
      [-1, 43, 72, R],
      [1, 61, 134, L],
    ],
    [
      [1, 46, 43, L],
      [-1, 67, 84, R],
    ],
    [
      [-1, 46, 61, R],
      [1, 39, 157, L],
    ],
    [
      [1, 58, 51, L],
      [-1, 37, 155, A],
    ],
    [[-1, 32, 51, A]],
  ]
  for (const a of nav[i]) buoy(...a)
  if (i === 0) {
    cruiser(-1, 51, 141, 1.21)
    cutter(1, 77, 112, 1.33, A)
  }
  if (i === 1) {
    beacon(-81, 71, 1.95)
    cutter(1, 62, 126, 1.22, L)
    cutter(1, 93, 151, 1.04, I)
  }
  if (i === 2) {
    cruiser(-1, 69, 129, 2.32)
    reflect(33, 91, L, 0.83, 1.5)
    reflect(-33, 91, L, 0.83, 1.5)
  }
  if (i === 3) {
    liner(1, 112, 85, 0.46)
    cutter(-1, 61, 130, 1.41, I)
  }
  if (i === 4) {
    cruiser(1, 76, 79, 1.49)
  }
  if (i === 5) {
    cutter(1, 42, 80, 1.53, A)
    cutter(1, 73, 117, 1.16, I)
    cutter(1, 105, 138, 1.44, L)
    cruiser(-1, 97, 98, 2.72)
  }
  if (i === 6) {
    liner(-1, 97, 86, 2.47)
    beacon(97, 137, 1.29)
  }
  if (i === 7) {
    cruiser(-1, 66, 117, 1.39)
    cutter(1, 62, 60, 1.89, A)
    reflect(35, 89, I, 0.97, 1.26)
    reflect(-35, 89, I, 0.97, 1.26)
  }
  if (i === 8) {
    cruiser(1, 69, 93, 2.21)
    cruiser(-1, 52, 129, 1.52)
    cruiser(-1, 43, 106, 1.32)
  }
  if (i === 9) {
    cruiser(-1, 43, 33, 1.16)
    cruiser(1, 60, 43, 1.36)
  }
}
// Short-crested wind ripples are calculated in continuous world coordinates.
// Colour bands get narrower, dimmer and less coherent away from each source.
// The normal map adds view-dependent highlights on top of the baked reflections.
async function water() {
  const width = 640,
    height = 768,
    tex = Buffer.alloc(width * height * 3)
  const reach = (t) => extent * (0.33 * t + 0.67 * t * t)
  const sq = (x) => x * x
  for (let j = 0; j < height; j++) {
    const d = (192 * (j + 0.5)) / height,
      q = d + 192 * block
    const possible = sparks.filter((o) => o.d > q - 13 && o.d < q + o.range)
    const swell = sin(q * 0.41 + 0.41 * cos(q * 0.77))
    for (let k = 0; k < width; k++) {
      const t = ((k + 0.5) / width) * 2 - 1,
        x = Math.sign(t) * reach(Math.abs(t)),
        u = Math.abs(x)
      const p = ((Math.floor(q * 13) & 255) * 256 + (Math.floor(x * 5) & 255)) * 3
      const grain = (bay[p] + bay[p + 1] + bay[p + 2]) / 600
      const a = sin(0.95 * x + q * 2.55 + 0.41 * sin(0.87 * q + 0.24 * x))
      const b = sin(0.22 * x - 4.95 * q + 0.49 * cos(x * 0.86 + q))
      const c = cos(0.47 * x + q * 1.14 + sin(0.126 * x + q * 0.17))
      const e = cos(0.119 * x - 1.5 * q)
      const broad = cos(0.13 * x + 0.41 * q + 1.14 * sin(0.21 * q - x * 0.15))
      const glint = Math.max(0, 0.41 + (a + b + c + e) * 0.14 + 0.18 * broad + 0.24 * grain)
      const shimmer = Math.max(0, 0.51 + (a + b + c + e) * 0.13 + 0.26 * broad + 0.23 * swell)
      const blue = 0.7 + 0.49 * grain + 0.074 * c + 0.11 * a + 0.151 * broad + 0.137 * swell
      const moon = x < 0 ? Math.exp(-sq((u - 32 + 7 * c) / 24)) * glint ** 3.29 : 0
      const color = [9 * blue + 106 * moon, 76 * blue + 109 * moon, 105 * blue + 128 * moon]
      // At a grazing viewing angle the first 30 m of a ship's reflection
      // occupy less than a pixel. Project dimmer coloured glints back along
      // the line of sight, across the tile seam, into the nearer wave crests.
      for (const o of possible) {
        if (o.x * x < 0) continue
        const dist = o.d - q
        const mx = Math.abs(o.x),
          t = Math.max(0, dist / o.range)
        const drift = mx - (mx - 15) * t
        const limit = o.spread * (3.7 + 4.12 * t + 4.8 * Math.sin(Math.PI * t))
        if (Math.abs(drift - u) > limit * 3.8) continue
        const offset = (u - drift + o.spread * (1.8 * a + b + 1.34 * c + 1.16 * broad)) / limit
        const w = Math.max(0, 1 - t ** 4)
        const weight = (dist < 0 ? Math.exp(-sq(dist / 4.1)) : w * w) * Math.exp(-sq(offset))
        const energy = (0.016 + 0.18 * shimmer + 1.22 * shimmer ** 4) * weight
        const v = (o.power * energy * (0.67 + 0.47 * (1 - t))) / (1 + (mx / 260) ** 2)
        for (let n = 0; n < 3; n++) color[n] += o.color[n] * v
      }
      const idx = (j * width + k) * 3
      for (let n = 0; n < 3; n++) tex[idx + n] = Math.round(Math.min(255, color[n]))
    }
  }
  const albedo = await sharp(tex, { raw: { width, height, channels: 3 } })
    .webp({ quality: 89 })
    .toBuffer()
  g.define(W, {
    albedo,
    mask: albedo,
    normal: normals,
    rough: 0.291,
    metal: 0.22,
    emission: 0xffffff,
    strength: 2.18,
  })
  // Partition a single atlas along the centreline. No overlaid reflection
  // strips, coplanar quads or camera-sensitive polygon offsets on the water.
  for (const s of sides)
    for (let j = 0; j < 24; j++) {
      const f = (k) => (s > 0 ? k : 24 - k) / 24
      const x0 = reach(f(j)) * s,
        x1 = reach(f(j + 1)) * s
      const a = 0.5 + 0.5 * s * f(j),
        b = 0.5 + 0.5 * s * f(j + 1)
      g.quad(W, [x0, sea, 0], [x1, sea, 0], [x1, sea, -192], [x0, sea, -192], white, [a, 0, b, 0, b, 1, a, 1])
    }
}
