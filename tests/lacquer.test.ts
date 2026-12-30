import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Model } from 'raysynapse'
import { carMaterials, coatingTypes, reflectedPool, validCoating } from '../src/lacquer.ts'
import { bayStart, circuit, cityEnd, tile } from '../src/route.ts'
import { readFileSync } from 'node:fs'

test('Unknown finishes fall back to gloss', () => {
  for (const n of [-1, undefined, null, 3.14, '3', NaN, Infinity, coatingTypes.length])
    assert.equal(validCoating(n), 0)
  for (const i of coatingTypes.keys()) assert.equal(validCoating(i), i)
})

test('Every car has all five finishes without altering its colour, light maps or brake response', () => {
  const fleet = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
  for (const { id } of fleet.players) {
    const raw = readFileSync('public/cars/' + id + '.glb')
    const gltf = JSON.parse(raw.toString('utf8', 20, 20 + raw.readUInt32LE(12)))
    const parts = Object.fromEntries(
      gltf.materials.map((m: any) => {
        const coat = m.extensions?.KHR_materials_clearcoat,
          pbr = m.pbrMetallicRoughness
        return [
          m.name,
          {
            roughness: pbr?.roughnessFactor,
            metallic: pbr?.metallicFactor,
            normalScale: m.normalTexture?.scale,
            coat: coat?.clearcoatFactor ?? -1,
            lobes: { coatRoughness: coat?.clearcoatRoughnessFactor ?? -1, anisotropy: 0 },
            base: pbr?.baseColorFactor,
          },
        ]
      }),
    )
    const model = { materials: Object.keys(parts), material: (tag: string) => parts[tag] } as unknown as Model
    const saved = structuredClone(parts)
    const apply = carMaterials(model, id)
    const finishes = new Set()
    for (const k of [...coatingTypes.keys(), 0]) {
      apply(k)
      assert.equal(parts.paint.shader, 'lacquer')
      if (parts.carbon) assert.equal(parts.carbon.shader, 'composite')
      assert.deepEqual(parts.paint.base, saved.paint.base)
      assert.deepEqual(parts.tail, saved.tail)
      assert.deepEqual(parts.lens, saved.lens)
      assert.ok(parts.alloy.lobes.anisotropy > 0)
      finishes.add(JSON.stringify(parts.paint))
    }
    assert.equal(finishes.size, 5, id)
  }
})
test('Venue pools go dark at every seam, stay in place over multiple laps and follow the bridge towers', () => {
  for (const side of [0, 1] as const) {
    for (let d = 0; d <= circuit; d += tile) {
      for (const off of [-0.001, 0, 0.001])
        assert.deepEqual(reflectedPool(d + off, side).intensity, [0, 0, 0])
      assert.deepEqual(reflectedPool(d + 32, side), reflectedPool(1000 * circuit + d + 32, side))
    }
    for (let d = cityEnd; d < bayStart; d += 4) assert.deepEqual(reflectedPool(d, side).intensity, [0, 0, 0])
    for (let i = 0; i < 10; i++) {
      const [r, , b] = reflectedPool(bayStart + tile * (i + 0.5), side).intensity
      assert.equal(r + b > 0, [2, 4, 7].includes(i))
      assert.equal(r > b, i === 4)
    }
  }
  assert.equal(reflectedPool(599, 0).delta, 0)
  assert.equal(reflectedPool(635, 1).delta, 0)
  assert.equal(reflectedPool(5222, 0).delta, 0)
})
