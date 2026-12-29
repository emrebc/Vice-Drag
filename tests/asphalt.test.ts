import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions'
import { tile } from '../src/route.ts'

test('Shipped asphalt covers each 75 cm strip with upward-facing triangles', async () => {
  const io = new NodeIO().registerExtensions([EXTTextureWebP, KHRMaterialsEmissiveStrength])
  const doc = await io.read('public/road/deck.glb')
  const surface = doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .filter((p) => p.getMaterial()?.getName() === 'Macadam')
  assert.equal(surface.length, 1)
  const xyz = surface[0].getAttribute('POSITION')!.getArray()!
  const indices = surface[0].getIndices()!.getArray()!
  const step = 0.75
  const areas = new Float64Array(tile / step)
  assert.equal(indices.length / 3, areas.length * 36 * 2)
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      c = indices[i + 2] * 3
    const za = xyz[a + 2],
      zb = xyz[b + 2],
      zc = xyz[c + 2]
    const start = Math.max(za, zb, zc)
    assert.equal(start - Math.min(za, zb, zc), step)
    const area = ((zb - za) * (xyz[c] - xyz[a]) - (zc - za) * (xyz[b] - xyz[a])) / 2
    assert.ok(area > 0)
    areas[-start / step] += area
  }
  for (const area of areas) assert.ok(Math.abs(area - 22.8 * step) < 1e-5)
})
