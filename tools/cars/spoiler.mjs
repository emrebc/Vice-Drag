// Run on the rigged 992. The painted deck is already a separate island.
// Bind it rigidly and add a recessed sill and lifting arms to the trim group.
import { io } from './mesh.mjs'
import { readFileSync, writeFileSync, statSync } from 'node:fs'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const folder = 'public/cars/',
  file = folder + 'manifest.json'
const catalog = JSON.parse(readFileSync(file))
const car = catalog.players.find((m) => m.id === 'porsche')
const doc = await io.read(folder + car.file),
  root = doc.getRoot()
const skin = root.listSkins()[0],
  primitives = root.listMeshes()[0].listPrimitives()
const named = (key) => primitives.find((p) => p.getMaterial().getName() === key)
if (skin.listJoints().some((j) => j.getName() === 'ActiveSpoiler')) {
  console.log('ActiveSpoiler is already bound.')
} else {
  const pivot = [0, 0.9, 1.93],
    index = skin.listJoints().length
  const joint = doc.createNode('ActiveSpoiler').setTranslation(pivot)
  skin.getSkeleton().addChild(joint)
  skin.addJoint(joint)
  const ibm = skin.getInverseBindMatrices()
  ibm.setArray(
    new Float32Array([...ibm.getArray(), 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -pivot[1], -pivot[2], 1]),
  )
  const paint = named('paint'),
    trim = named('trim')
  for (const p of [paint, trim]) {
    const xyz = p.getAttribute('POSITION').getArray(),
      ix = p.getIndices().getArray(),
      joints = p.getAttribute('JOINTS_0').getArray()
    const parent = Int32Array.from({ length: xyz.length / 3 }, (_, n) => n)
    function find(n) {
      while (n !== parent[n]) {
        parent[n] = parent[parent[n]]
        n = parent[n]
      }
      return n
    }
    for (let i = 0; i < ix.length; i += 3) {
      const a = find(ix[i])
      parent[find(ix[i + 1])] = a
      parent[find(ix[i + 2])] = a
    }
    const excluded = new Set()
    for (let i = 0; i < parent.length; i++) {
      const x = Math.abs(xyz[i * 3]),
        y = xyz[i * 3 + 1],
        z = xyz[i * 3 + 2]
      if (x > 0.541 || y < 0.844 || y > 0.936 || z < 1.802 || z > 2.103) excluded.add(find(i))
    }
    let bound = 0
    for (let i = 0; i < parent.length; i++)
      if (!excluded.has(find(i))) {
        joints[i * 4] = index
        bound++
      }
    if (bound < 250) throw Error('Deck group changed')
    console.log(p.getMaterial().getName(), bound, 'bound')
  }
  const attr = (key) => trim.getAttribute(key)
  const positions = [...attr('POSITION').getArray()],
    normals = [...attr('NORMAL').getArray()]
  const joints = [...attr('JOINTS_0').getArray()],
    weights = [...attr('WEIGHTS_0').getArray()]
  const indices = [...trim.getIndices().getArray()]
  function box(w, h, d, x, y, z, angle, radius, move) {
    const geometry = new RoundedBoxGeometry(w, h, d, 1, radius)
    geometry.rotateX(angle).translate(x, y, z)
    const pos = geometry.attributes.position,
      nor = geometry.attributes.normal
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i),
        v = pos.getY(i),
        t = pos.getZ(i)
      const rig = typeof move === 'function' ? move(u, v, t) : move
      indices.push(positions.length / 3)
      positions.push(u, v, t)
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i))
      joints.push(rig ? index : 0, 0, 0, 0)
      weights.push(255, 0, 0, 0)
    }
    geometry.dispose()
  }
  // Curved black bed, under-tray, and narrow, split actuator housings.
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.112,
      z = 1.983 - 0.39 * x * x
    box(0.117, 0.023, 0.165, x, 0.836, z, 0.215, 0.006, false)
    box(0.114, 0.014, 0.144, x, 0.865, z, 0.245, 0.005, true)
  }
  for (const s of [-1, 1]) {
    const x = s * 0.319
    box(0.107, 0.026, 0.115, x, 0.85, 1.954, 0.14, 0.009, false)
    box(0.095, 0.016, 0.11, x, 0.878, 1.951, 0.22, 0.006, true)
    for (const offset of [-0.021, 0.021])
      box(0.019, 0.034, 0.079, x + offset, 0.865, 1.953, 0, 0.005, (_, v) => v > 0.865)
  }
  for (const [k, values] of [
    ['POSITION', positions],
    ['NORMAL', normals],
    ['JOINTS_0', joints],
    ['WEIGHTS_0', weights],
  ]) {
    const a = attr(k)
    a.setArray(new (a.getArray().constructor)(values))
  }
  if (positions.length / 3 >= 65536) throw Error('trim vertex limit')
  trim.getIndices().setArray(new Uint16Array(indices))
  car.triangles = primitives.reduce((n, p) => n + p.getIndices().getCount() / 3, 0)
  await io.write(folder + car.file, doc)
  car.bytes = statSync(folder + car.file).size
  writeFileSync(file, JSON.stringify(catalog, null, 2) + '\n')
  console.log(car.triangles, car.bytes)
}
