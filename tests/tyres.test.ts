import { tyreEmitter } from '../src/tyreSmoke.ts'
import type { Effect } from 'raysynapse/particles'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race, tune, type Catalog } from '../src/race.ts'
const cars: Catalog = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
function drive(index: number, speed: number, turn: number, brake: number, gas = 0) {
  const g = new Race(tune(cars.players[index]), cars.traffic, 48)
  g.rivals = []
  g.speed = speed
  const history = []
  for (let n = 0; n < 144; n++) {
    g.tick({ gas, brake: n < 44 ? brake : 0, turn: n < 44 ? turn : 0, boost: false })
    history.push(g.tyreSlip)
  }
  return history
}
test('No tyre haze with a straight emergency stop, a mild correction, full throttle launch or clean lane change', () => {
  for (const [i, c] of cars.players.entries()) {
    for (const v of [9, 28, 48, 75]) {
      assert.equal(Math.max(...drive(i, v, 0, 1)), 0, c.id)
      assert.equal(Math.max(...drive(i, v, 0.24, 1)), 0, c.id)
      assert.equal(Math.max(...drive(i, v, 1, 0)), 0, c.id)
    }
    assert.equal(Math.max(...drive(i, 0, 0, 0, 1)), 0, c.id)
  }
})
test('Rear scrub builds during a hard turn under braking and subsides when the tyres recover', () => {
  for (const [i, c] of cars.players.entries()) {
    const h = drive(i, 44, 1, 1)
    assert.equal(h[4], 0, c.id)
    assert.ok(Math.max(...h) > 0.14, c.id)
    assert.ok(h.at(-1)! < 0.001, c.id)
    assert.deepEqual(h, drive(i, 44, -1, 1))
    assert.equal(Math.max(...drive(i, 9, 1, 1)), 0, c.id)
  }
})

test('Brief inputs yield identical emission totals at 10, 15, 20, 30, 60 and 120 FPS', () => {
  for (const c of cars.players) {
    const count = (ticks: number) => {
      const g = new Race(tune(c), cars.traffic, 47)
      g.rivals = []
      g.speed = 43
      let bursts = 0
      const tyre = tyreEmitter({
        burst(at: readonly number[], n: number) {
          assert.ok(at.every(Number.isFinite))
          assert.ok(at[1] > 0 && at[1] < 0.1)
          bursts += n
          return n
        },
      } as unknown as Effect)
      for (let n = 0; n < 120; n++) {
        const hard = n < 15 || (n > 40 && n < 78)
        g.tick({ turn: hard ? 1 : 0, brake: hard ? 1 : 0, gas: 0, boost: false })
        if ((n + 1) % ticks === 0) tyre.frame(g, ticks / 120)
      }
      const frozen = bursts
      tyre.frame(g, 0)
      assert.equal(frozen, bursts)
      return bursts
    }
    const n = count(1)
    assert.ok(n > 0, c.id)
    for (const ticks of [2, 4, 6, 8, 12]) assert.equal(count(ticks), n, c.id)
  }
})
