// Separate static, lower-cost traffic instances. The animated GLBs remain
// intact. Deriving these from the final GLBs keeps lights, UVs and scale.
import { io } from './mesh.mjs'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { prune } from '@gltf-transform/functions'
import { readFileSync, statSync } from 'node:fs'
import assert from 'node:assert/strict'

const dir = 'public/cars/'
const manifest = JSON.parse(readFileSync(dir + 'manifest.json'))
// Protect wide silhouette panels and recognizable lamp patterns first.
const budget = {
  taxiSign: 164,
  cabTrim: 2850,
  chassisTrim: 2140,
  paint: 2650,
  tail: 620,
  glass: 425,
  head: 235,
  trim: 815,
  rubber: 700,
  alloy: 515,
  metal: 335,
  orange: 45,
  red: 60,
  plate: 2,
}
for (const m of manifest.traffic) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(m.id)) continue
  const doc = await io.read(dir + m.file)
  const root = doc.getRoot(),
    body = root.listNodes().find((n) => n.getMesh())
  body.setSkin(null)
  for (const a of root.listAnimations()) a.dispose()
  for (const a of root.listSkins()) a.dispose()
  for (const a of root.listNodes()) if (a !== body) a.dispose()
  let triangles = 0
  for (const p of body.getMesh().listPrimitives()) {
    p.setAttribute('WEIGHTS_0', null).setAttribute('JOINTS_0', null)
    const name = p.getMaterial().getName()
    const index = p.getIndices(),
      target = budget[name] ?? 180
    if (index.getCount() > target * 3) {
      const xyz = p.getAttribute('POSITION').getArray(),
        normal = p.getAttribute('NORMAL').getArray()
      const [newIndex] = MeshoptSimplifier.simplifyWithAttributes(
        new Uint32Array(index.getArray()),
        xyz,
        3,
        normal,
        3,
        [0.012, 0.012, 0.012],
        null,
        target * 3,
        0.034,
        ['Permissive', 'Prune'],
      )
      assert.ok(newIndex.length > 0, m.id + '/' + name)
      const [mapping, count] = MeshoptSimplifier.compactMesh(newIndex)
      for (const attr of p.listAttributes()) {
        const k = attr.getElementSize(),
          old = attr.getArray(),
          fresh = new old.constructor(count * k)
        for (let i = 0; i < mapping.length; i++) {
          if (mapping[i] === 0xffffffff) continue
          for (let j = 0; j < k; j++) fresh[mapping[i] * k + j] = old[i * k + j]
        }
        attr.setArray(fresh)
      }
      index.setArray(count > 65535 ? newIndex : new Uint16Array(newIndex))
    }
    triangles += index.getCount() / 3
  }
  await doc.transform(prune({ keepAttributes: true, keepExtras: true }))
  assert.equal(root.listMeshes().length, 1)
  assert.equal(root.listNodes().length, 1)
  assert.equal(root.listSkins().length, 0)
  const file = dir + m.id + '-far.glb'
  root.getAsset().copyright =
    root.getAsset().copyright.replace(m.file, m.id + '-far.glb') + ' Static distance mesh.'
  await io.write(file, doc)
  console.log(m.id, triangles, statSync(file).size)
}
