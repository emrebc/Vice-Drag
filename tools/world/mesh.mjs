import sharp from 'sharp'
import { applyRig } from './rig.mjs'
import { Document, NodeIO } from '@gltf-transform/core'
import { readFileSync, statSync } from 'node:fs'
import { Vector3, Color } from 'three'
import { EXTTextureWebP, KHRMaterialsUnlit, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions'

export const pi = Math.PI,
  T = pi * 2,
  c = Math.cos,
  s = Math.sin
let binding = 0
export function bind(index) {
  binding = index
}
let seed
export function reset(n) {
  seed = 212673 + 149 * n
  binding = 0
  groups.clear()
}
export function rand() {
  return (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export const range = (a, b) => a + rand() * (b - a),
  pick = (xs) => xs[Math.floor(rand() * xs.length)]
export const add = (a, b) => a.map((v, i) => v + b[i]),
  sub = (a, b) => a.map((v, i) => v - b[i]),
  mul = (a, b) => a.map((v) => v * b)
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1))
const dist = (a, b) => Math.hypot(...sub(a, b))
let groups = new Map()
// Skipped plots still consume their original seeded variation. This is an
// offline operation only. Never submit discarded meshes to the renderer.
export function omitGeometry(build) {
  const saved = groups
  groups = new Map()
  try {
    build()
  } finally {
    groups = saved
  }
}
// Intensities are linear. The game importer maps emission pictures to a single
// mean hue, so each family of actual neon tubes has its own emission vector.
// Keep full-colour baked light in the unlit source for signs and architecture.
const names = {
  surface: ['mats.webp', 0.55],
  bark: ['bark.webp', 0.47],
  fronds: ['fronds.png', 0.35],
  glass: ['glass.webp', 1],
  resort: ['resort.webp', 1],
  signs: ['signs.webp', 1],
  strip: ['strip.webp', 1],
  burgershot: ['burgershot.png', 1, 'tools/world/art/'],
  sprunk: ['sprunk.jpg', 1, 'tools/world/art/'],
  pisswasser: ['pisswasser.png', 1, 'tools/world/art/'],
  bay: ['bay.webp', 0.8],
}
const neon = [0xff196e, 0x01ccff, 0xff9945, 0x9952ff, 0xff1727, 0xff39c1, 0xffde99, 0x22fad8]
const swatch = Array.from({ length: 32 }, (_, i) => [
  ((i % 4) + 0.08) / 4,
  ((i >> 2) + 0.17) / 8,
  ((i % 4) + 0.92) / 4,
  ((i >> 2) + 0.83) / 8,
])
// New enamel samples share the same draw as venue artwork.
for (let i = 0; i < 16; i++) {
  const x = 1024 + (i % 8) * 128,
    y = 1280 + Math.floor(i / 8) * 128
  swatch.push([(x + 8) / 2048, (y + 8) / 1792, (x + 120) / 2048, (y + 120) / 1792])
}
const sample = [0, 0, 1, 1]
function group(mat) {
  const id = typeof mat === 'string' ? mat : mat >= 32 ? 'strip' : mat >= 16 && mat < 24 ? mat : 'surface'
  let g = groups.get(id)
  if (!g) groups.set(id, (g = { p: [], n: [], uv: [], idx: [], joints: [] }))
  return g
}
export function count() {
  return [...groups.values()].reduce((n, g) => n + g.idx.length / 3, 0)
}
export function quad(mat, a, b, d, e, rect = null) {
  const g = group(mat),
    i = g.p.length / 3,
    n = unit(cross(sub(b, a), sub(e, a)))
  const [u, v, r, k] = rect ?? swatch[mat] ?? sample
  if (!n[0] && !n[1] && !n[2]) return
  g.joints.push(binding, binding, binding, binding)
  g.p.push(...a, ...b, ...d, ...e)
  g.n.push(...n, ...n, ...n, ...n)
  g.uv.push(u, k, r, k, r, v, u, v)
  g.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
}
export function tri(mat, a, b, d, customUV = null) {
  const g = group(mat),
    i = g.p.length / 3,
    n = unit(cross(sub(b, a), sub(d, a)))
  if (!n[0] && !n[1] && !n[2]) return
  const [u, v, r, k] = swatch[mat] ?? sample
  g.joints.push(binding, binding, binding)
  g.p.push(...a, ...b, ...d)
  g.n.push(...n, ...n, ...n)
  g.uv.push(...(customUV ?? [u, k, r, k, u, v]))
  g.idx.push(i, i + 1, i + 2)
}
export function box(mat, x, y, z, w, h, d, top = true) {
  const a = x - w * 0.5,
    b = x + w * 0.5,
    f = y - h * 0.5,
    g = y + h * 0.5,
    q = z - d * 0.5,
    r = z + d * 0.5
  quad(mat, [a, f, r], [b, f, r], [b, g, r], [a, g, r])
  quad(mat, [b, f, r], [b, f, q], [b, g, q], [b, g, r])
  quad(mat, [b, f, q], [a, f, q], [a, g, q], [b, g, q])
  quad(mat, [a, f, q], [a, f, r], [a, g, r], [a, g, q])
  if (top) quad(mat, [a, g, r], [b, g, r], [b, g, q], [a, g, q])
  if (top) quad(mat, [a, f, q], [b, f, q], [b, f, r], [a, f, r])
}
// Oriented beams, tubular railings and tapered shafts.
export function rod(mat, a, b, r, n = 5, r2 = r) {
  const d = unit(sub(b, a)),
    axis = Math.abs(d[1]) > 0.96 ? [1, 0, 0] : [0, 1, 0]
  const u = unit(cross(axis, d)),
    v = cross(d, u)
  let lo = add(a, mul(u, r)),
    hi = add(b, mul(u, r2))
  for (let i = 1; i <= n; i++) {
    const turn = (i * T) / n,
      q = add(mul(u, c(turn)), mul(v, s(turn)))
    const b0 = add(a, mul(q, r)),
      b1 = add(b, mul(q, r2))
    quad(mat, lo, b0, b1, hi)
    lo = b0
    hi = b1
  }
}
export function outline(x, z, w, d, r = 0, seg = 4, angle = 0) {
  const pts = []
  const { x: cs, z: sn } = new Vector3(c(angle), 0, s(angle))
  if (r === 0) seg = 0
  for (let j = 0; j < 4; j++) {
    const X = (j === 0 || j === 3 ? -1 : 1) * (w / 2 - r)
    const Z = (j < 2 ? 1 : -1) * (d / 2 - r)
    for (let k = 0; k <= seg; k++) {
      const phase = ((2 - j - k / (seg || 1)) * pi) / 2
      const a = X + c(phase) * r,
        b = Z + s(phase) * r
      pts.push([x + a * cs + b * sn, z - a * sn + b * cs])
    }
  }
  return pts
}
export function wall(mat, p, y, h, u = 0.0, v = 0.0, sx = 0.0, sy = 0.0) {
  let i = 0
  for (const a of p) {
    const b = p[++i % p.length],
      r = u + sx * dist(a, b)
    quad(
      mat,
      [a[0], y, a[1]],
      [b[0], y, b[1]],
      [b[0], y + h, b[1]],
      [a[0], y + h, a[1]],
      sx ? [u, v, r, v + sy] : null,
    )
    u = r
  }
}
export function lid(mat, p, y, down = false) {
  for (let i = 2; i < p.length; i++) {
    const pts = [p[0], p[i - 1], p[i]].map((a) => [a[0], y, a[1]])
    tri(mat, ...(down ? pts.reverse() : pts))
  }
}
export function slab(mat, p, y, h, withBottom = false) {
  wall(mat, p, y, h)
  lid(mat, p, y + h)
  if (withBottom) lid(mat, p, y, true)
}
// Front-facing luminous A-board. W points along local x, N is its outward normal.
export function sign(id, x, y, z, width, angle = 0, freestanding = false) {
  const W = [c(angle), 0, -s(angle)],
    N = [s(angle), 0, c(angle)]
  const pt = (a, b, t) => add([x, y + b, z], add(mul(W, a), mul(N, t)))
  const w = width * 0.5,
    h = width * 0.25
  const u = (id % 4) / 4,
    v = Math.floor(id / 4) / 4
  quad('signs', pt(-w, -h, 0.0), pt(w, -h, 0.0), pt(w, h, 0.0), pt(-w, h, 0.0), [
    u + 0.002,
    v + 0.003,
    u + 0.248,
    v + 0.247,
  ])
  slab(
    1,
    outline(x - 0.2 * N[0], z - 0.2 * N[2], width + 0.24, 0.36, 0.0, 0, angle),
    y - h - 0.13,
    h * 2 + 0.26,
  )

  // Recessed face, actual metal sidewalls and folded end-caps on both sides.
  const rail = (m, a, b, r) => rod(m, pt(...a), pt(...b), r, 5)
  for (const k of [-1, 1]) {
    rail(8, [-w - 0.06, k * (h + 0.05), 0.013], [w + 0.06, k * (h + 0.05), 0.013], 0.075)
    rail(8, [k * (w + 0.05), -h, 0.013], [k * (w + 0.05), h, 0.013], 0.065)
  }
  if (freestanding) {
    const edge = [21, 19, 16, 18, 17, 17, 17, 18, 16, 19, 17, 18, 16, 19, 23, 18][id]
    for (const k of [-1, 1]) {
      rail(edge, [k * (w + 0.09), -h + 0.2, 0.08], [k * (w + 0.09), h - 0.2, 0.08], 0.042)
      for (let l = 0; l < 3; l++) {
        rail(
          edge,
          [k * (w - 0.38), h - 0.25 - 0.22 * l, 0.08],
          [k * (w + 1.05 - 0.24 * l), h - 0.25 - 0.22 * l, 0.08],
          0.052,
        )
      }
    }
    // Back braces and a narrow service platform under the face.
    rail(8, [-w * 0.91, -h - 0.18, 0.82], [w * 0.91, -h - 0.18, 0.82], 0.083)
    for (const k of [-1, 1]) {
      rail(1, [k * w * 0.76, -h, -0.53], [0, h * 0.91, -0.53], 0.11)
      rail(1, [k * w * 0.76, h, -0.53], [0, -h * 0.91, -0.53], 0.11)
    }
    for (const k of [-1, 1]) {
      const pole = pt(k * w * 0.56, -h, -0.25)
      rod(8, [pole[0], -2.4, pole[2]], pole, 0.14, 6)
      rod(8, pt(k * w * 0.56, -h + 0.25, -0.29), pt(k * w * 0.56, -h - 1.3, -1.3), 0.055, 3)
    }
    for (let k = -1; k <= 1; k++) {
      const px = w * 0.63 * k
      rod(1, pt(px, -h - 0.15, -0.2), pt(px, -h - 0.2, 0.9), 0.065, 4)
      const q = pt(px, -h - 0.2, 0.95)
      box(22, ...q, 0.47, 0.085, 0.22)
    }
  }
}
export async function save(id) {
  const doc = new Document(),
    buffer = doc.createBuffer(),
    scene = doc.createScene('Costa / ' + id)
  doc.getRoot().setDefaultScene(scene)
  const unlit = doc.createExtension(KHRMaterialsUnlit)
  const glow = doc.createExtension(KHRMaterialsEmissiveStrength)
  if ([...groups.keys()].some((k) => typeof k === 'string' && names[k][0].endsWith('.webp')))
    doc.createExtension(EXTTextureWebP).setRequired(true)
  doc.getRoot().getAsset().copyright = 'Vice Drag · Costa environment and textures'
  const mesh = doc.createMesh('Distrito ' + id),
    textures = new Map()
  scene.addChild(doc.createNode('Distrito ' + id).setMesh(mesh))
  for (const [name, { p, n, uv, idx, joints }] of groups) {
    const mat = doc.createMaterial('costa.' + name).setMetallicFactor(0)
    if (typeof name === 'number') {
      const rgb = new Color(neon[name - 16]).toArray()
      mat
        .setBaseColorFactor([...rgb, 1])
        .setEmissiveFactor(rgb)
        .setRoughnessFactor(0.3)
        .setExtension(
          'KHR_materials_emissive_strength',
          glow.createEmissiveStrength().setEmissiveStrength(name === 22 ? 1.76 : 2.36),
        )
    } else {
      const [filename, b, folder = '.local/world/'] = names[name]
      if (!textures.has(filename)) {
        // The WebGPU importer in alpha.12 fails on the supplied JPEG.
        // Store its decoded RGB losslessly, preserving every source pixel.
        const jpeg = filename.endsWith('.jpg')
        const source = readFileSync(folder + filename)
        const data = jpeg ? await sharp(source).png().toBuffer() : source
        textures.set(
          filename,
          doc
            .createTexture(jpeg ? filename.replace('.jpg', '.png') : filename)
            .setMimeType(filename.endsWith('.webp') ? 'image/webp' : 'image/png')
            .setImage(new Uint8Array(data)),
        )
      }
      const tex = textures.get(filename)
      mat
        .setBaseColorFactor([b, b, b, 1])
        .setBaseColorTexture(tex)
        .setRoughnessFactor(0.9)
        .setExtension('KHR_materials_unlit', unlit.createUnlit())
      if (name === 'fronds') mat.setDoubleSided(true).setAlphaMode('MASK').setAlphaCutoff(0.34)
    }
    function attr(type, array) {
      return doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
    }
    if (![...p, ...n, ...uv].every(Number.isFinite)) throw Error('Malformed ' + name)
    const prim = doc
      .createPrimitive()
      .setMaterial(mat)
      .setAttribute('POSITION', attr('VEC3', new Float32Array(p)))
      .setAttribute('NORMAL', attr('VEC3', new Float32Array(n)))
      .setAttribute('TEXCOORD_0', attr('VEC2', new Float32Array(uv)))
      .setIndices(attr('SCALAR', p.length / 3 < 65535 ? new Uint16Array(idx) : new Uint32Array(idx)))
    if (id === 'spokes') {
      const j = new Uint8Array(joints.length * 4),
        weights = new Uint8Array(j.length)
      const angle = 0.38,
        c = Math.cos(angle),
        s = Math.sin(angle)
      for (let k = 0; k < joints.length; k++) {
        j[k * 4] = joints[k]
        weights[k * 4] = 255
        if (joints[k] >= 39) {
          // The four masts are authored in district space. Convert to bearing space.
          const index = k * 3
          for (const [key, dx, dy, dz] of [
            ['POSITION', 52, 24.7, -86],
            ['NORMAL', 0, 0, 0],
          ]) {
            const array = prim.getAttribute(key).getArray()
            const x = array[index] - dx,
              z = array[index + 2] - dz
            array[index] = x * c + z * s
            array[index + 1] -= dy
            array[index + 2] = -x * s + z * c
          }
        }
      }
      prim
        .setAttribute('JOINTS_0', attr('VEC4', j))
        .setAttribute('WEIGHTS_0', attr('VEC4', weights).setNormalized(true))
    }
    mesh.addPrimitive(prim)
  }
  if (id === 'spokes') applyRig(doc, mesh, scene, buffer)
  let out = 'public/world/' + id + '.glb'
  const io = new NodeIO().registerExtensions([
    EXTTextureWebP,
    KHRMaterialsEmissiveStrength,
    KHRMaterialsUnlit,
  ])
  await io.write(out, doc)
  console.log(
    'world',
    id,
    count(),
    'tris',
    groups.size,
    'primitives',
    statSync(out).size,
    'bytes',
    Object.fromEntries([...groups].map(([k, v]) => [k, v.idx.length / 3])),
  )
}
