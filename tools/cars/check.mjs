import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import sharp from 'sharp'
import { io } from './mesh.mjs'
import { anchorRubber } from './rig.mjs'
import { catalog } from './catalog.mjs'

const folder = 'public/cars/'
const manifest = JSON.parse(readFileSync(folder + 'manifest.json'))
const credits = readFileSync(folder + 'NOTICE.txt', 'utf8')
const vehicles = [...manifest.players, ...manifest.traffic]
assert.equal(manifest.players.length, 15)
assert.equal(manifest.traffic.length, 11)
assert.deepEqual(
  vehicles.map((c) => c.id),
  catalog.map((c) => c[0]),
)
assert.equal(new Set(vehicles.map((c) => c.id)).size, vehicles.length)

for (const c of vehicles) {
  const file = folder + c.file
  const check = (condition, detail) => assert(condition, c.file + ' ' + detail)
  check(statSync(file).size === c.bytes, 'manifest size mismatch')
  const doc = await io.read(file)
  const root = doc.getRoot()
  check(!anchorRubber(doc, c), 'rubber outside wheel envelope follows wheel')
  const attribution = root.getAsset().copyright
  check(attribution.startsWith(c.file + ' '), 'missing authorship')
  check(
    c.id === 'cheetah'
      ? attribution.includes('user-supplied vehicle model')
      : attribution.includes(c.id === 'juniper' ? 'CC BY-NC 4.0' : 'CC BY 4.0'),
    'license',
  )
  check(
    credits
      .split('\n\n')
      .some(
        (section) =>
          section.startsWith(c.file + ' ') &&
          attribution.startsWith(section.split('\n').slice(0, 2).join(' ')),
      ),
    'credits mismatch',
  )
  check(
    root.listMeshes().length === 1 &&
      root.listNodes().length === (c.id === 'porsche' ? 7 : c.hubs ? 2 + c.hubs.length : 1) &&
      root.listNodes()[0].getName() === c.id,
    'expected a single mesh',
  )
  check(
    c.hubs?.length === (c.id === 'scania' ? 6 : 4) &&
      root.listSkins()[0]?.listJoints().length === (c.id === 'porsche' ? 6 : c.hubs.length + 1),
    'wheel joints',
  )
  if (c.id === 'porsche') {
    const skin = root.listSkins()[0]
    check(
      skin.listJoints()[5].getName() === 'ActiveSpoiler' && skin.getInverseBindMatrices().getCount() === 6,
      'spoiler joint',
    )
  }
  check(root.listAnimations()[0]?.listChannels().length === c.hubs.length, 'wheel roll clip')
  for (const lamp of ['front', 'rear']) {
    const [x, y, z] = c.lamps[lamp]
    check(
      x > 0.26 &&
        x < c.width * 0.5 &&
        y > 0.45 &&
        y < 1.2 &&
        Math.abs(z) > c.length * 0.29 &&
        Math.sign(z) === (lamp === 'front' ? -1 : 1),
      'lamp center ' + lamp,
    )
  }
  const primitives = root.listMeshes()[0].listPrimitives()
  const names = new Set(primitives.map((p) => p.getMaterial().getName()))
  check(names.size === primitives.length, 'duplicate material groups')
  for (const key of ['plate', 'tail', 'head', 'glass', 'rubber', 'paint'])
    check(names.has(key), 'missing ' + key)
  for (const t of root.listTextures()) {
    check(t.getMimeType() === 'image/png' && t.getImage().length > 50 && !t.getURI(), 'embedded PNG expected')
  }
  let triangles = 0
  const min = [Infinity, Infinity, Infinity],
    max = min.map((x) => -x)
  for (const p of primitives) {
    const m = p.getMaterial(),
      name = m.getName()
    const position = p.getAttribute('POSITION')
    const normal = p.getAttribute('NORMAL')
    check(
      position.getArray().every(Number.isFinite) &&
        normal.getArray().every(Number.isFinite) &&
        normal.getCount() === position.getCount(),
      'invalid vertex data ' + name,
    )
    check(p.getMode() === 4 && p.getIndices().getCount() % 3 === 0, 'invalid triangles ' + name)
    check(
      p
        .getIndices()
        .getArray()
        .every((i) => i < position.getCount()),
      'index overflow ' + name,
    )
    triangles += p.getIndices().getCount() / 3
    const low = position.getMin([]),
      high = position.getMax([])
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], low[axis])
      max[axis] = Math.max(max[axis], high[axis])
    }
    if (name === 'paint') {
      check(
        m.getMetallicRoughnessTexture() && m.getNormalTexture() && m.getExtension('KHR_materials_clearcoat'),
        'paint layers missing',
      )
    }
    if (['head', 'tail', 'lens'].includes(name)) {
      check(m.getNormalTexture() && m.getExtension('KHR_materials_clearcoat'), name + ' lacks glass finish')
      check(m.getEmissiveTexture() !== m.getBaseColorTexture(), name + ' housing doubles as emitter')
      const glow = await sharp(m.getEmissiveTexture().getImage()).toColourspace('srgb').raw().toBuffer()
      let count = 0
      for (let j = 0; j < glow.length; j += 3) {
        if (glow[j] !== glow[j + 1] || glow[j] !== glow[j + 2]) throw Error(c.id + ' multi-colour glow mask')
        if (glow[j] > 140) count++
      }
      check(count > 40, name + ' has empty emission map')
      if (name !== 'head') {
        const stop = await sharp(m.getMetallicRoughnessTexture().getImage()).raw().toBuffer()
        check(stop.length === glow.length, name + ' mask resolution mismatch')
        let separate = 0
        for (let j = 0; j < stop.length; j += 3) if (stop[j + 2] > 110 && glow[j] < 95) separate++
        check(separate > 24, name + ' no independent brake pixels')
      }
    }
    if (name === 'plate') check(low[2] > 1.6, 'expected rear plate on +Z')
    if (name === 'rubber') check(Math.abs(low[1]) < 1e-5, 'tyres above ground')
    if (name === 'head' || name === 'tail' || name === 'plate')
      check(m.getEmissiveTexture(), 'missing texture ' + name)
    if (
      m.getEmissiveTexture() ||
      m.getBaseColorTexture() ||
      m.getNormalTexture() ||
      m.getMetallicRoughnessTexture()
    ) {
      const uv = p.getAttribute('TEXCOORD_0')
      check(
        uv?.getCount() === position.getCount() && uv.getArray().every(Number.isFinite),
        'missing UV ' + name,
      )
    }
  }
  check(triangles === c.triangles, 'triangle count mismatch')
  check(
    Math.abs(min[1]) < 1e-5 && Math.abs(max[0] + min[0]) < 1e-5 && Math.abs(max[2] + min[2]) < 1e-5,
    'origin',
  )
  check(Math.abs(max[1] - c.height) < 0.0001 && Math.abs(max[2] - min[2] - c.length) < 0.0001, 'size')
  console.log(c.id, triangles, 'triangles,', primitives.length, 'materials')
}
console.log(vehicles.length, 'vehicle files OK')

for (const c of manifest.traffic) {
  const far = (await io.read(folder + c.id + '-far.glb')).getRoot()
  assert.equal(far.listSkins().length, 0)
  assert.equal(far.listNodes().length, 1)
  const parts = far.listMeshes()[0].listPrimitives()
  const tris = parts.reduce((sum, p) => sum + p.getIndices().getCount() / 3, 0)
  assert.ok(
    tris > 5000 && tris < (c.id === 'scania' ? 10500 : c.id === 'golf' ? 7800 : 7000),
    c.id + ' ' + tris,
  )
  for (const name of ['paint', 'head', 'tail', 'plate', 'glass']) {
    const mat = parts.find((p) => p.getMaterial().getName() === name)?.getMaterial()
    assert.ok(mat?.getBaseColorTexture(), c.id + ' far ' + name)
  }
  console.log(c.id + '-far', tris, 'triangles')
}
