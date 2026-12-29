import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race, tune, type Catalog } from '../src/race.ts'
import { tailStreaks } from '../src/tailStreaks.ts'
import type { Particles } from 'raysynapse/particles'
const f: Catalog = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
const coasting = { turn: 0, gas: 0, brake: 0, boost: false }
test('only the Carrera deploys its wing, with one continuous movement and separate opening and return thresholds', () => {
  for (const car of f.players) {
    const g = new Race(tune(car), f.traffic, 34)
    g.rivals = []
    const hold = (speed: number, frames: number) => {
      for (let i = 0; i < frames; i++) {
        g.speed = speed / 3.6
        g.tick(coasting)
      }
    }
    hold(149, 120)
    assert.equal(g.wing, 0)
    hold(151, 50)
    if (car.id !== 'porsche') {
      assert.equal(g.wing, 0)
      continue
    }
    assert.ok(g.wing > 0.45 && g.wing < 0.55)
    hold(144, 90)
    assert.equal(g.wing, 1)
    hold(131, 130)
    assert.equal(g.wing, 1)
    hold(129, 60)
    assert.ok(g.wing > 0.48 && g.wing < 0.56)
    hold(140, 90)
    assert.equal(g.wing, 0)
    hold(166, 101)
    assert.equal(g.wing, 1)
    assert.equal(new Race(g.car, f.traffic, 34).wing, 0)
  }
})
test('full throttle alone never draws streaks and ending nitro clears the trails in the same frame', async () => {
  const particles = {
    trail: async () => ({
      drawn: 0,
      visible: false,
      clear() {
        this.drawn = 0
      },
      push() {
        this.drawn++
      },
    }),
  } as unknown as Particles
  const trails = await tailStreaks(particles)
  for (const car of f.players) {
    const g = new Race(tune(car), f.traffic, 27)
    g.gas = 1
    g.speed = 83
    for (let n = 0; n < 60; n++) {
      g.dist++
      trails.frame(g, 1 / 60, true)
    }
    assert.equal(trails.segments, 0)
    g.boosting = true
    trails.frame(g, 1 / 60, true)
    assert.ok(trails.segments > 0)
    g.boosting = false
    trails.frame(g, 1 / 60, true)
    assert.equal(trails.segments, 0)
  }
})
