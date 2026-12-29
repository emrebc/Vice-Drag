import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { lightCount, streetlight } from '../src/streetlights.ts'
import { Race, tune, type Catalog } from '../src/race.ts'

test('luminaires remain on their deck positions through 30, 60, 90 and 144 Hz passes', () => {
  for (const hz of [30, 60, 90, 144]) {
    const speed = 98
    for (const origin of [36, 10000036]) {
      let recycled = 0
      for (let slot = 0; slot < lightCount; slot++) {
        let prev = streetlight(slot, origin)
        for (let frame = 1; frame <= hz * 20; frame++) {
          const d = origin + (frame * speed) / hz,
            light = streetlight(slot, d)
          const [x, y, z] = light.position
          const index = (d - z - 12) / 48
          assert.ok(Math.abs(index - Math.round(index)) < 1e-8)
          assert.equal(x, Math.abs(Math.round(index) % 2) ? 8.727 : -8.727)
          assert.equal(y, 8.79)
          if (Math.abs(z - prev.position[2] - speed / hz) > 1e-6) {
            recycled++
            assert.deepEqual(prev.intensity, [0, 0, 0])
            assert.deepEqual(light.intensity, [0, 0, 0])
          }
          if (z >= -225 && z < 30) assert.ok(light.intensity[0] >= 41)
          prev = light
        }
      }
      assert.ok(recycled >= 40)
    }
  }
})
test('one traffic car brakes independently and releases after the leader clears', () => {
  const fleet: Catalog = JSON.parse(
    readFileSync(new URL('../public/cars/manifest.json', import.meta.url), 'utf8'),
  )
  const g = new Race(tune(fleet.players[0]), fleet.traffic, 97)
  const [follower, leader] = g.rivals
  g.rivals.length = 2
  Object.assign(follower, { speed: 34, desired: 34, z: 31 })
  Object.assign(leader, { speed: 20, desired: 20, z: 50 })
  const tick = () => g.tick({ gas: 0, turn: 0, brake: 0, boost: false })
  for (let i = 0; i < 20; i++) tick()
  assert.ok(follower.braking > 0.95)
  assert.equal(leader.braking, 0)
  leader.z = 150
  for (let i = 0; i < 50; i++) tick()
  assert.equal(follower.braking, 0)
})
