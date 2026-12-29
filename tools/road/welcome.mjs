// Pelican Bay, city side. The image is embedded once, without a colour
// conversion or a crop. The small lamps and their housings are geometry.
import { readFile } from 'node:fs/promises'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Model } from './mesh.mjs'

const g = new Model('Pelican Bay • Welcome back')
g.doc.getRoot().getAsset().copyright = 'Vice Drag • City approach. Welcome artwork supplied by the player.'
const art = await readFile(new URL('../world/art/welcome.webp', import.meta.url))
g.define('Message', { albedo: art, rough: 0.8 })
for (const [key, color] of [
  ['Lagoon', 0x15e5fa],
  ['Orchid', 0xff218c],
])
  g.define(key, { base: color, emission: color, strength: 2.6 })
const w = 26,
  h = (w * 291) / 830,
  y = 10.8
const zinc = 0x8796a6,
  dark = 0x222634,
  rim = 0x566477
const box = (color, ...args) => g.box('Steel', color, ...args)
const beam = (a, b, r, finish = rim) => g.bar('Steel', finish, a, b, r, 12)
const face = (bw, bh, depth, z, radius, c) => {
  const housing = new RoundedBoxGeometry(bw, bh, depth, 4, radius)
  g.part('Steel', mergeVertices(housing.translate(0, y, z)), c)
}
face(w + 0.86, h + 0.86, 0.98, -0.32, 0.43, dark)
face(w + 0.74, h + 0.74, 0.42, 0.02, 0.19, rim)
face(w + 0.58, h + 0.58, 0.31, 0.12, 0.15, 0x141524)
g.quad(
  'Message',
  [-w / 2, y - h / 2, 0.29],
  [w / 2, y - h / 2, 0.29],
  [w / 2, y + h / 2, 0.29],
  [-w / 2, y + h / 2, 0.29],
)

// Twin box trusses mounted on flanged and braced steel columns.
const shelf = y - h / 2 - 0.66
for (const x of [-7.2, 7.2]) {
  g.bar('Steel', rim, [x, -4, -0.66], [x, shelf, -0.66], 0.6, 32, 0.48, true)
  for (const base of [-0.4, 0.08, shelf - 1.1, shelf - 0.58]) {
    g.bar('Steel', zinc, [x, base, -0.66], [x, base + 0.13, -0.66], 0.69, 32, 0.69, true)
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6
      const bx = x + 0.61 * Math.cos(angle),
        bz = -0.66 + 0.61 * Math.sin(angle)
      g.bar('Steel', dark, [bx, base - 0.05, bz], [bx, base + 0.19, bz], 0.04, 6, 0.04, true)
    }
  }
  for (const s of [-1, 1]) beam([x, shelf - 2.25, -0.66], [x + s * 3.1, shelf - 0.43, -0.66], 0.17)
}
for (const z of [-1.02, -0.29]) {
  for (const dy of [0, -0.54]) box(rim, 0, shelf + dy, z, w - 0.44, 0.16, 0.16)
  for (let j = 0; j < 32; j++) {
    const x = (j - 16) * 0.79
    beam([x, shelf - (j % 2) * 0.54, z], [x + 0.79, shelf - ((j + 1) % 2) * 0.54, z], 0.055, zinc)
  }
}
for (let x = -12; x <= 12; x += 1.5) {
  box(rim, x, y, -0.95, 0.13, h + 1.4, 0.31)
  box(rim, x, shelf, -0.28, 0.15, 0.11, 2.52)
  beam([x, shelf - 0.55, -0.3], [x, shelf, 0.86], 0.04)
}
for (let i = 0; i < 6; i++) box(zinc, 0, shelf + 0.12, 0.1 + 0.15 * i, w, 0.05, 0.09)

// Continuous low-profile edge rails between the end caps. The lower row
// of discrete lenses sits in a dark channel, clear of the lettering.
for (const s of [-1, 1]) {
  const key = s > 0 ? 'Lagoon' : 'Orchid'
  const sy = y + s * (h / 2 + 0.165)
  g.bar(key, 0xffffff, [-w / 2 + 0.3, sy, 0.32], [w / 2 - 0.3, sy, 0.32], 0.055, 10, 0.055, true)
  for (const side of [-1, 1]) {
    const x = side * (w / 2 + 0.151)
    for (let j = 0; j < 14; j++) {
      const ly = y + s * (0.165 + j * 0.309)
      g.bar(key, 0xffffff, [x, ly, 0.286], [x, ly, 0.351], 0.081, 10, 0.07, true)
    }
    for (let j = 0; j < 3; j++) {
      const dx = side * (w / 2 + 0.37 + 0.18 * j)
      const ly = y + s * (h / 2 - 1.47)
      box(rim, dx, ly, -0.03, 0.19, 2.68 - 0.61 * j, 0.56)
      g.box(key, 0xffffff, dx, ly, 0.27, 0.074, 2.36 - 0.61 * j, 0.074)
    }
  }
}
for (const b of g.batches.values()) {
  const a = 0.5,
    c = Math.cos(a),
    s = Math.sin(a)
  for (const [arr, tx, tz] of [
    [b.vertices, -25.1, -38],
    [b.normals, 0, 0],
  ]) {
    for (let i = 0; i < arr.length; i += 3) {
      const x = arr[i],
        z = arr[i + 2]
      arr[i] = tx + c * x + s * z
      arr[i + 2] = tz - s * x + c * z
    }
  }
}
await g.export('public/road/welcome.glb')
