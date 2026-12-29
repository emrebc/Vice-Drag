// Add rigid wheel skinning without changing the meshes, textures or triangle count.
// Each connected island is assigned to one bone, so no triangle stretches.
import { pathToFileURL } from 'node:url'
import { io } from './mesh.mjs'
import { readFileSync, writeFileSync, statSync } from 'node:fs'
const folder = 'public/cars/'
const catalog = JSON.parse(readFileSync(folder + 'manifest.json'))
export function rig(doc) {
  const root = doc.getRoot(),
    main = root.listNodes()[0],
    parts = main.getMesh().listPrimitives()
  const tire = parts
    .find((p) => p.getMaterial().getName() === 'rubber')
    .getAttribute('POSITION')
    .getArray()
  const skin = doc.createSkin('Running gear'),
    base = doc.createNode('Chassis')
  root.listScenes()[0].addChild(base)
  main.setSkin(skin)
  skin.addJoint(base).setSkeleton(base)
  const centers = [[0, 0, 0]]
  const tandem = main.getName() === 'scania'
  const axles = tandem
    ? [
        ['Front', -3, 0],
        ['Rear', 1.47, 3],
        ['Middle', 0, 1.47],
      ]
    : [
        ['Front', -4, -0.4],
        ['Rear', 0.4, 4],
      ]
  for (const [label, start, stop] of axles)
    for (const side of [-1, 1]) {
      let low = [Infinity, Infinity, Infinity],
        high = low.map((x) => -x)
      for (let i = 0; i < tire.length; i += 3) {
        // Some body seals and wipers share the tyre material on these kits.
        if (['bmw', 'm3gtr', '350z'].includes(main.getName()) && tire[i + 1] > 0.72) continue
        if (tire[i] * side < 0.45 || tire[i + 2] < start || tire[i + 2] > stop || tire[i + 1] > 1.18) continue
        for (let k = 0; k < 3; k++) {
          low[k] = Math.min(low[k], tire[i + k])
          high[k] = Math.max(high[k], tire[i + k])
        }
      }
      const hub = low.map((x, k) => +((x + high[k]) / 2).toFixed(5))
      if (!(hub[1] > 0.25 && hub[1] < (tandem ? 0.56 : 0.48))) throw Error('Check axle on ' + main.getName())
      const joint = doc.createNode(label + (side < 0 ? 'L' : 'R')).setTranslation(hub)
      centers.push(hub)
      base.addChild(joint)
      skin.addJoint(joint)
    }
  const buf = root.listBuffers()[0],
    matrices = new Float32Array(16 * centers.length)
  centers.forEach(([x, y, z], i) => matrices.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1], i * 16))
  skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(matrices).setBuffer(buf))
  for (const p of parts) {
    const pos = p.getAttribute('POSITION').getArray(),
      indices = p.getIndices().getArray(),
      n = pos.length / 3
    const key = p.getMaterial().getName()
    const parent = Int32Array.from({ length: n }, (_, j) => j)
    function top(j) {
      while (parent[j] !== j) {
        parent[j] = parent[parent[j]]
        j = parent[j]
      }
      return j
    }
    for (let j = 0; j < indices.length; j += 3) {
      const a = top(indices[j])
      parent[top(indices[j + 1])] = a
      parent[top(indices[j + 2])] = a
    }
    const bind = new Int8Array(n).fill(-1)
    for (let j = 0; j < n; j++) {
      const x = pos[3 * j],
        y = pos[3 * j + 1],
        z = pos[3 * j + 2],
        k = top(j)
      const wheel = 1 + (x > 0 ? 1 : 0) + (tandem && z > 0 && z < 1.47 ? 4 : z > 0 ? 2 : 0)
      const [cx, cy, cz] = centers[wheel]
      const near = Math.hypot(y - cy, z - cz)
      const spin =
        (key === 'rubber' && near < cy * 1.1) ||
        (!['calipers', 'paint', 'glass', 'tail', 'head'].includes(key) &&
          Math.abs(x - cx) < (tandem ? 0.47 : 0.21) &&
          near < cy * 0.944)
      if (!spin || (bind[k] !== -1 && bind[k] !== wheel)) bind[k] = 0
      else bind[k] = wheel
    }
    const joints = new Uint8Array(n * 4),
      weights = new Uint8Array(n * 4)
    for (let j = 0; j < n; j++) {
      joints[j * 4] = bind[top(j)]
      weights[j * 4] = 255
    }
    p.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(joints).setBuffer(buf))
    p.setAttribute(
      'WEIGHTS_0',
      doc.createAccessor().setType('VEC4').setArray(weights).setNormalized(true).setBuffer(buf),
    )
  }
  // A reference revolution lets RaySynapse import this as an animated GLB.
  const clip = doc.createAnimation('Roll')
  const times = doc
    .createAccessor()
    .setType('SCALAR')
    .setArray(new Float32Array([0, 0.25, 0.5, 0.75, 1]))
    .setBuffer(buf)
  const rot = []
  for (let i = 0; i <= 4; i++) rot.push(-Math.sin((i * Math.PI) / 4), 0, 0, Math.cos((i * Math.PI) / 4))
  const rotations = doc.createAccessor().setType('VEC4').setArray(new Float32Array(rot)).setBuffer(buf)
  const sampler = doc.createAnimationSampler().setInput(times).setOutput(rotations)
  clip.addSampler(sampler)
  for (const wheel of skin.listJoints().slice(1))
    clip.addChannel(
      doc.createAnimationChannel().setSampler(sampler).setTargetNode(wheel).setTargetPath('rotation'),
    )
  return centers.slice(1)
}
// Area-weighted lamp center. Suppress center brake strips, lower reflectors,
// side repeaters and front/rear material sharing. Mirrored halves are folded.
function lampAnchor(doc, m, front) {
  const parts = doc.getRoot().listMeshes()[0].listPrimitives()
  const mat = front ? 'head' : parts.some((p) => p.getMaterial().getName() === 'lens') ? 'lens' : 'tail'
  const p = parts.find((p) => p.getMaterial().getName() === mat)
  const pos = p.getAttribute('POSITION').getArray(),
    ix = p.getIndices().getArray()
  const total = [0, 0, 0]
  let area = 0
  for (let j = 0; j < ix.length; j += 3) {
    const a = ix[j] * 3,
      b = ix[j + 1] * 3,
      c = ix[j + 2] * 3
    const x = Math.abs(pos[a] + pos[b] + pos[c]) / 3,
      y = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3,
      z = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3
    if (
      x < m.width * 0.16 ||
      y < (front ? 0.48 : 0.6) ||
      y > (front ? 1.02 : 1.16) ||
      (front ? -z : z) < m.length * 0.295
    )
      continue
    const ux = pos[b] - pos[a],
      uy = pos[b + 1] - pos[a + 1],
      vx = pos[c] - pos[a],
      vy = pos[c + 1] - pos[a + 1]
    const weight = Math.abs(ux * vy - uy * vx)
    area += weight
    total[0] += x * weight
    total[1] += y * weight
    total[2] += z * weight
  }
  if (!area) throw Error('Cannot locate ' + m.id + ' ' + mat)
  return total.map((v) => Number((v / area).toFixed(4)))
}
// Migrate existing rigs without rerunning material extraction or moving hubs.
export function anchorRubber(doc, m) {
  const p = doc
    .getRoot()
    .listMeshes()[0]
    .listPrimitives()
    .find((p) => p.getMaterial().getName() === 'rubber')
  const pos = p.getAttribute('POSITION').getArray(),
    joints = p.getAttribute('JOINTS_0').getArray()
  let fixed = 0
  for (let i = 0; i < pos.length / 3; i++) {
    const bone = joints[i * 4]
    if (!bone) continue
    const [, y, z] = m.hubs[bone - 1]
    if (Math.hypot(pos[3 * i + 1] - y, pos[3 * i + 2] - z) > 1.1 * y) {
      joints[i * 4] = 0
      fixed++
    }
  }
  // A component must never straddle the rotating wheel and the chassis.
  const ix = p.getIndices().getArray()
  for (let j = 0; j < ix.length; j += 3) {
    const k = joints[ix[j] * 4]
    if (k !== joints[ix[j + 1] * 4] || k !== joints[ix[j + 2] * 4]) throw Error('Split rubber on ' + m.id)
  }
  return fixed
}
function repairIndices(doc, m) {
  let removed = 0
  for (const p of doc.getRoot().listMeshes()[0].listPrimitives()) {
    const index = p.getIndices(),
      ix = index.getArray(),
      clean = []
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i],
        b = ix[i + 1],
        c = ix[i + 2]
      if (a === b || b === c || a === c) {
        removed++
        continue
      }
      clean.push(a, b, c)
    }
    if (clean.length !== ix.length) index.setArray(new ix.constructor(clean))
  }
  m.triangles -= removed
  return removed > 0
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const m of [...catalog.players, ...catalog.traffic]) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(m.id)) continue
    const doc = await io.read(folder + m.file)
    m.lamps = { front: lampAnchor(doc, m, true), rear: lampAnchor(doc, m, false) }
    let changed = repairIndices(doc, m)
    if (!doc.getRoot().listSkins().length) {
      m.hubs = rig(doc)
      changed = true
    }
    if (anchorRubber(doc, m)) changed = true
    if (changed) await io.write(folder + m.file, doc)
    m.bytes = statSync(folder + m.file).size
    console.log(m.id, m.bytes, m.lamps)
  }
  writeFileSync(folder + 'manifest.json', JSON.stringify(catalog, null, 2) + '\n')
}
