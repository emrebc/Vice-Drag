import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race, tune, step, type Catalog } from '../src/race.ts'
import { bodyPaints, neons, finishFor, linearRgb } from '../src/finish.ts'
import { openingSeconds, trackingShot } from '../src/opening.ts'

const fleet: Catalog = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
test('factory, fifteen sRGB paints and seven neon colours stay within the material range', () => {
  assert.equal(bodyPaints.length, 16)
  assert.equal(neons.length, 8)
  for (const palette of [bodyPaints, neons]) {
    assert.equal(new Set(palette.map((v) => v[1])).size, palette.length)
    assert.equal(palette[0][1], '')
    for (const [, value] of palette.slice(1)) {
      assert.match(value, /^#[a-f0-9]{6}$/i)
      for (const c of linearRgb(value)) assert.ok(c >= 0 && c <= 1)
    }
  }
  assert.ok(Math.abs(linearRgb('#808080')[1] - 0.21586) < 0.00001)
  assert.deepEqual(finishFor(), { paint: 0, neon: 0 })
  assert.deepEqual(finishFor({ paint: -1, neon: 8 }), { paint: 0, neon: 0 })
  assert.deepEqual(finishFor({ paint: 15, neon: 1.5 }), { paint: 15, neon: 0 })
  const saved = { paint: 2, neon: 7 }
  const next = finishFor(saved)
  next.neon = 0
  assert.equal(saved.neon, 7)
})
test('the shot clears adjacent traffic for the whole fleet without advancing score, time or distance', () => {
  const n = Math.round(openingSeconds / step)
  for (const [i, player] of fleet.players.entries())
    for (let seed = 0; seed < 10; seed++) {
      const g = new Race(tune(player), fleet.traffic, 129355 * (i * 10 + seed) + 3)
      g.rollingStart()
      for (let j = 0; j < n; j++) {
        g.pace()
        if (j % 8 === 0) {
          const cam = trackingShot(j / n, g.car.length, 1.78, g.speed / 95, 0.91)
          for (const a of g.rivals) {
            const model = g.cars[a.model]
            if (Math.abs(cam.x - a.x) < model.width * 0.5 + 0.15)
              assert.ok(Math.abs(cam.z + a.z) > model.length * 0.5 + 0.15, player.id)
          }
        }
      }
      assert.deepEqual([g.hp, g.score, g.cuts, g.t, g.dist], [3, 0, 0, 0, 0])
      assert.ok(Math.abs(g.travel - g.speed * openingSeconds) < 1e-6)
      assert.ok(g.rivals.filter((a) => a.lane === 2 && a.z > 0).every((a) => a.z > 40))
    }
})
test('the final film frame matches the chase camera including field of view and target', () => {
  for (const aspect of [0.46, 1.33, 1.78, 2.33]) {
    const cam = trackingShot(1, 4.5, aspect, 0.33, 0.983)
    for (const [k, n] of Object.entries({
      x: 0,
      z: 7.07 + 0.33 * 0.25,
      y: 2.47,
      focusY: 0.15,
      focusZ: -16,
      fov: 0.983,
    }))
      assert.ok(Math.abs(cam[k as keyof typeof cam] - n) < 1e-6)
  }
})
