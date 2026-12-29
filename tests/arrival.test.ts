import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions'
import { bayStart, bayLength, circuit } from '../src/route.ts'
import { lightCount, streetlight, shoreLampOffset } from '../src/streetlights.ts'
import type { Catalog } from '../src/race.ts'
import { neons } from '../src/finish.ts'
import { fixture } from '../src/underglow.ts'

test('the LED sign fits on the left verge after the last bridge section and keeps the original artwork', async () => {
  const io = new NodeIO().registerExtensions([EXTTextureWebP, KHRMaterialsEmissiveStrength])
  const root = (await io.read('public/road/welcome.glb')).getRoot()
  const primitives = root.listMeshes().flatMap((m) => m.listPrimitives())
  for (const p of primitives) {
    const v = p.getAttribute('POSITION')!.getArray()!
    for (let i = 0; i < v.length; i += 3) {
      assert.ok(v[i] < -12.15 && -v[i + 2] > 0 && -v[i + 2] < 55)
    }
  }
  const sign = primitives.find((p) => p.getMaterial()?.getName() === 'Message')!
  const image = sign.getMaterial()!.getBaseColorTexture()!.getImage()!
  assert.deepEqual(Buffer.from(image), readFileSync('tools/world/art/welcome.webp'))
  const v = sign.getAttribute('POSITION')!.getArray()!
  const width = Math.hypot(v[3] - v[0], v[5] - v[2])
  assert.ok(Math.abs(width - 26) < 0.001)
  assert.ok(Math.abs(width / (v[7] - v[1]) - 830 / 291) < 0.001)
})
test('the shore lamp stays in its slot and recycles in darkness on every lap', () => {
  for (const lap of [0, 1, 101]) {
    const shore = lap * circuit + bayStart + bayLength
    const slot = (shore / 48) % lightCount
    const anchor = shore + 12 + shoreLampOffset
    for (let d = shore - 310; d < shore + 64; d += 0.25) {
      const lamp = streetlight(slot, d)
      assert.equal(d - lamp.position[2], anchor)
      if (Math.abs(d - anchor) < 18) assert.equal(lamp.intensity[0], 103)
    }
    for (const d of [shore + 63.99, shore + 64.01])
      assert.deepEqual(streetlight(slot, d).intensity, [0, 0, 0])
  }
})
test('all paintable cars keep each underglow emitter inside the body footprint', () => {
  const fleet: Catalog = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
  for (const car of fleet.players) {
    assert.equal(fixture(car, ''), 0)
    for (const [index, [, color]] of neons.entries()) {
      if (!index) continue
      const bits = fixture(car, color)
      assert.equal(bits & 7, index)
      assert.ok(0.431 * (1.7 + ((bits >> 3) & 15) / 40) < car.width / 2 - 0.09)
      assert.ok(0.443 * (4.2 + (bits >> 7) / 32) < car.length / 2 - 0.18)
    }
  }
})
