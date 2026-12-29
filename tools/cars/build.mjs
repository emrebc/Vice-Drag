import { fitFleet, fleetModels } from './fleet.mjs'
import { commercialParts, commercialDetail } from './commercial.mjs'
import { decals, retainMap, restoreMap } from './trim.mjs'
import { bodyKit, reassemble } from './detail.mjs'
import { opticalTexture } from './lights.mjs'
import { KHRMaterialsClearcoat, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions'
import { Document } from '@gltf-transform/core'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { catalog, materials, surface } from './catalog.mjs'
import { load, io, extents, reduce } from './mesh.mjs'
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { finish, licensePlate } from './finishes.mjs'

const folder = 'public/cars/',
  path = folder + 'manifest.json'
const index = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { players: [], traffic: [] }
const filter = process.argv.slice(2)
for (const id of filter) if (!catalog.some((row) => row[0] === id)) throw Error('Unknown vehicle ' + id)
const notices = readFileSync(folder + 'NOTICE.txt', 'utf8').split('\n\n')

for (const [id, name, paint, width, source, len, py, plateLabel] of catalog) {
  if (filter.length && !filter.includes(id)) continue
  if (id === 'sultan' || id === 'cheetah') {
    // These imports build the mesh, animated hubs and optics in one pass.
    await import('./' + id + '.mjs')
    const result = JSON.parse(readFileSync('.local/' + id + '/entry.json', 'utf8'))
    const slot = index.players.findIndex((c) => c.id === id)
    if (slot === -1) index.players.push(result)
    else index.players[slot] = result
    writeFileSync(path, JSON.stringify(index, null, 2) + '\n')
    continue
  }
  const commercial = id === 'sprinter' || id === 'scania'
  const karasuTraffic = !len && source[0] === source[0].toUpperCase()
  const custom = fleetModels[id]
  const traffic = karasuTraffic || commercial || (!!custom && id !== 'hellcat')
  const file = karasuTraffic
    ? '../game/public/traffic/fleet.glb'
    : len
      ? '.local/cars/' + source + '.glb'
      : '../game/public/' + source + '.glb'
  const parts = await load(
    file,
    (n) => !karasuTraffic || n.getName() === source,
    custom
      ? custom.rotation
      : id === '350z' || id === 'scania'
        ? -Math.PI / 2
        : id === 'sprinter'
          ? 0
          : traffic || len
            ? Math.PI
            : 0,
  )
  const grouped = {},
    originalMaps = {}
  function add(key, g) {
    if (key === 'skip') return
    if (key !== 'plate' && !originalMaps[key]) g.deleteAttribute('uv')
    g.clearGroups()
    ;(grouped[key] ??= []).push(g)
  }
  if (custom) await fitFleet(id, parts, add, originalMaps, len)
  else if (commercial) await commercialParts(id, parts, add, originalMaps)
  else
    for (const part of reassemble(id, parts)) {
      const retained = retainMap(id, part)
      if (retained) originalMaps[retained] = part.texture
      const key = retained || surface(id, part)
      if (!key) throw Error(part.material)
      if (id === '350z' && /intercooler 1_/.test(part.ancestor)) continue
      add(key, part.g)
    }
  function measure() {
    return extents(Object.values(grouped).flat())
  }
  const bounds = measure(),
    center = bounds.getCenter(new T.Vector3())
  const scale = commercial || custom ? 1 : len ? len / (bounds.max.z - bounds.min.z) : 1
  for (const g of Object.values(grouped).flat()) {
    if (!commercial && !custom) g.translate(-center.x, -bounds.min.y, -center.z).scale(scale, scale, scale)
  }
  function block(key, x, y, z, w, h, d, angle = 0) {
    add(key, new T.BoxGeometry(w, h, d).rotateX(angle).translate(x, y, z))
  }
  if (commercial) commercialDetail(id, add)
  else bodyKit(id, add)
  // In the supplier's Tucson the named light is only the side repeater.
  // A curved cover over the measured projector recess carries its own emissive pattern.
  if (id === 'tucson') {
    const ribs = [
      [0.469, 0.897, 0.899, -2.159],
      [0.52, 0.855, 0.912, -2.132],
      [0.57, 0.831, 0.929, -2.1],
      [0.65, 0.84, 0.951, -2.034],
      [0.715, 0.864, 0.974, -1.948],
      [0.791, 0.923, 0.985, -1.828],
      [0.819, 0.986, 0.991, -1.781],
    ]
    for (const side of [-1, 1]) {
      const pos = [],
        indices = []
      for (const [j, [x, bot, top, z]] of ribs.entries()) {
        for (let y = 0; y < 3; y++)
          pos.push(x * side, bot + ((top - bot) * y) / 2, z + (y - 1) * 0.003 - (y === 1 ? 0.009 : 0))
        if (j)
          for (let y = 0; y < 2; y++) {
            const i = (j - 1) * 3 + y
            const tri = [i, i + 1, i + 3, i + 1, i + 4, i + 3]
            indices.push(...(side === 1 ? tri : tri.reverse()))
          }
      }
      const cover = new T.BufferGeometry()
      cover.setAttribute('position', new T.Float32BufferAttribute(pos, 3)).setIndex(indices)
      cover.computeVertexNormals()
      add('head', cover)
    }
  }
  // Position the plate against the rearmost panel across the mounting area.
  let top = -Infinity
  function probe(g, x, y) {
    const p = g.attributes.position.array,
      I = g.index.array
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3,
        b = I[i + 1] * 3,
        c = I[i + 2] * 3
      const v = p[b] - p[a],
        u = p[c] - p[a],
        w = p[b + 1] - p[a + 1],
        t = p[c + 1] - p[a + 1],
        d = v * t - u * w
      if (Math.abs(d) < 1e-10) continue
      const q = ((x - p[a]) * t - (y - p[a + 1]) * u) / d,
        r = ((y - p[a + 1]) * v - (x - p[a]) * w) / d
      if (q >= 0 && r >= 0 && q + r <= 1)
        top = Math.max(top, p[a + 2] + q * (p[b + 2] - p[a + 2]) + r * (p[c + 2] - p[a + 2]))
    }
  }
  for (const g of Object.values(grouped).flat())
    for (const [x, y] of [
      [0, py],
      [0.14, py - 0.056],
      [0, py + 0.056],
      [0, py - 0.056],
    ])
      probe(g, x, y)
  top = Math.max(top, measure().max.z - 0.16)
  const w = id === 'ferrari' ? 0.277 : 0.313,
    h = w * 0.5
  // The Civic has a recessed, sloping plate mount.
  const pitch = id === 'civic' ? -0.51 : 0
  const px = id === 'sprinter' ? -0.421 : 0
  if (id === 'sprinter') {
    top = -Infinity
    for (const g of Object.values(grouped).flat()) probe(g, px, py)
  }
  if (id === 'scania') top = 2.982
  const mount = top + (id === 'civic' ? -0.03 : 0)
  block('trim', px, py, mount - 0.008, w + 0.02, h + 0.024, 0.032, pitch)
  const plate = new T.PlaneGeometry(w, h).rotateX(pitch).translate(px, py, mount + (pitch ? 0.012 : 0.009))
  for (let i = 0; i < 4; i++) plate.attributes.uv.setY(i, 1 - plate.attributes.uv.getY(i))
  add('plate', plate)
  const doc = new Document(),
    buffer = doc.createBuffer()
  const scene = doc.createScene(name),
    mesh = doc.createMesh(name)
  doc.getRoot().setDefaultScene(scene)
  scene.addChild(doc.createNode(id).setMesh(mesh))
  const base = measure(),
    cx = (base.max.x + base.min.x) * 0.5,
    cz = (base.max.z + base.min.z) * 0.5
  const approx = (n) => Number(n.toFixed(4))
  let triangles = 0,
    body
  const sizes = Object.entries(grouped).map(([key, gg]) => [
    key,
    gg.reduce((n, g) => n + g.index.count / 3, 0),
  ])
  const total = sizes.reduce((sum, [key, n]) => sum + n, 0)
  const weights = {
    rubber: 0.53,
    metal: 0.53,
    rotor: 0.24,
    calipers: 0.27,
    trim: 0.48,
    alloy: 0.55,
    paint: 2.25,
    glass: 1.4,
    carbon: 1.1,
    lens: 1.4,
    tail: 1.5,
  }
  function budget(key, n) {
    return Math.min(n, Math.pow(n, 0.89) * (weights[key] || 1))
  }
  const score = sizes.reduce((sum, [k, n]) => sum + budget(k, n), 0)
  // The Karasu traffic meshes were already optimized before import. A second simplification
  // distorts tyre silhouettes at the nearest passing distances.
  const maxTriangles = custom?.budget ?? (traffic ? total : 184000)
  const attr = (type, array) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(array)
  const optics = opticalTexture(doc, id, attr, traffic)
  for (const [key, original] of sizes) {
    const mats = originalMaps[key] ? ['#ffffff', 0.43, 0.31] : materials[key]
    const g = mergeGeometries(grouped[key])
    g.setIndex(new T.BufferAttribute(new Uint32Array(g.index.array), 1))
    if (!originalMaps[key] && total > maxTriangles)
      reduce(g, Math.max(300, Math.min(original, (maxTriangles * budget(key, original)) / score)))
    g.translate(-cx, -base.min.y, -cz)
    triangles += g.index.count / 3
    const material = doc
      .createMaterial(key)
      .setDoubleSided(true)
      .setMetallicFactor(mats[1])
      .setRoughnessFactor(mats[2])
    const color = new T.Color(key === 'paint' ? paint : mats[0])
    material.setBaseColorFactor([...color.toArray(), 1])
    if (mats[3]) material.setEmissiveFactor(mats[3])
    const p = doc
      .createPrimitive()
      .setMaterial(material)
      .setAttribute('POSITION', attr('VEC3', g.attributes.position.array))
      .setAttribute('NORMAL', attr('VEC3', g.attributes.normal.array))
      .setIndices(
        attr('SCALAR', g.attributes.position.count <= 65535 ? new Uint16Array(g.index.array) : g.index.array),
      )
    if (key === 'plate') {
      const tex = doc
        .createTexture('plate')
        .setMimeType('image/png')
        .setImage(await licensePlate(plateLabel, traffic))
      material.setBaseColorTexture(tex).setEmissiveTexture(tex).setEmissiveFactor([0.24, 0.27, 0.31])
      p.setAttribute('TEXCOORD_0', attr('VEC2', g.attributes.uv.array))
    }
    await optics(key, g, material, p)
    await finish(doc, attr, key, g, material, p)
    if (originalMaps[key]) await restoreMap(doc, attr, key, originalMaps[key], g, material, p)
    if (key === 'taxiSign') {
      material.setEmissiveTexture(material.getBaseColorTexture()).setEmissiveFactor([1, 0.88, 0.64])
      const ext = doc.createExtension(KHRMaterialsEmissiveStrength)
      material.setExtension(
        'KHR_materials_emissive_strength',
        ext.createEmissiveStrength().setEmissiveStrength(3.75),
      )
    }
    if (key === 'paint') {
      body = g
      const clear = doc.createExtension(KHRMaterialsClearcoat)
      material.setExtension(
        'KHR_materials_clearcoat',
        clear
          .createClearcoat()
          .setClearcoatFactor(traffic ? 0.72 : 0.94)
          .setClearcoatRoughnessFactor(traffic ? 0.16 : 0.116),
      )
    }
    mesh.addPrimitive(p)
  }
  triangles += await decals(id, doc, mesh, attr, body)
  // Simplification can remove the exact lowest and outermost points of a tyre.
  const positions = mesh.listPrimitives().map((p) => p.getAttribute('POSITION'))
  const limits = [0, 1, 2].map((k) => [
    Math.min(...positions.map((a) => a.getMin([])[k])),
    Math.max(...positions.map((a) => a.getMax([])[k])),
  ])
  const offset = limits.map(([min, max], k) => (k === 1 ? min : (min + max) * 0.5))
  for (const a of positions) {
    const data = a.getArray()
    for (let j = 0; j < data.length; j++) data[j] -= offset[j % 3]
    a.setArray(data)
  }
  const notice = notices.find((section) => section.startsWith(id + '.glb '))
  if (!notice) throw Error('Missing attribution for ' + id)
  doc.getRoot().getAsset().copyright =
    notice.split('\n').slice(0, 2).join(' ') + ' — Adapted for Vice Drag. See cars/NOTICE.txt.'
  await io.write(folder + id + '.glb', doc)
  const bytes = statSync(folder + id + '.glb').size
  const result = {
    id,
    name,
    file: id + '.glb',
    width,
    length: approx(limits[2][1] - limits[2][0]),
    height: approx(limits[1][1] - limits[1][0]),
    triangles,
    paint,
    bytes,
  }
  const type = traffic ? 'traffic' : 'players'
  index[type] = index[type]
    .filter((c) => c.id !== id)
    .concat(result)
    .sort((a, b) => catalog.findIndex(([i]) => i === a.id) - catalog.findIndex(([i]) => i === b.id))
  writeFileSync(path, JSON.stringify(index, null, 2) + '\n')
  console.log(id, triangles, bytes, 'height', result.height, 'plate', top)
}
