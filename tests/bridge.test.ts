import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions'
import {
  bayStart,
  bayLength,
  bridgeGrade,
  bridgeHeight,
  bridgeRise,
  circuit,
  rampLength,
  routeAt,
  seaLevel,
  tile,
} from '../src/route.ts'

const close = (a: number, b: number, tolerance = 1e-6) =>
  assert.ok(Math.abs(a - b) < tolerance, a + ' vs ' + b)

test('Pelican Bay has a level navigation span, smooth approaches and a fixed waterline', () => {
  assert.equal(bridgeRise - seaLevel, 21.2)
  assert.equal(bayLength - 2 * rampLength, 768)
  for (const x of [-1, 0, rampLength, bayLength - rampLength, bayLength, bayLength + 1]) {
    close(bridgeGrade(x), 0)
    close(bridgeHeight(x), x > 0 && x < bayLength ? 16 : 0)
  }
  for (let d = 0; d <= bayLength; d += 1.5) {
    close(bridgeHeight(d), bridgeHeight(bayLength - d))
    close((bridgeHeight(d + 0.001) - bridgeHeight(d - 0.001)) / 0.002, bridgeGrade(d))
    assert.ok(Math.abs(bridgeGrade(d)) < 0.042)
    const h = (bridgeHeight(d) + bridgeHeight(d + 1.5)) / 2
    close(h, bridgeHeight(d + 0.75), 0.0001)
  }
})
test('Car, light and traffic frames meet both ramps across repeated laps', () => {
  for (const lap of [0, 73, 2026]) {
    for (let d = -320; d < bayLength + 64; d += 3) {
      const r = routeAt(lap * circuit + bayStart + d)
      close(r.height, bridgeHeight(d))
      const [x, y, z] = r.tangent([0, 0, -1])
      if (d >= 0 && d <= bayLength) {
        close(y / -z, bridgeGrade(d))
        close(Math.hypot(x, y, z), 1)
      }
      for (const dz of [-6, 0, 39, 128, 302]) {
        const other = r.surface(dz)
        close(r.height + other.y, bridgeHeight(d + dz))
        close(Math.tan(other.pitch), bridgeGrade(d + dz))
      }
    }
  }
})
test('Exported bays carry water underneath the full width and piers below it', async () => {
  const io = new NodeIO().registerExtensions([EXTTextureWebP, KHRMaterialsEmissiveStrength])
  for (let i = 0; i < bayLength / tile; i++) {
    const doc = await io.read('public/world/bay-' + i + '.glb')
    const primitives = doc
      .getRoot()
      .listMeshes()
      .flatMap((m) => m.listPrimitives())
    const points = (name: string) =>
      primitives
        .find((p) => p.getMaterial()?.getName() === name)!
        .getAttribute('POSITION')!
        .getArray()!
    const water = points('Water')
    let centre = false,
      left = false,
      right = false
    for (let j = 0; j < water.length; j += 3) {
      close(water[j + 1], seaLevel)
      centre ||= water[j] === 0
      left ||= water[j] < -200
      right ||= water[j] > 200
    }
    assert.ok(left && centre && right)
    const legs = points('Salt concrete')
    for (const sign of [-1, 1]) {
      const wet = new Set()
      for (let j = 0; j < legs.length; j += 3) {
        if (Math.abs(legs[j] * sign - 13.62) < 1.4 && legs[j + 1] < seaLevel)
          wet.add(Math.round((-legs[j + 2] - 12) / 48))
      }
      for (let k = 0; k < 4; k++) assert.ok(wet.has(k), 'Missing bent ' + [i, sign, k])
    }
  }
})
