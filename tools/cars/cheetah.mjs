// Offline importer for the user-supplied cheetah2_mid. Input units are metres,
// front is -Z. Preserve the authored vertex positions and source UV islands.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Document } from '@gltf-transform/core'
import { KHRMaterialsClearcoat } from '@gltf-transform/extensions'
import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { io, extents } from './mesh.mjs'
import { rig } from './rig.mjs'
import { finish, licensePlate } from './finishes.mjs'
import { materials, catalog } from './catalog.mjs'
import sharp from 'sharp'
const folder = '.local/cheetah/'
const [id, name, paint, width] = catalog.find((c) => c[0] === 'cheetah')
const source = await io.read(process.env.CHEETAH_GLB || folder + 'source/vehicles_0248_cheetah2_mid.glb')
const src = source.getRoot().listMeshes()[0].listPrimitives()
assert.equal(src.length, 48)
const groups = new Map(),
  maps = new Map()
const tau = 2 * Math.PI,
  sides = [-1, 1]
function add(key, g) {
  if (!['plate', 'head', 'tail'].includes(key) && !maps.has(key)) g.deleteAttribute('uv')
  if (!g.index) g = mergeVertices(g, 1e-6)
  if (!groups.has(key)) groups.set(key, [])
  groups.get(key).push(g)
}
function box(key, w, h, d, x, y, z, bevel = 0.004, rx = 0, ry = 0, rz = 0) {
  add(key, new RoundedBoxGeometry(w, h, d, 1, bevel).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z))
}
// Parts 34..47 are a coarser overlapping set. The spare copy in slot 37
// also uses a different axis. Split the fallback exterior (15) by welded
// islands to keep its suspension, hidden bonnet and recessed diffuser only.
function islands(v, I) {
  const parents = Int32Array.from({ length: v.length / 3 }, (_, i) => i),
    same = new Map()
  const root = (i) => {
    while (parents[i] !== i) i = parents[i] = parents[parents[i]]
    return i
  }
  for (let j = 0; j < parents.length; j++) {
    const key = Array.from(v.subarray(3 * j, 3 * j + 3), (q) => Math.round(q * 5000)).join()
    if (same.has(key)) parents[j] = same.get(key)
    else same.set(key, j)
  }
  for (let j = 0; j < I.length; j += 3) {
    const k = root(I[j])
    parents[root(I[j + 1])] = k
    parents[root(I[j + 2])] = k
  }
  const bounds = new Map()
  for (let j = 0; j < parents.length; j++) {
    const k = root(j)
    if (!bounds.has(k)) bounds.set(k, new T.Box3())
    bounds.get(k).expandByPoint(new T.Vector3().fromArray(v, 3 * j))
  }
  return (j) => bounds.get(root(j))
}
function assign(i, x, y, z, panel, b) {
  const ax = Math.abs(x)
  if (i === 0) return panel ? 'paint' : 'trim'
  if (i === 1) return ax > 0.52 && y > 0.17 && panel ? 'paint' : 'trim'
  if (i === 3) {
    if (z > 1.9 && y > 0.0 && ax > 0.4) return 'trim'
    if (z < -2.1 && ax > 0.42) return y < -0.17 ? 'backup' : 'orange'
    return 'metal'
  }
  if (i === 5) return ax < 0.65 && y > -0.345 ? 'seat' : 'trim'
  if (i === 14) return panel ? 'paint' : 'trim'
  if (i === 15) {
    if (b.min.z < -1 && b.max.z < -0.91 && b.max.y < -0.12 && b.min.z > -1.58) return 'trim'
    if (b.min.z > 1.75 && b.max.z < 2.04 && b.max.y < -0.286 && b.max.x < 0.38 && b.min.x > -0.38)
      return 'alloy'
    return
  }
  if (i === 11) {
    if (z > 1.9 && ax > 0.42 && y > -0.04) return 'trim'
    if (z < -1.9 && y < -0.17) return 'backup'
    return 'metal'
  }
  if (i === 20) return z < 0 ? 'metal' : 'red'
  if (i === 24) return y > -0.08 && z > 1 ? 'alloy' : 'trim'
  if (i === 28) return 'dark'
  if ([2, 6, 7, 9, 10, 18, 22, 26, 29, 30, 33].includes(i)) return 'source' + src[i].getMaterial().getName()
  return {
    4: 'trim',
    8: 'badge',
    12: 'glass',
    16: 'metal',
    19: 'metal',
    21: 'dark',
    23: 'trim',
    25: 'metal',
    27: 'trim',
    31: 'dark',
    32: 'trim',
  }[i]
}
let input = 0,
  used = 0
for (const [i, p] of src.entries()) {
  const v = p.getAttribute('POSITION').getArray(),
    I = p.getIndices().getArray(),
    n = p.getAttribute('NORMAL')?.getArray(),
    uv = p.getAttribute('TEXCOORD_0')?.getArray(),
    c = p.getAttribute('COLOR_0')?.getArray()
  input += I.length / 3
  if (i >= 34 || !n || [13, 17].includes(i)) continue
  const groupsHere = {},
    island = i === 15 ? islands(v, I) : null
  for (let j = 0; j < I.length; j += 3) {
    const a = I[j],
      b = I[j + 1],
      e = I[j + 2],
      at = (k) => (v[3 * a + k] + v[3 * b + k] + v[3 * e + k]) / 3
    const panel = c && c[a * 4] + c[b * 4] + c[e * 4] > 120
    let key = assign(i, at(0), at(1), at(2), panel, island?.(a))
    if (!key) continue
    if (key.startsWith('source')) maps.set(key, p.getMaterial())
    const part = (groupsHere[key] ??= { pos: [], norm: [], uv: [], index: [], refs: new Map() })
    for (const q of [a, b, e]) {
      if (!part.refs.has(q)) {
        part.refs.set(q, part.refs.size)
        part.pos.push(...v.subarray(q * 3, q * 3 + 3))
        part.norm.push(...n.subarray(q * 3, q * 3 + 3))
        if (uv) part.uv.push(uv[q * 2], uv[q * 2 + 1])
      }
      part.index.push(part.refs.get(q))
    }
    used++
  }
  for (const [key, a] of Object.entries(groupsHere)) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(a.pos, 3))
      .setAttribute('normal', new T.Float32BufferAttribute(a.norm, 3))
      .setIndex(a.index)
    if (a.uv.length) g.setAttribute('uv', new T.Float32BufferAttribute(a.uv, 2))
    add(key, g)
  }
}
// Staggered tyres and original five-spoke wheels. Revolve both sidewalls,
// three circumferential grooves, rolled rim flange and stepped inner barrel.
function wheel(side, back) {
  const z = back ? 1.296 : -1.295,
    radius = back ? 0.341 : 0.324,
    h = back ? 0.145 : 0.116,
    x = side * (back ? 0.818 : 0.817),
    y = radius - 0.588
  function revolve(key, profile, segments = 96) {
    const g = new T.LatheGeometry(
      profile.map(([ax, r]) => new T.Vector2(r, ax * side)),
      segments,
    )
    add(key, g.rotateZ(-Math.PI / 2).translate(x, y, z))
  }
  function disk(key, r, depth, off, yy = 0, zz = 0, s = 64) {
    add(
      key,
      new T.CylinderGeometry(r, r, depth, s).rotateZ(-Math.PI / 2).translate(x + side * off, y + yy, z + zz),
    )
  }
  const rubber = [
    [-h + 0.01, 0.213],
    [-h, 0.22],
    [-h - 0.003, radius - 0.06],
    [-h + 0.001, radius - 0.034],
    [-h + 0.008, radius - 0.018],
    [-h + 0.02, radius - 0.005],
    [-h + 0.029, radius],
  ]
  for (const pos of [-0.49, 0, 0.49]) {
    const a = h * pos
    rubber.push(
      [a - 0.005, radius],
      [a - 0.003, radius - 0.006],
      [a + 0.003, radius - 0.006],
      [a + 0.005, radius],
    )
  }
  rubber.push(
    [h - 0.029, radius],
    [h - 0.02, radius - 0.005],
    [h - 0.008, radius - 0.018],
    [h - 0.001, radius - 0.034],
    [h + 0.003, radius - 0.047],
    [h + 0.005, radius - 0.049],
    [h + 0.003, radius - 0.052],
    [h + 0.003, 0.247],
    [h + 0.004, 0.243],
    [h + 0.001, 0.241],
    [h, 0.219],
    [h - 0.014, 0.214],
    [-h + 0.01, 0.213],
  )
  revolve('rubber', rubber)
  revolve('alloy', [
    [-h, 0.216],
    [-h, 0.2],
    [h - 0.012, 0.201],
    [h - 0.001, 0.205],
    [h, 0.217],
    [h - 0.006, 0.222],
    [-h, 0.216],
  ])
  revolve('metal', [
    [h - 0.007, 0.212],
    [h + 0.002, 0.215],
    [h + 0.002, 0.221],
    [h - 0.002, 0.224],
    [h - 0.006, 0.224],
  ])
  const face = h - (back ? 0.045 : 0.024)
  disk('rotor', 0.168, 0.014, face - 0.071)
  disk('trim', 0.079, 0.042, face - 0.049)
  disk('alloy', 0.074, 0.039, face - 0.012)
  disk('metal', 0.036, 0.006, face + 0.01)
  disk('trim', 0.031, 0.007, face + 0.011)
  disk('badge', 0.025, 0.005, face + 0.015)
  box('calipers', 0.06, 0.152, 0.058, x + side * (face - 0.07), y + 0.008, z + (back ? -0.142 : 0.142), 0.011)
  for (let k = 0; k < 5; k++) {
    const a = (tau * k) / 5
    const shape = new T.Shape()
    shape.moveTo(0.036, -0.047)
    shape.quadraticCurveTo(0.069, -0.04, 0.174, -0.024)
    shape.lineTo(0.205, -0.036)
    shape.lineTo(0.213, 0.036)
    shape.lineTo(0.174, 0.024)
    shape.quadraticCurveTo(0.069, 0.04, 0.036, 0.047)
    shape.closePath()
    const spoke = new T.ExtrudeGeometry(shape, {
      depth: 0.024,
      bevelSize: 0.004,
      bevelThickness: 0.005,
      bevelSegments: 3,
      curveSegments: 6,
    })
    const pos = spoke.attributes.position
    for (let j = 0; j < pos.count; j++) {
      const u = pos.getX(j),
        v = pos.getY(j)
      pos.setXYZ(
        j,
        x + side * (face - 0.022 + pos.getZ(j) + Math.pow(u / 0.21, 2) * 0.016),
        y + u * Math.cos(a) - v * Math.sin(a),
        z + u * Math.sin(a) + v * Math.cos(a),
      )
    }
    if (side < 0)
      for (let j = 0; j < pos.count; j += 3) {
        const u = new T.Vector3().fromBufferAttribute(pos, j + 1),
          v = new T.Vector3().fromBufferAttribute(pos, j + 2)
        pos.setXYZ(j + 1, ...v)
        pos.setXYZ(j + 2, ...u)
      }
    spoke.computeVertexNormals()
    add('alloy', spoke)
    const b = a + Math.PI / 5,
      dy = 0.052 * Math.cos(b),
      dz = 0.052 * Math.sin(b)
    disk('trim', 0.011, 0.006, face + 0.008, dy, dz, 16)
    disk('metal', 0.007, 0.009, face + 0.01, dy, dz, 6)
  }
  for (let j = 0; j < 32; j++)
    for (let k = 0; k < 2; k++) {
      const a = (tau * (j + 0.25 * k)) / 32,
        r = 0.131 + k * 0.019
      disk('trim', 0.0035, 0.0018, face - 0.063, r * Math.cos(a), r * Math.sin(a), 6)
    }
}
for (const side of sides) {
  wheel(side, false)
  wheel(side, true)
}
// Convex optical covers. UV space follows the physical face so each tail
// socket retains independent parking / brake masks even at distance.
function cover(key, r, x, y, z, angle) {
  const v = [],
    uv = [],
    ix = []
  for (let j = 0; j <= 6; j++)
    for (let i = 0; i <= 48; i++) {
      const a = (i * tau) / 48,
        t = j / 6,
        u = t * Math.cos(a),
        w = t * Math.sin(a)
      v.push(r * u, r * w, 0.009 * (1 - t * t))
      uv.push(0.5 + 0.5 * u, 0.5 + 0.5 * w)
      const k = j * 49 + i
      if (j && i) {
        ix.push(k - 50, k - 1, k)
        if (j > 1) ix.push(k - 50, k, k - 49)
      }
    }
  const g = new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute(v, 3))
    .setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    .setIndex(ix)
  g.computeVertexNormals()
  add(key, g.rotateY(angle).translate(x, y, z))
}
function ring(key, r, t, x, y, z, a = 0) {
  add(key, new T.TorusGeometry(r, t, 8, 48).rotateY(a).translate(x, y, z))
}
for (const s of sides) {
  // Six round lamps, set into the original vent panel.
  for (const [i, x] of [0.493, 0.6295, 0.766].entries()) {
    const z = [2.064, 2.053, 2.04][i]
    ring('trim', 0.0565, 0.0045, s * x, 0.038, z, s * 0.087)
    ring('red', 0.052, 0.0035, s * x, 0.038, z + 0.002, s * 0.087)
    cover('tail', 0.0515, s * x, 0.038, z + 0.003, s * 0.087)
  }
  // The uploaded mesh provides the lowered reflector wells but omits
  // the raised covers. Seat the lit modules on the two bonnet cutouts.
  box('trim', 0.299, 0.184, 0.29, s * 0.585, 0.037, -2.029, 0.016)
  box('paint', 0.305, 0.026, 0.308, s * 0.585, 0.129, -2.03, 0.009, 0.093)
  for (const x of [0.522, 0.648]) {
    ring('metal', 0.051, 0.004, s * x, 0.062, -2.177)
    ring('dark', 0.056, 0.005, s * x, 0.062, -2.174)
    cover('head', 0.048, s * x, 0.062, -2.178, Math.PI)
  }
  box('led', 0.149, 0.018, 0.012, s * 0.524, -0.239, -2.256, 0.005, 0, -s * 0.1)
  box('orange', 0.086, 0.056, 0.012, s * 0.664, -0.237, -2.226, 0.005, 0, -s * 0.105)
  for (const x of [0.421, 0.509]) {
    const z = 2.075
    add(
      'metal',
      new T.CylinderGeometry(0.039, 0.04, 0.238, 44, 1, true)
        .rotateX(Math.PI / 2)
        .translate(s * x, -0.343, z - 0.118),
    )
    add(
      'trim',
      new T.CylinderGeometry(0.035, 0.035, 0.062, 44)
        .rotateX(Math.PI / 2)
        .translate(s * x, -0.343, z - 0.043),
    )
    ring('metal', 0.037, 0.0028, s * x, -0.343, z)
  }
}
// Grille, rocker shadow, engine-bay baffles and Florida registration.
box('trim', 1.125, 0.174, 0.044, 0, -0.347, 1.897, 0.015)
for (let j = 0; j < 4; j++) box('dark', 0.73, 0.012, 0.075, 0, -0.315 - j * 0.025, 2.016 - 0.021 * j, 0.003)
box('trim', 1.56, 0.026, 3.61, 0, -0.427, 0)
box('trim', 1.39, 0.097, 0.072, 0, -0.368, -2.176, 0.01)
box('trim', 0.325, 0.168, 0.025, 0, -0.206, 2.149, 0.01)
const plate = new T.PlaneGeometry(0.305, 0.1525).translate(0, -0.206, 2.163)
for (let j = 0; j < 4; j++) plate.attributes.uv.setY(j, 1 - plate.attributes.uv.getY(j))
add('plate', plate)
const bounds = extents([...groups.values()].flat()),
  center = bounds.getCenter(new T.Vector3())
center.y = bounds.min.y
const doc = new Document(),
  buffer = doc.createBuffer(),
  mesh = doc.createMesh(name),
  scene = doc.createScene(name)
doc.getRoot().setDefaultScene(scene)
scene.addChild(doc.createNode(id).setMesh(mesh))
const notice = readFileSync('public/cars/NOTICE.txt', 'utf8')
  .split('\n\n')
  .find((s) => s.startsWith('cheetah.glb '))
doc.getRoot().getAsset().copyright = notice.split('\n').slice(0, 2).join(' ')
const attr = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer)
const texture = (label, bytes) => doc.createTexture(label).setMimeType('image/png').setImage(bytes)
const clear = doc.createExtension(KHRMaterialsClearcoat)
function coat(m) {
  m.setExtension(
    'KHR_materials_clearcoat',
    clear.createClearcoat().setClearcoatFactor(0.93).setClearcoatRoughnessFactor(0.106),
  )
}
async function optics(key, mat) {
  const N = 256,
    head = key === 'head',
    channels = Array.from({ length: 4 }, () => Buffer.alloc(N * N * 3))
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = (2 * (i + 0.5)) / N - 1,
        y = (2 * (j + 0.5)) / N - 1,
        r = Math.hypot(x, y),
        a = Math.atan2(y, x),
        k = (j * N + i) * 3
      const ridge = Math.sin(r * 118),
        led = 0.64 + 0.36 * Math.cos(22 * a),
        band = Math.exp(-(((r - 0.698) / 0.158) ** 4))
      const arc = head
        ? Math.max(Math.exp(-((r / 0.365) ** 2)), 0.175 * Math.exp(-(((r - 0.8) / 0.067) ** 2)))
        : band * (0.78 + 0.22 * led) + 0.12 * Math.exp(-((r / 0.55) ** 2))
      const silver = head
        ? Math.min(1, 0.48 + 0.29 * ridge + 0.22 * Math.sin(a * 27))
        : r < 0.54
          ? 0.84 + 0.12 * ridge
          : 0.05
      const colors = [
        head ? [75 + ridge * 34, 90 + ridge * 32, 118 + ridge * 31] : [167 + ridge * 45, 12, 18],
        [255, head ? 108 : 143, 255 * silver],
        [128 + x * (26 + ridge * 7), 128 + y * (26 + ridge * 7), 250],
        Array(3).fill(255 * arc),
      ]
      for (let l = 0; l < 4; l++)
        for (let q = 0; q < 3; q++) channels[l][k + q] = Math.max(0, Math.min(255, colors[l][q]))
    }
  const [base, mr, norm, glow] = await Promise.all(
    channels.map(async (data, i) =>
      texture(
        key + i,
        await sharp(data, { raw: { width: N, height: N, channels: 3 } })
          .png()
          .toBuffer(),
      ),
    ),
  )
  mat
    .setBaseColorTexture(base)
    .setBaseColorFactor([1, 1, 1, 1])
    .setMetallicRoughnessTexture(mr)
    .setMetallicFactor(1)
    .setRoughnessFactor(0.46)
    .setNormalTexture(norm)
    .setEmissiveTexture(glow)
    .setEmissiveFactor(head ? [6, 8, 10] : [4, 0.015, 0.02])
  coat(mat)
}
let triangles = 0
for (const [key, parts] of groups) {
  const g = mergeGeometries(parts).translate(-center.x, -center.y, -center.z)
  const [color, metal, rough, glow] = materials[key] ?? ['#ffffff', 0.14, 0.58]
  const hex = { paint, seat: '#711832', alloy: '#c8cbd2', dark: '#24242b', glass: '#425372' }[key] ?? color
  const mat = doc
    .createMaterial(key)
    .setBaseColorFactor([...new T.Color(hex).toArray(), 1])
    .setDoubleSided(true)
    .setMetallicFactor(metal)
    .setRoughnessFactor(rough)
  const v = g.attributes.position,
    indices = []
  for (let j = 0; j < g.index.count; j += 3) {
    const [a, b, c] = g.index.array.subarray(j, j + 3)
    if (a !== b && a !== c && b !== c) indices.push(a, b, c)
  }
  triangles += indices.length / 3
  const p = doc
    .createPrimitive()
    .setMaterial(mat)
    .setAttribute('POSITION', attr('VEC3', v.array))
    .setAttribute('NORMAL', attr('VEC3', g.attributes.normal.array))
    .setIndices(attr('SCALAR', v.count < 65536 ? new Uint16Array(indices) : new Uint32Array(indices)))
  if (glow) mat.setEmissiveFactor(glow)
  if (g.attributes.uv) p.setAttribute('TEXCOORD_0', attr('VEC2', g.attributes.uv.array))
  if (maps.has(key)) {
    const m = maps.get(key),
      img = m.getBaseColorTexture()
    if (img) mat.setBaseColorTexture(texture(key, img.getImage()))
    if (m.getNormalTexture())
      mat.setNormalTexture(texture(key + ' detail', m.getNormalTexture().getImage())).setNormalScale(0.25)
    if (m === src[18].getMaterial()) mat.setAlphaMode('MASK').setAlphaCutoff(0.38)
    if (m === src[22].getMaterial()) mat.setBaseColorFactor([0.18, 0.18, 0.19, 1]).setMetallicFactor(0.54)
  }
  await finish(doc, attr, key, g, mat, p)
  if (key === 'paint') coat(mat)
  if (key === 'glass') mat.setAlphaMode('BLEND').setBaseColorFactor([0.11, 0.155, 0.225, 0.36])
  if (key === 'plate') {
    const tx = texture('VCE 095', await licensePlate('VCE 095', false))
    mat.setBaseColorTexture(tx).setEmissiveTexture(tx).setEmissiveFactor([0.27, 0.29, 0.33])
  }
  if (['head', 'tail'].includes(key)) await optics(key, mat)
  mesh.addPrimitive(p)
}
const hubs = rig(doc),
  data = await io.writeBinary(doc),
  size = bounds.getSize(new T.Vector3())
const lamps = {
  front: [0.585, 0.062 - center.y, -2.187 - center.z],
  rear: [0.6295, 0.038 - center.y, 2.062 - center.z],
}
const meta = {
  id,
  name,
  file: id + '.glb',
  width,
  length: +size.z.toFixed(4),
  height: +size.y.toFixed(4),
  triangles,
  paint,
  bytes: data.length,
  hubs,
  lamps,
}
assert.equal(hubs.length, 4)
assert.equal(input, 97606)
mkdirSync(folder, { recursive: true })
writeFileSync('public/cars/cheetah.glb', data)
writeFileSync(folder + 'entry.json', JSON.stringify(meta, null, 2))
console.log({ input, used, center, meta, hubs, lamps })
