import { cabPanels } from './cab-panels.mjs'
// Add the interiors missing behind the old blackout glazing. World-space
// metres, +Z aft. Keep the other cars' original seats and dashboards intact.
// Run after projectors.mjs and before prepack.mjs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import sharp from 'sharp'
import { io } from './mesh.mjs'

const source = '.local/finish/optics/'
const target = '.local/finish/cabins/'
mkdirSync(target, { recursive: true })
const catalog = JSON.parse(readFileSync(source + 'manifest.json'))
// Belt height, front headrest crown, seat back Z, fascia Z, rear back Z,
// cabin half-width, upholstery piping, driving side and bucket shape.
const fit = {
  r35: [1.005, 1.285, 0.38, -0.63, 1.11, 0.728, 0xc0473a, -1, 1],
  '350z': [0.862, 1.153, 0.49, -0.49, 0, 0.706, 0xce8d49, 1, 1],
  hellcat: [1.016, 1.309, 0.34, -0.704, 1.064, 0.779, 0xb13a38, -1, 0],
  sultan: [0.933, 1.289, 0.275, -0.699, 1.04, 0.722, 0x4174ad, 1, 1],
  civic: [0.926, 1.254, 0.257, -0.797, 1.092, 0.72, 0xa64133, -1, 0],
  tucson: [1.074, 1.458, 0.227, -0.72, 1.11, 0.74, 0x9d8974, -1, 0],
  octavia: [0.997, 1.26, 0.228, -0.705, 1.08, 0.71, 0x809ca1, -1, 0],
  ranger: [1.232, 1.598, 0.081, -0.899, 0.715, 0.789, 0xaf733b, -1, 0],
  cx5: [1.064, 1.446, 0.246, -0.765, 1.18, 0.724, 0x923d2b, -1, 0],
}
const half = Math.PI * 0.5
// The two simplified kits have a horizontal blanking surface at
// window height. Remove only upward or downward faces over the seat wells.
function openCockpit(doc) {
  const p = doc
    .getRoot()
    .listMeshes()[0]
    .listPrimitives()
    .find((p) => p.getMaterial().getName() === 'trim')
  const position = p.getAttribute('POSITION').getArray()
  const g = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(position, 3))
  const ix = p.getIndices().getArray()
  g.setIndex(new T.BufferAttribute(ix, 1))
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const cut = new Set()
  for (let x = -0.68; x <= 0.68; x += 0.043)
    for (let z = -0.52; z < 0.91; z += 0.047) {
      const ray = new T.Raycaster(new T.Vector3(x, 1.15, z), new T.Vector3(0, -1, 0), 0, 0.25)
      for (const hit of ray.intersectObject(m)) if (Math.abs(hit.face.normal.y) > 0.9) cut.add(hit.faceIndex)
    }

  const keep = ix.filter((_, j) => !cut.has(Math.floor(j / 3)))
  p.getIndices().setArray(keep)
}
async function interior(doc, car) {
  if (['hellcat', 'octavia'].includes(car.id)) openCockpit(doc)
  const [sill, top, z, dash, rear, w, accent, driver, sport] = fit[car.id]
  const positions = [],
    normals = [],
    indices = [],
    uv = []
  const width = w * 0.54,
    base = sill - 0.428
  const swatches = [0x1d222b, 0x41454b, 0x63666e, accent, 0xaeb2bc, 0x10131a, 0xa2edef, 0xf4743f]
  const rgb = Buffer.alloc(256 * 64 * 3),
    orm = Buffer.alloc(rgb.length),
    emit = Buffer.alloc(rgb.length)
  for (let i = 0; i < 256 * 64; i++) {
    const k = (i % 256) >> 5,
      row = i >> 8
    const gain = 0.87 + 0.13 * Math.sin(row * 1.83 + 2.8 * i)
    for (let j = 0; j < 3; j++) {
      const c = (swatches[k] >> (16 - 8 * j)) & 255
      rgb[3 * i + j] = Math.round(c * gain)
      emit[3 * i + j] = k >= 6 ? c : Math.round(c * (k === 3 ? 0.57 : 0.45))
    }
    orm[3 * i] = 255
    orm[3 * i + 1] = k === 4 ? 79 : k === 5 ? 118 : 173
    orm[3 * i + 2] = k === 4 ? 231 : 7
  }
  const png = async (p) =>
    doc
      .createTexture()
      .setImage(
        await sharp(p, { raw: { width: 256, height: 64, channels: 3 } })
          .png()
          .toBuffer(),
      )
      .setMimeType('image/png')
  const mat = doc
    .createMaterial('cockpit')
    .setBaseColorTexture(await png(rgb))
    .setMetallicRoughnessTexture(await png(orm))
    .setEmissiveTexture(await png(emit))
    .setEmissiveFactor([0.31, 0.38, 0.44])
  function add(g, k, x, y, z, tilt = 0, swing = 0, roll = 0) {
    g.rotateZ(roll).rotateX(tilt).rotateY(swing).translate(x, y, z)
    if (!g.index) {
      g.deleteAttribute('uv')
      g = mergeVertices(g)
    }
    const p = g.attributes.position,
      n = g.attributes.normal,
      start = positions.length / 3
    for (const ix of g.index.array) indices.push(start + ix)
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i))
      normals.push(n.getX(i), n.getY(i), n.getZ(i))
      uv.push((k + 0.5) / 8, 0.5 + 0.39 * Math.sin(p.getY(i) * 7 + p.getZ(i) * 3))
    }
  }
  function pad(k, x, y, z, a, b, c, r, tilt = 0, swing = 0, roll = 0) {
    const g = r
      ? new RoundedBoxGeometry(a, b, c, r > 0.028 ? 3 : 1, Math.min(r, 0.465 * Math.min(a, b, c)))
      : new T.BoxGeometry(a, b, c)
    add(g, k, x, y, z, tilt, swing, roll)
  }
  function bar(k, start, end, r) {
    const a = new T.Vector3(...start),
      b = new T.Vector3(...end)
    const g = new T.CylinderGeometry(r, r, a.distanceTo(b), 10)
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()),
    )
    add(g, k, ...a.lerp(b, 0.5).toArray())
  }
  // Door liners, carpet, rear firewall and parcel shelf block views of
  // the inside faces of the lights, underbody and moving wheels.
  const back = rear || z + 0.335
  const cargo = { tucson: [1.169, 1.947], civic: [1.058, 1.66], cx5: [1.133, 1.87] }[car.id]
  if (cargo) {
    const [deck, end] = cargo
    pad(0, 0, deck - 0.074, (back + end) / 2, w * 1.93, 0.137, end - back + 0.045, 0.032)
    for (const side of [-1, 1]) {
      pad(0, side * (w - 0.034), deck - 0.107, (back + end) / 2, 0.095, 0.24, end - back, 0.027)
      pad(1, side * w * 0.641, deck - 0.004, back + 0.18, 0.22, 0.008, 0.098, 0.003)
    }
    pad(0, 0, deck - 0.135, end - 0.04, w * 1.93, 0.257, 0.09, 0.02)
  }
  if (car.id === 'tucson') {
    // Interior hatch garnish and the roof stop lamp's opaque rear cover.
    pad(0, 0, 1.143, 1.982, 1.424, 0.173, 0.094, 0.018)
    for (const side of [-1, 1]) pad(0, side * 0.681, 1.133, 1.744, 0.125, 0.208, 0.468, 0.021)
    pad(0, 0, 1.507, 1.785, 0.409, 0.055, 0.052, 0.009)
  }
  const length = back + 0.15 - (dash - 0.18)
  pad(0, 0, base - 0.105, (dash + back) * 0.5, 2 * w, 0.114, length, 0.025)
  pad(0, 0, (base + sill) * 0.5, back + 0.078, w * 2, 0.58, 0.164, 0.035, 0.12)
  if (car.id !== 'ranger') pad(0, 0, sill - 0.041, back + 0.14, w * 1.89, 0.069, 0.35, 0.027)
  for (const side of [-1, 1]) {
    pad(0, side * (w - 0.026), sill - 0.255, (dash + back) / 2, 0.074, 0.467, length, 0.024)
    pad(1, side * (w - 0.06), sill - 0.184, z - 0.08, 0.084, 0.064, 0.71, 0.026)
    pad(4, side * (w - 0.085), sill - 0.087, z - 0.334, 0.016, 0.024, 0.141, 0.007)
    const x = width * side
    pad(1, x, base + 0.048, z - 0.21, 0.49, 0.142, 0.493, 0.066, 0.07)
    const height = top - base - 0.209
    pad(0, x, base + height / 2, z, 0.46, height, 0.133, 0.056, 0.19)
    pad(2, x, base + height * 0.54, z - 0.055, 0.331, height * 0.815, 0.081, 0.039, 0.19)
    for (const sign of [-1, 1]) {
      const xx = x + sign * 0.189
      pad(
        1,
        xx,
        base + height * 0.55,
        z - 0.057,
        0.099,
        height * 0.87,
        0.171,
        0.049,
        0.19,
        -sign * 0.2,
        sign * 0.038,
      )
      pad(
        3,
        xx - sign * 0.026,
        base + height * 0.58,
        z - 0.143,
        0.008,
        height * 0.694,
        0.012,
        0.003,
        0.19,
        0,
        sign * 0.038,
      )
      if (!sport)
        bar(4, [x + sign * 0.066, top - 0.264, z + 0.04], [x + sign * 0.066, top - 0.138, z + 0.073], 0.008)
    }
    const crown = top - (sport ? 0.134 : 0.096)
    pad(1, x, crown, z + 0.071, sport ? 0.262 : 0.238, sport ? 0.268 : 0.192, 0.137, 0.06, 0.135)
    pad(2, x, crown, z + 0.042, 0.199, sport ? 0.222 : 0.153, 0.108, 0.047, 0.135)
    if (sport) {
      pad(3, x, crown + 0.029, z - 0.014, 0.091, 0.012, 0.006, 0.002, 0.135)
      for (const sign of [-1, 1])
        pad(5, x + sign * 0.129, top - 0.283, z - 0.024, 0.072, 0.05, 0.022, 0.011, 0.18, 0, -sign * 0.26)
    }
    for (let j = 0; j < 5; j++)
      pad(1, x, base + 0.16 + j * 0.052, z - 0.13 + j * 0.01, 0.279, 0.007, 0.006, 0.002, 0.18)
    if (rear) {
      pad(1, x, sill - 0.198, rear - 0.08, 0.57, 0.478, 0.152, 0.06, 0.15)
      pad(1, x, sill + 0.063, rear - 0.015, 0.22, 0.166, 0.14, 0.052, 0.14)
      pad(3, x, sill - 0.011, rear - 0.1, 0.21, 0.007, 0.01, 0.003)
    }
  }
  pad(0, 0, base + 0.135, z - 0.185, 0.213, 0.237, 0.837, 0.048)
  pad(1, 0, base + 0.268, z - 0.074, 0.189, 0.071, 0.35, 0.029)
  // The upper dash follows the windscreen rake. A thin binnacle, vent
  // slats and instruments need only a single draw together with the seats.
  pad(0, 0, sill - 0.155, dash, 2 * w, 0.329, 0.405, 0.065, 0.04)
  pad(1, 0, sill - 0.027, dash, w * 1.96, 0.112, 0.414, 0.048, 0.058)
  const x = width * driver
  pad(0, x, sill, dash + 0.07, 0.415, 0.179, 0.27, 0.076, 0.09)
  pad(5, 0, sill - 0.059, dash + 0.212, 0.282, 0.168, 0.017, 0.008, 0.2)
  pad(6, 0, sill - 0.054, dash + 0.222, 0.206, 0.073, 0.008, 0.003, 0.2)
  for (const side of [-1, 1]) {
    const cx = x + side * 0.078
    add(new T.TorusGeometry(0.061, 0.004, 8, 36), 4, cx, sill + 0.007, dash + 0.209, -0.2)
    for (let n = 0; n < 13; n++) {
      const a = -0.69 + n * 0.377
      pad(
        n > 10 ? 7 : 6,
        cx + Math.cos(a) * 0.052,
        sill + 0.011 + Math.sin(a) * 0.052,
        dash + 0.216,
        0.009,
        0.003,
        0.003,
        0,
        0,
        0,
        a,
      )
    }
    bar(7, [cx, sill, dash + 0.22], [cx + side * 0.027, sill + 0.035, dash + 0.22], 0.0025)
    pad(5, side * (w - 0.111), sill - 0.044, dash + 0.2, 0.147, 0.08, 0.026, 0.012)
    for (let j = 0; j < 4; j++)
      pad(2, side * (w - 0.111), sill - 0.071 + j * 0.016, dash + 0.216, 0.127, 0.004, 0.008)
  }
  const y = sill - 0.021,
    wheel = dash + 0.362
  bar(0, [x, y - 0.102, dash + 0.14], [x, y, wheel], 0.047)
  add(new T.TorusGeometry(0.166, 0.019, 14, 64), 0, x, y, wheel, -0.36)
  for (let j = 0; j < 3; j++) {
    const a = [0.01, Math.PI, 3 * half][j]
    const end = [x + 0.154 * Math.cos(a), y + 0.143 * Math.sin(a), wheel - 0.054 * Math.sin(a)]
    bar(2, [x, y, wheel], end, 0.021)
  }
  pad(0, x, y, wheel, 0.145, 0.107, 0.068, 0.033, -0.36)
  add(new T.TorusGeometry(0.166, 0.0206, 8, 6, 0.108), 3, x, y, wheel, -0.36, 0, half - 0.054)
  // Interior mirror and short windscreen mount.
  const mz = dash + 0.504
  bar(0, [0, top + 0.002, mz], [0, top - 0.063, mz + 0.052], 0.011)
  pad(0, 0, top - 0.06, mz + 0.063, 0.213, 0.065, 0.041, 0.018, -0.08, -0.09)
  pad(4, 0, top - 0.06, mz + 0.086, 0.197, 0.049, 0.005, 0.002, -0.08, -0.09)
  const n = positions.length / 3
  const buffer = doc.getRoot().listBuffers()[0]
  const attr = (type, data) => doc.createAccessor().setType(type).setArray(data).setBuffer(buffer)
  const weights = new Uint8Array(n * 4)
  for (let j = 0; j < n; j++) weights[j * 4] = 255
  const p = doc
    .createPrimitive()
    .setMaterial(mat)
    .setAttribute('POSITION', attr('VEC3', new Float32Array(positions)))
    .setAttribute('NORMAL', attr('VEC3', new Float32Array(normals)))
    .setAttribute('TEXCOORD_0', attr('VEC2', new Float32Array(uv)))
    .setAttribute('JOINTS_0', attr('VEC4', new Uint8Array(n * 4)))
    .setAttribute('WEIGHTS_0', attr('VEC4', weights).setNormalized(true))
    .setIndices(attr('SCALAR', new Uint32Array(indices)))
  doc.getRoot().listMeshes()[0].addPrimitive(p)
  return indices.length / 3
}

for (const c of [...catalog.players, ...catalog.traffic]) {
  const doc = await io.read(source + c.file)
  if (doc.getRoot().listMaterials().some(m=>m.getName()==='cockpit')) {
    throw Error(c.id+' already has an interior. Start with the unmodified projector stage.')
  }
  if (c.id === 'scania') console.log('Scania panel faces', cabPanels(doc))
  const glass = doc
    .getRoot()
    .listMaterials()
    .find((m) => m.getName() === 'glass')
  glass
    .setDoubleSided(false)
    .setAlphaMode('BLEND')
    .setBaseColorFactor([0.042, 0.074, 0.105, fit[c.id] ? 0.41 : 0.38])
  const added = fit[c.id] ? await interior(doc, c) : 0
  const bytes = await io.writeBinary(doc)
  c.triangles = doc
    .getRoot()
    .listMeshes()[0]
    .listPrimitives()
    .reduce((t, p) => t + p.getIndices().getCount() / 3, 0)
  c.bytes = bytes.length
  writeFileSync(target + c.file, bytes)
  console.log(c.id, added, bytes.length)
}
writeFileSync(target + 'manifest.json', JSON.stringify(catalog, null, 2) + '\n')
