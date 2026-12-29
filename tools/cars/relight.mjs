// Reapply the lens treatment to already rigged cars without re-simplifying.
import { io } from './mesh.mjs'
import { opticalTexture } from './lights.mjs'
import { readFileSync, writeFileSync, statSync } from 'node:fs'
import { prune } from '@gltf-transform/functions'
const dir = 'public/cars/',
  file = dir + 'manifest.json'
const manifest = JSON.parse(readFileSync(file))
for (const car of [...manifest.players, ...manifest.traffic]) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(car.id)) continue
  const doc = await io.read(dir + car.file),
    root = doc.getRoot(),
    buffer = root.listBuffers()[0]
  const attr = (type, data) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(data)
  const apply = opticalTexture(doc, car.id, attr, manifest.traffic.includes(car))
  for (const p of root.listMeshes()[0].listPrimitives()) {
    const pos = p.getAttribute('POSITION')
    await apply(
      p.getMaterial().getName(),
      { attributes: { position: { array: pos.getArray(), count: pos.getCount() } } },
      p.getMaterial(),
      p,
    )
  }
  await doc.transform(prune({ keepAttributes: true, keepExtras: true }))
  await io.write(dir + car.file, doc)
  car.bytes = statSync(dir + car.file).size
  console.log(car.id, car.bytes)
}
writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n')
