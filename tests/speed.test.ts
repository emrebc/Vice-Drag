import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race, tune, type Catalog } from '../src/race.ts'
import { paints, taxiLivery, vehicleParameters } from '../src/trafficPaint.ts'
import { shutterForSpeed, streakLimit } from '../src/speedBlur.ts'
const fleet: Catalog = JSON.parse(
  readFileSync(new URL('../public/cars/manifest.json', import.meta.url), 'utf8'),
)
test('traffic paint varies by instance except for the fixed yellow cab livery, independent of brake pressure', () => {
  for (let seed = 0; seed < 80; seed++) {
    const g = new Race(tune(fleet.players[0]), fleet.traffic, seed)
    for (let n = 0; n < fleet.traffic.length; n++) {
      const group = g.rivals.filter((a) => a.model === n)
      assert.ok(group.length > 0)
      if (fleet.traffic[n].id === 'taxi') assert.ok(group.every((r) => r.paint === taxiLivery))
      else assert.equal(new Set(group.map((r) => r.paint.name)).size, group.length)
    }
    for (const r of g.rivals) {
      const a = vehicleParameters(r.paint, 0)
      const b = vehicleParameters(r.paint, 1)
      assert.equal(a[0], 0)
      assert.equal(b[0], 1)
      assert.deepEqual(a.slice(1), b.slice(1))
      assert.ok(paints.includes(r.paint) || r.paint === taxiLivery)
    }
  }
})
test('shutter comes in progressively, is frame-time compensated and bounded', () => {
  for (const bonnet of [false, true]) {
    const shutter = (speed: number, fps = 60) => shutterForSpeed(speed / 3.6, 1 / fps, bonnet)
    assert.equal(shutter(115), 0)
    assert.ok(shutter(160) > 0 && shutter(160) < shutter(215))
    assert.ok(shutter(215) < shutter(265))
    assert.equal(shutter(265), shutter(400))
    for (const hz of [30, 60, 90, 120, 144]) {
      assert.ok(Math.abs(shutter(265, hz) / hz - shutter(265, 60) / 60) < 1e-8)
    }
    assert.equal(shutterForSpeed(91, 0, bonnet), 0)
    assert.equal(shutterForSpeed(91, 0.1, bonnet), 0)
  }
  assert.equal(streakLimit(810), 6)
  assert.equal(streakLimit(2160), 12)
})
