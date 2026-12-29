import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beamAim, beamGain, roadBeam, shoulderBeam, trafficBeam } from '../src/headlights.ts'
import type { Catalog } from '../src/race.ts'
const cars: Catalog = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
test('driving intensity, scatter and traffic beams keep distinct optical axes', () => {
  const increase = beamGain / 1.12
  assert.ok(increase >= 1.1 && increase <= 1.15)
  assert.ok(trafficBeam.outer > 0.635 && trafficBeam.outer < shoulderBeam.outer)
  assert.equal(shoulderBeam.layers & 2, 0)
  for (const light of [roadBeam, shoulderBeam, trafficBeam]) {
    assert.ok(light.inner > 0 && light.inner < light.outer && light.outer < Math.PI / 2)
    assert.ok(light.radius > 0 && light.range > 0)
  }
})
test('every player keeps both beams dipped through steering, acceleration and braking', () => {
  for (const car of cars.players) {
    const height = car.lamps!.front[1]
    for (const side of [-1, 1])
      for (const yaw of [-0.2, 0, 0.2])
        for (const pitch of [-0.061, 0, 0.061]) {
          const [x, y, z] = beamAim(side, yaw, pitch, height, false)
          const [xs, ys] = beamAim(side, yaw, pitch, height, true)
          assert.ok(ys < y && y < 0 && z === -1, car.id)
          assert.ok(side * (xs - x) > 0 && side * (x + yaw) > 0)
          assert.ok(-height / y >= 10.4 && -height / y <= 23.001)
          if (!pitch) assert.ok(Math.abs(-height / y - (side === 1 ? 18.4 : 12.5)) < 0.001)
        }
  }
})
test('the near lane edges lie inside the overlapping beams and centre stays covered', () => {
  for (const car of cars.players) {
    const [offset, height] = car.lamps!.front
    for (const side of [-1, 1]) {
      for (const [distance, lateral, wide] of [
        // Outside edge of the next lane, close up and farther down the road.
        [2.25, 5.7, 1],
        [10, 5.7, 0],
        [15, 4.5, 0],
        [5, 1.9, 1],
        [10, 3.8, 0],
        [15, 0, 0],
        [25, 3.8, 0],
      ]) {
        const [a, b] = beamAim(side, 0, 0, height, !!wide)
        const x = side * (lateral - offset)
        const angle = Math.acos(
          (a * x - b * height + distance) / (Math.hypot(a, b, 1) * Math.hypot(x, height, distance)),
        )
        assert.ok(angle < (wide ? shoulderBeam : roadBeam).outer, car.id)
        if (distance === 15) assert.ok(angle < roadBeam.inner, car.id)
      }
    }
  }
})
