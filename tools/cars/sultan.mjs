// Standalone offline import. Only the selected model and local handoff are written.
// Run from the project root with node tools/cars/sultan.mjs.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Document } from '@gltf-transform/core'
import { KHRMaterialsClearcoat } from '@gltf-transform/extensions'
import { io, load, extents } from './mesh.mjs'
import { finish, licensePlate } from './finishes.mjs'
import { opticalTexture } from './lights.mjs'
import { materials } from './catalog.mjs'
import { rig } from './rig.mjs'

const folder = '.local/sultan/'
const id = 'sultan',
  name = 'Karin Sultan',
  paint = '#16bdad'
const uid = 'ee88ad9414884bdabaf0658943ac339b'
const archive = 'glbs/000-014/' + uid + '.glb'
const src = folder + 'ee88ad94.glb'
const credit = 'sultan.glb — Mitsubishi Lancer Evolution IX by Benit Kibabu · CC BY 4.0'
const page = 'https://sketchfab.com/3d-models/mitsubishi-lancer-evolution-ix-' + uid
mkdirSync(folder, { recursive: true })
if (!existsSync(src)) {
  execFileSync('curl', [
    '-fsSL',
    '--retry',
    '2',
    'https://huggingface.co/datasets/allenai/objaverse/resolve/main/' + archive,
    '-o',
    src + '.part',
  ])
  renameSync(src + '.part', src)
}
assert.equal(
  createHash('sha256').update(readFileSync(src)).digest('hex'),
  '526627d1ec7eff0315274f025600d7c6df18a18f6891c0615ef78987723466e1',
)

const groups = new Map()
function add(key, g) {
  if (key !== 'plate') g.deleteAttribute('uv')
  g.clearGroups()
  if (!g.index) g = mergeVertices(g, 1e-6)
  if (!groups.has(key)) groups.set(key, [])
  groups.get(key).push(g)
}
function rounded(key, w, h, d, x, y, z, r = 0.006, rx = 0, ry = 0, rz = 0) {
  add(key, new RoundedBoxGeometry(w, h, d, 1, r).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z))
}
const source = await load(src, () => true, Math.PI)
const sides = [-1, 1]
// The two front and two rear covers are authored together. Keep only the
// vertices referenced by each half, so each atlas sees its own bounds.
function separate(g, front) {
  const p = g.attributes.position,
    indices = g.index.array,
    ix = [],
    map = new Map()
  for (let i = 0; i < indices.length; i += 3) {
    if (p.getZ(indices[i]) < 0 !== front) continue
    for (const j of indices.subarray(i, i + 3)) {
      if (!map.has(j)) map.set(j, map.size)
      ix.push(map.get(j))
    }
  }
  const out = new T.BufferGeometry()
  for (const key of ['position', 'normal']) {
    const data = []
    for (const j of map.keys()) data.push(...g.attributes[key].array.subarray(3 * j, 3 * j + 3))
    out.setAttribute(key, new T.Float32BufferAttribute(data, 3))
  }
  return out.setIndex(ix)
}
for (const { ancestor: a, key: k, g } of source) {
  // No factory badges, original rims, cabin hidden by privacy glass,
  // racing harnesses, bulbs behind the new LED optics or stock exhaust.
  if ([1, 2, 3, 4, 9, 10, 11, 12, 13, 14, 15, 16].includes(k)) continue
  if (k === 6 && a === 'polySurface660') continue
  if (
    k === 0 &&
    ![
      'chassi',
      'polySurface403',
      'polySurface574',
      'polySurface593',
      'polySurface606',
      'polySurface644',
      'polySurface646',
      'polySurface650',
      'polySurface662',
      'polySurface663',
      'front_wiper1',
      'front_wiper2',
      'rear_wiper',
    ].includes(a)
  )
    continue
  if (a === 'Interior_glass_cover') continue
  g.scale(1.06, 1, 1.03).translate(0, -0.01, 0)
  const p = g.attributes.position
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j),
      y = p.getY(j),
      z = p.getZ(j)
    // Roll the shoulders outward at each axle, leave the doors untouched.
    const flare = Math.exp(-(((Math.abs(z) - 1.32) / 0.44) ** 2))
    const side = T.MathUtils.smoothstep(Math.abs(x), 0.74, 0.87)
    const fade = 1 - T.MathUtils.smoothstep(y, 0.72, 0.95)
    p.setX(j, x + Math.sign(x) * 0.017 * flare * side * fade)
    // Reprofile the stock trunk uprights into low swept mounts.
    if (a === 'Boot_Spoiler' && y > 1.07) {
      p.setY(j, 1.07 + (y - 1.07) * 0.57)
      p.setZ(j, z + (y - 1.07) * 0.12)
    }
  }
  if (a === 'polySurface653') {
    add('head', separate(g, true))
    add('tail', separate(g, false))
  } else add({ 0: 'trim', 5: 'paint', 6: 'metal', 7: 'glass', 8: 'dark' }[k], g)
}

// A radial section spun about the hub. The outer groove and square-ish
// shoulders keep the contact patch and rim centred on the roll axis.
function revolve(key, section, segments, at, axis) {
  const shape = new T.LatheGeometry(
    section.map(([r, t]) => new T.Vector2(r, t)),
    segments,
  )
  if (axis === 'z') shape.rotateX(Math.PI / 2)
  else shape.rotateZ((-axis * Math.PI) / 2)
  add(key, shape.translate(...at))
}
function barrel(key, center, side, r, z0, z1, s = 48) {
  revolve(
    key,
    [
      [0.0008, z0],
      [r, z0],
      [r, z1],
      [0.0008, z1],
    ],
    s,
    center,
    side,
  )
}
for (const side of sides) {
  for (const z of [-1.325, 1.32]) {
    const hub = [side * 0.793, 0.33, z]
    const [cx, cy, cz] = hub
    revolve(
      'rubber',
      [
        [0.242, -0.113],
        [0.29, -0.12],
        [0.315, -0.113],
        [0.326, -0.1],
        [0.33, -0.085],
        [0.33, 0.085],
        [0.326, 0.1],
        [0.315, 0.113],
        [0.296, 0.118],
        [0.263, 0.116],
        [0.241, 0.11],
        [0.242, -0.113],
      ],
      80,
      hub,
      side,
    )
    revolve(
      'dark',
      [
        [0.244, -0.115],
        [0.243, 0.114],
        [0.221, 0.114],
        [0.221, -0.113],
      ],
      64,
      hub,
      side,
    )
    revolve(
      'alloy',
      [
        [0.239, 0.1],
        [0.244, 0.116],
        [0.236, 0.122],
        [0.229, 0.122],
        [0.22, 0.107],
        [0.217, 0.075],
      ],
      80,
      hub,
      side,
    )
    barrel('rotor', hub, side, 0.191, 0.035, 0.046)
    barrel('dark', hub, side, 0.071, 0.045, 0.08)
    barrel('alloy', hub, side, 0.063, 0.08, 0.1)
    barrel('trim', hub, side, 0.032, 0.1, 0.105)
    barrel('metal', hub, side, 0.019, 0.105, 0.107)
    rounded('calipers', 0.055, 0.152, 0.075, cx + 0.039 * side, cy, cz + 0.153, 0.012)
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3
      const point = (r, a, offset) => [cx + side * offset, cy + Math.sin(a) * r, cz + Math.cos(a) * r]
      // Forged split spokes with a dished hub and machined faces.
      for (const sign of sides) {
        const root = new T.Vector3(...point(0.048, angle + sign * 0.074, 0.087))
        const tip = new T.Vector3(...point(0.229, angle + sign * 0.174, 0.109))
        const center = root.clone().lerp(tip, 0.5)
        const q = new T.Quaternion()
        // Use local tangent as the narrow axis for radially oriented spokes.
        const direction = tip.clone().sub(root).normalize()
        const normal = new T.Vector3(1, 0, 0)
        const up = direction.clone().cross(normal).normalize()
        q.setFromRotationMatrix(new T.Matrix4().makeBasis(up.clone().cross(direction), up, direction))
        add(
          'alloy',
          new RoundedBoxGeometry(0.029, 0.021, root.distanceTo(tip) + 0.008, 1, 0.005)
            .applyQuaternion(q)
            .translate(...center),
        )
      }
      barrel('metal', point(0.047, angle + Math.PI / 6, 0), side, 0.007, 0.1, 0.108, 6)
      for (let j = 0; j < 3; j++)
        barrel('dark', point(0.159 + j * 0.01, angle + j * 0.1, 0), side, 0.004, 0.046, 0.047, 6)
    }
  }
}

// Parametric airfoil and lip sections extruded laterally along the bumper.
function crossSection(key, samples, section) {
  const xyz = [],
    ix = [],
    n = section.length
  for (let i = 0; i <= samples; i++) {
    const t = (i * 2) / samples - 1
    for (const f of section) xyz.push(...f(t))
    if (!i) continue
    for (let j = 0; j < n; j++) {
      const a = (i - 1) * n + j,
        b = (i - 1) * n + ((j + 1) % n)
      ix.push(a, b, b + n, a, b + n, a + n)
    }
  }
  for (let k = 1; k < n - 1; k++) {
    const a = n * samples
    ix.push(0, k + 1, k, a, a + k, a + k + 1)
  }
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(xyz, 3)).setIndex(ix)
  g.computeVertexNormals()
  add(key, g)
}
const wing = (h, z) => (t) => [t * 0.765, 1.196 + h + 0.025 * t * t, z - 0.049 * t * t]
crossSection('carbon', 40, [
  wing(-0.004, 2.004),
  wing(0.014, 2.015),
  wing(0.019, 2.075),
  wing(0.018, 2.165),
  wing(0.045, 2.238),
  wing(0.029, 2.243),
  wing(-0.012, 2.172),
  wing(-0.02, 2.06),
])
const lip = (h, z) => (t) => [t * 0.888, h - 0.034 * t * t, z + 0.21 * t * t + 0.237 * t ** 6]
crossSection('carbon', 40, [
  lip(0.193, -2.059),
  lip(0.222, -2.075),
  lip(0.224, -2.294),
  lip(0.204, -2.301),
  lip(0.164, -2.273),
  lip(0.165, -2.067),
])
const valance = (h, z) => (t) => [t * 0.825, h, z - 0.065 * t * t - 0.15 * t ** 6]
crossSection('carbon', 32, [
  valance(0.29, 1.94),
  valance(0.342, 2.089),
  valance(0.34, 2.165),
  valance(0.201, 2.159),
  valance(0.171, 2.08),
  valance(0.171, 1.94),
])
for (const side of sides) {
  // A tapered end fence wraps the rear of the blade.
  const fence = new T.Shape()
  fence.moveTo(-0.136, -0.039)
  fence.lineTo(0.026, -0.054)
  fence.lineTo(0.101, -0.035)
  fence.lineTo(0.135, 0.053)
  fence.lineTo(-0.035, 0.025)
  fence.closePath()
  const flange = new T.ExtrudeGeometry(fence, {
    depth: 0.013,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
  })
  add('paint', flange.rotateY(-Math.PI / 2).translate(0.762 * side + 0.0065, 1.232, 2.075))
  rounded('carbon', 0.05, 0.018, 0.173, 0.597 * side, 1.195, 2.11, 0.006, -0.042)
  // Elliptical fog light bezel matching the measured recess.
  for (const [mat, r, depth, offset] of [
    ['trim', 0.052, 0.01, -2.176],
    ['metal', 0.045, 0.006, -2.181],
    ['dark', 0.041, 0.004, -2.184],
    ['led', 0.034, 0.003, -2.186],
  ]) {
    add(
      mat,
      new T.CylinderGeometry(r, r, depth, 32)
        .rotateX(Math.PI / 2)
        .scale(1, 0.49, 1)
        .translate(side * 0.377, 0.321, offset),
    )
  }
  rounded('carbon', 0.115, 0.068, 1.898, 0.865 * side, 0.169, 0, 0.008)
  rounded('paint', 0.105, 0.127, 1.878, 0.866 * side, 0.246, 0, 0.016)
  rounded('trim', 0.013, 0.015, 1.705, 0.916 * side, 0.238, 0, 0.004)
  rounded('carbon', 0.09, 0.115, 0.342, 0.895 * side, 0.211, 0.758, 0.009, -0.17)
  // Circular stainless tips over dark cavities, each with a rolled edge.
  const tip = [0.535 * side, 0.252, 2.215]
  revolve(
    'metal',
    [
      [0.061, -0.4],
      [0.066, -0.019],
      [0.067, -0.01],
      [0.066, 0],
      [0.06, 0.003],
      [0.055, -0.005],
      [0.055, -0.104],
    ],
    56,
    tip,
    'z',
  )
  revolve(
    'rubberLining',
    [
      [0.055, -0.005],
      [0.053, -0.062],
      [0.0001, -0.062],
    ],
    56,
    tip,
    'z',
  )
  for (const x of [0.114, 0.29, 0.383])
    rounded('carbon', 0.014, 0.122, 0.427, x * side, 0.223, 1.958, 0.003, 0.11)
  rounded('trim', 0.073, 0.028, 0.64, 0.347 * side, 0.182, 1.81, 0.005)
  // Rear marker recess, side vent slats, front running air curtains.
  rounded('trim', 0.179, 0.04, 0.039, 0.677 * side, 0.432, 2.145, 0.012, 0, 0.44 * side)
  rounded('red', 0.158, 0.025, 0.018, 0.682 * side, 0.433, 2.161, 0.008, 0, 0.44 * side)
  for (const y of [0.323, 0.374, 0.425])
    rounded('carbon', 0.248, 0.014, 0.051, 0.625 * side, y, -1.999, 0.004, 0.13, -0.59 * side)
  rounded('carbon', 0.03, 0.109, 0.21, 0.85 * side, 0.215, -1.815, 0.006, 0.42)
}
// Ribbed intercooler and three thin upper grille blades.
for (let i = 0; i < 10; i++) rounded('grey', 0.495, 0.008, 0.03, 0, 0.295 + 0.016 * i, -2.135, 0.002)
for (const x of [-0.18, 0, 0.18]) rounded('trim', 0.016, 0.189, 0.021, x, 0.365, -2.143, 0.002)
for (let i = 0; i < 3; i++) {
  const y = 0.579 + i * 0.035,
    z = -2.156 + 0.023 * i
  for (const side of sides)
    rounded('trim', 0.361, 0.012, 0.037, 0.173 * side, y, z + 0.017, 0.003, 0, -side * 0.11)
}
// Raised brushed-metal nameplate, drawn as six independent strokes.
const glyphs = [
  [
    [0.9, 1],
    [0.2, 1],
    [0.09, 0.86],
    [0.09, 0.62],
    [0.19, 0.51],
    [0.81, 0.51],
    [0.91, 0.39],
    [0.91, 0.12],
    [0.78, 0],
    [0.05, 0],
  ],
  [
    [0.07, 1],
    [0.07, 0.2],
    [0.21, 0],
    [0.79, 0],
    [0.93, 0.2],
    [0.93, 1],
  ],
  [
    [0.07, 1],
    [0.07, 0],
    [0.93, 0],
  ],
  [[0, 1], [1, 1], null, [0.5, 1], [0.5, 0]],
  [[0, 0], [0.46, 1], [0.54, 1], [1, 0], null, [0.19, 0.37], [0.81, 0.37]],
  [
    [0.07, 0],
    [0.07, 1],
    [0.93, 0],
    [0.93, 1],
  ],
]
for (const [i, strokes] of glyphs.entries()) {
  const start = (i - 2.5) * 0.081 - 0.022
  const z = 2.192 - 0.078 * (start + 0.022) ** 2
  for (let j = 1; j < strokes.length; j++) {
    if (!strokes[j] || !strokes[j - 1]) continue
    const [a, b] = strokes[j - 1],
      [c, d] = strokes[j]
    const dx = (c - a) * 0.044,
      dy = (d - b) * 0.041
    const x = start + (a + c) * 0.022,
      y = 0.756 + (b + d) * 0.0205
    const length = Math.hypot(dx, dy) + 0.0045
    const angle = Math.atan2(dy, dx)
    rounded('trim', length + 0.003, 0.01, 0.009, x, y, z, 0.001, 0, 0, angle)
    rounded('metal', length, 0.0068, 0.004, x, y + 0.0007, z + 0.0048, 0.001, 0, 0, angle)
  }
}
for (const [i, key] of ['red', 'alloy', 'metal'].entries())
  rounded(key, 0.018, 0.045, 0.022, -0.198 + i * 0.024, 0.609, -2.139, 0.002, 0, -0.157, 0.33)
rounded('trim', 0.334, 0.182, 0.025, 0, 0.498, 2.22, 0.012)
const plate = new T.PlaneGeometry(0.313, 0.1565).translate(0, 0.498, 2.234)
for (let i = 0; i < 4; i++) plate.attributes.uv.setY(i, 1 - plate.attributes.uv.getY(i))
add('plate', plate)

const bounds = extents([...groups.values()].flat())
const center = bounds.getCenter(new T.Vector3())
center.y = bounds.min.y
const doc = new Document(),
  buffer = doc.createBuffer()
const root = doc.getRoot(),
  scene = doc.createScene(name),
  mesh = doc.createMesh(name)
root.setDefaultScene(scene)
scene.addChild(doc.createNode(id).setMesh(mesh))
root.getAsset().copyright = credit + ' ' + page + ' — Adapted for Vice Drag. See cars/NOTICE.txt.'
const attr = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buffer)
const optics = opticalTexture(doc, id, attr, false)
let triangles = 0
const lamps = {}
for (const [key, parts] of groups) {
  const g = mergeGeometries(parts)
  g.translate(-center.x, -center.y, -center.z)
  const v = g.attributes.position,
    n = g.attributes.normal
  const indices = []
  for (let i = 0; i < g.index.count; i += 3) {
    const a = g.index.getX(i),
      b = g.index.getX(i + 1),
      c = g.index.getX(i + 2)
    if (a !== b && b !== c && c !== a) indices.push(a, b, c)
  }
  triangles += indices.length / 3
  const [color, metal, rough, glow] = key === 'rubberLining' ? ['#15131a', 0.01, 0.93] : materials[key]
  const hex =
    {
      paint,
      alloy: '#d29a5b',
      calipers: '#ff5035',
      glass: '#263448',
      dark: '#232434',
    }[key] ?? color
  const mat = doc
    .createMaterial(key)
    .setDoubleSided(true)
    .setBaseColorFactor([...new T.Color(hex).toArray(), 1])
    .setMetallicFactor(metal)
    .setRoughnessFactor(rough)
  if (glow) mat.setEmissiveFactor(glow)
  const p = doc
    .createPrimitive()
    .setMaterial(mat)
    .setAttribute('POSITION', attr('VEC3', v.array))
    .setAttribute('NORMAL', attr('VEC3', n.array))
    .setIndices(attr('SCALAR', v.count < 65536 ? new Uint16Array(indices) : new Uint32Array(indices)))
  await finish(doc, attr, key, g, mat, p)
  if (key === 'paint') {
    const clear = doc.createExtension(KHRMaterialsClearcoat)
    mat.setExtension(
      'KHR_materials_clearcoat',
      clear.createClearcoat().setClearcoatFactor(0.94).setClearcoatRoughnessFactor(0.116),
    )
  }
  if (key === 'plate') {
    const texture = doc
      .createTexture('plate')
      .setMimeType('image/png')
      .setImage(await licensePlate('VCE 808', false))
    p.setAttribute('TEXCOORD_0', attr('VEC2', g.attributes.uv.array))
    mat.setBaseColorTexture(texture).setEmissiveTexture(texture).setEmissiveFactor([0.24, 0.27, 0.31])
  }
  if (key === 'led') await optics(key, g, mat, p)
  if (key === 'tail' || key === 'head') {
    let area = 0
    const sum = [0, 0, 0]
    for (let j = 0; j < indices.length; j += 3) {
      const a = indices[j],
        b = indices[j + 1],
        c = indices[j + 2]
      const w = Math.abs(
        (v.getX(b) - v.getX(a)) * (v.getY(c) - v.getY(a)) - (v.getY(b) - v.getY(a)) * (v.getX(c) - v.getX(a)),
      )
      area += w
      for (let k = 0; k < 3; k++) {
        const value = (v.getComponent(a, k) + v.getComponent(b, k) + v.getComponent(c, k)) / 3
        sum[k] += w * (k ? value : Math.abs(value))
      }
    }
    lamps[key === 'head' ? 'front' : 'rear'] = sum.map((x) => +(x / area).toFixed(4))
    await optics(key, g, mat, p)
  }
  mesh.addPrimitive(p)
}
const hubs = rig(doc)
const data = await io.writeBinary(doc)
const size = bounds.getSize(new T.Vector3())
const entry = {
  id,
  name,
  file: id + '.glb',
  width: 1.84,
  length: +size.z.toFixed(4),
  height: +size.y.toFixed(4),
  triangles,
  paint,
  bytes: data.length,
  hubs,
  lamps,
}

// Validate the exported bytes before replacing the GLB in the playable fleet.
const baked = (await io.readBinary(data)).getRoot()
assert.equal(baked.listSkins()[0].listJoints().length, 5)
assert.equal(baked.listAnimations()[0].listChannels().length, 4)
assert.equal(baked.listMeshes().length, 1)
assert.equal(baked.listNodes().length, 6)
assert.equal(baked.listNodes()[0].getName(), id)
assert.ok(data.length < 20 * 1024 ** 2)
const counts = [0, 0, 0, 0, 0]
let measured = 0
for (const p of baked.listMeshes()[0].listPrimitives()) {
  const m = p.getMaterial(),
    key = m.getName()
  const ix = p.getIndices().getArray(),
    v = p.getAttribute('POSITION'),
    j = p.getAttribute('JOINTS_0')
  const weights = p.getAttribute('WEIGHTS_0').getArray()
  const joint = j.getArray()
  assert.ok(ix.every((i) => i < v.getCount()))
  measured += ix.length / 3
  for (const a of p.listAttributes()) assert.ok(a.getArray().every(Number.isFinite))
  for (let i = 0; i < v.getCount(); i++) {
    const k = joint[i * 4]
    assert.ok(k < 5 && weights[i * 4] === 255)
    if (key === 'rubber') assert.ok(k > 0)
    if (k) assert.ok(['alloy', 'trim', 'rubber', 'dark', 'metal', 'rotor'].includes(key))
    counts[k]++
  }
  if (key === 'head' || key === 'tail')
    assert.ok(
      m.getEmissiveTexture() &&
        m.getMetallicRoughnessTexture() &&
        m.getNormalTexture() &&
        m.getExtension('KHR_materials_clearcoat'),
    )
}
assert.equal(measured, triangles)
assert.ok(counts.every((n) => n > 1000))
assert.ok(hubs.every(([x, y, z]) => Math.abs(x) > 0.7 && Math.abs(y - 0.33) < 0.001 && Math.abs(z) > 1.24))
assert.ok(lamps.front[2] < -1.65 && lamps.rear[2] > 1.95)
writeFileSync('public/cars/sultan.glb', data)
writeFileSync(folder + 'entry.json', JSON.stringify(entry, null, 2) + '\n')
console.log(entry, 'joints', counts, 'materials', groups.size, 'center shift', center.toArray())
