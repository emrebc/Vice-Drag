// Pelican Bay Bridge • low tide, the last of the rain caught in cyan pylon washes.
// Four independent, straight 192 m bays. Run from the root with node tools/world/bay-bridge.mjs.
// The existing continuously tiled deck supplies all pavement, lamps and road barriers.
import assert from 'node:assert/strict'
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
  texture('glass.webp', 512).webp({ quality: 95 }).toBuffer(),
  texture('fronds.png', 512).png().toBuffer(),
  texture('bay.webp', 384).webp({ quality: 91 }).toBuffer(),
])
// Periodic normals for the sky reflection and low wavelets in the moon path.
async function surface() {
  const n = 384,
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
function begin(i) {
  seed = 8932 + i * 1143
  g = new Model(['Mangrove approach', 'South sail', 'North sail', 'Bayside landing'][i])
  g.doc.getRoot().getAsset().copyright =
    'Vice Drag • Biscayne reach. Concrete Layers 02 © Rob Tuytel, Poly Haven CC0.'
  g.define(B, { ...maps, rough: 0.78 })
  g.define(W, { albedo: bay, normal: normals, rough: 0.142, metal: 0.54, base: 0x83b8ce })
  g.define(G, {
    albedo: windows,
    mask: windows,
    rough: 0.34,
    metal: 0.21,
    emission: 0xbad6ff,
    strength: 0.54,
  })
  if (i === 0 || i === 3) {
    g.define(F, { albedo: fronds, rough: 0.78 })
    g.batches.get(F).m.setDoubleSided(true).setAlphaMode('MASK').setAlphaCutoff(0.41)
  }
  for (const [m, h, f] of [
    [L, 0x36eaca, 1.4],
    [A, 0xffb674, 1.53],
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
  box(x, -2.7, z0, 7.6, 3.36, 11.8, slate, B)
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
// Edge girder, access walk, ribs and outer balustrade. Never share surfaces
// with the road barriers, and leave the last lamp before each joint exposed.
function span(s, i) {
  const a = i === 0 ? 65 : 0,
    b = i === 3 ? 149 : 192
  const z = -(a + b) * 0.5
  const d = b - a
  box(s * 14.21, -0.473, z, 3.88, 0.44, d, ash, B)
  for (const x of [12.63, 15.56]) {
    box(s * x, -1.134, z, 0.28, 1.68, d, zinc)
    for (const h of [-0.372, -1.936]) box(s * x, h, z, 0.693, 0.16, d, slate)
  }
  for (let k = a + 3; k < b - 3; k += 6) {
    box(s * 14.21, -1, -k, 3.82, 1.34, 0.224, slate)
    line([s * 12.93, -1.84, -k], [s * 15.88, -0.38, -k], 0.27, 0.15, metal)
    box(s * 15.916, 0.66, -k, 0.133, 1.844, 0.117, zinc)
    box(s * 15.916, -0.14, -k, 0.27, 0.233, 0.35, tar)
  }
  for (const y of [0.59, 1.14, 1.59])
    rod([s * 15.916, y, -a], [s * 15.916, y, -b], y > 1.57 ? 0.083 : 0.048, metal)
  box(s * 15.89, 0.05, z, 0.493, 0.716, d, ash, B)
  for (const p of [12, 60, 108, 156]) {
    if (p < a + 7 || p > b - 7) continue
    box(s * 13.62, -2.315, -p, 2.732, 0.61, 3.24, ash, B)
    disc(s * 13.62, -3.262, -p, 1.19, 1.37, 1.86, metal, B)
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
  const tint = pick([0xa0aece, 0xf2c7a6, 0xc9bdcf, 0x859ec7])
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
    const m = pick([L, I, A])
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
  box(s * (x + 22), -2.84, z, 44, 2.71, d, 0x696371, P)
  box(s * x, -1.71, z, 0.442, 0.65, d, ash, P)
  for (let i = start + 4; i < stop - 1; i += 9.3) {
    const a = x * s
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
        const inside = (d) => [12.257 * s, -0.38 - 3.32 * (d / 102) ** 2, -d]
        const outside = (d) => [(98 - 0.78 * d) * s, -1.85 - 1.12 * (d / 102), -d]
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
    } else if (i === 1) {
      if (s === -1) {
        quay(s, 112, 51, 141)
        for (const d of [71, 96, 124]) hotel(s, d, range(129, 138), range(12, 31), range(13, 17), 17)
      }
    } else if (i === 2) {
      if (s === 1) {
        quay(s, 101, 8, 192)
        for (const d of [24, 55, 84, 111, 147, 177])
          hotel(s, d, range(116, 131), range(18, 41), range(14, 22), 19, d === 147)
      } else {
        quay(s, 89, 73, 192)
        for (const d of [99, 121, 146, 178]) hotel(s, d, range(104, 118), range(19, 45), range(13, 19), 17)
      }
    } else {
      quay(s, 73, 0, 192)
      for (let j = 0; j < 7; j++)
        hotel(s, 14 + j * 27, range(88, 103), range(20, 52), range(13, 19), range(13, 18), j === 2 && s > 0)
      quay(s, s < 0 ? 37 : 43, 69, 192)
      for (let j = 0; j < 4; j++)
        hotel(s, 88 + 29 * j, range(54, 61), range(17, 38), range(13, 18), range(16, 22), j === 0 || j === 2)
      for (let d = 78; d < 190; d += range(8, 14))
        palm(s * range(s < 0 ? 37.92 : 43.82, s < 0 ? 40.32 : 45.25), -1.67, -d, range(9, 15))
      for (let j = 0; j < 10; j++) {
        const edge = (d) => [s * (38 - 0.429 * (d - 132)), -2.34 - 0.013 * (192 - d), -d]
        const bank = (d) => [s * 42, -1.48, -d]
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
  const point = (x, y, z) => [s * u + x * size, -2.66 + y * size, -d + z * size]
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
function water() {
  // Align both tiles at integer wave periods. Fine normals break up the
  // moon and building reflections without tessellating the water plane.
  for (const s of sides) {
    const a = s > 0 ? 12.251 : -171,
      b = s > 0 ? 171 : -12.251
    for (let j = 0; j < 8; j++)
      for (let k = 0; k < 12; k++) {
        const x0 = a + ((b - a) * j) / 8,
          x1 = x0 + (b - a) / 8,
          z = -k * 16
        const p = [
          [x0, -2.66, z],
          [x1, -2.66, z],
          [x1, -2.66, z - 16],
          [x0, -2.66, z - 16],
        ]
        g.quad(
          W,
          ...p,
          0xddeafa,
          p.flatMap(([x, _, z]) => [x / 16, -z / 8]),
        )
      }
  }
}
function verify() {
  let min = Infinity
  const inner = (x, y, z) => {
    if (Math.abs(x) < 12.25) {
      min = Math.min(min, y)
      assert.ok(y >= 9.6, 'Clearance ' + [x, y, z])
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
              b.vertices[a + 2],
            )
        }
      }
    }
  }
  console.log('Minimum central clearance (m)', min)
}
for (let i = 0; i < 4; i++) {
  begin(i)
  water()
  for (const s of sides) span(s, i)
  if (i === 1 || i === 2) sail()
  shoreline(i)
  if (i === 0) cruiser(-1, 51, 141, 1.21)
  if (i === 1) cruiser(1, 66, 86, 1.67)
  if (i === 2) cruiser(-1, 72, 101, 1.87)
  if (i === 3) {
    cruiser(-1, 43, 33, 1.16)
    cruiser(1, 60, 43, 1.36)
  }
  verify()
  await g.export('public/world/bay-' + i + '.glb')
}
