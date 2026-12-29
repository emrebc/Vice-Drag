import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { Race, tune, step, type Input, type Catalog } from '../src/race.ts'
const fleet: Catalog = JSON.parse(
  readFileSync(new URL('../public/cars/manifest.json', import.meta.url), 'utf8'),
)
const race = (index = 0, seed = 71) => new Race(tune(fleet.players[index]), fleet.traffic, seed)
const gas = { turn: 0, gas: 1, brake: 0, boost: false }
const coast = { ...gas, gas: 0 }
function run(g: Race, time: number, input: Input) {
  for (let i = 0; i < Math.round(time / step); i++) g.tick(input)
}
test('15 different drivetrains stay within 0.1 s of the garage data and reach the rated limiter', () => {
  assert.equal(fleet.players.length, 15)
  assert.equal(fleet.traffic.length, 11)
  for (const i of fleet.players.keys()) {
    const g = race(i)
    g.rivals = []
    while (g.speed * 3.6 < 100 && g.t < 12) g.tick(gas)
    assert.ok(Math.abs(g.t - g.car.launch) < 0.1, g.car.id)
    run(g, 42, gas)
    assert.equal(Math.round(g.speed * 3.6), g.car.top)
    run(g, 1, { ...gas, boost: true })
    assert.ok(g.speed * 3.6 > g.car.top)
    run(g, 9, { ...coast, brake: 1 })
    assert.equal(g.speed, 0)
  }
})
test('one close pass, one opposite-side weave, no duplicate and timer expiry', () => {
  const g = race(),
    a = g.rivals[16]
  g.rivals = [a]
  g.speed = 53
  g.x = 2.46
  const feedback: string[] = []
  g.onEvent = (e) => {
    if (e !== 'shift') feedback.push(e)
  }
  a.z = 6
  run(g, 0.65, gas)
  assert.equal(g.cuts, 1)
  assert.ok(g.score > 0)
  const first = g.score
  a.scored = false
  a.minGap = 99
  g.x = -2.4
  a.z = 9
  run(g, 0.72, gas)
  assert.equal(g.cuts, 2)
  assert.ok(g.score > first * 3)
  assert.equal(feedback.at(-1), 'weave')
  assert.equal(g.combo, 2)
  run(g, 4.3, gas)
  assert.equal(g.combo, 0)
  assert.equal(g.peak, 2)
  assert.equal(g.cuts, 2)
})
test('impacts break a chain and give a short damage cooldown', () => {
  const g = race(),
    a = g.rivals[16]
  g.rivals = [a]
  g.speed = 51
  g.combo = 4
  g.remaining = 2
  a.z = 4
  run(g, 0.08, gas)
  assert.equal(g.hp, 2)
  assert.equal(g.combo, 0)
  assert.equal(g.cuts, 0)
  a.z = 3
  a.scored = false
  g.speed = 50
  run(g, 0.05, gas)
  assert.equal(g.hp, 2)
  g.shield = 0
  g.rivals = []
  g.combo = 2
  g.remaining = 2
  run(g, 1.8, { ...gas, turn: 1 })
  assert.equal(g.combo, 0)
  assert.ok(g.x <= 11.36 - g.car.width / 2)
})
test('slower drivers never score when being overtaken or lose health while stationary', () => {
  const g = race()
  run(g, 50, coast)
  assert.equal(g.hp, 3)
  assert.equal(g.cuts, 0)
  assert.equal(g.dist, 0)
})
test('traffic remains bounded through 100 km and uses safe merging gaps', () => {
  const g = race()
  g.contact = () => false
  let merging = false,
    gap = 1e6
  for (let j = 0; j < 160000; j++) {
    g.tick(gas)
    if (j % 60) continue
    assert.equal(g.rivals.length, 40)
    for (const a of g.rivals) {
      if (a.change > 0) merging = true
      assert.ok(Math.abs(a.z) < 735, 'recycle at ' + a.z)
      assert.ok(a.speed >= 0 && a.speed <= 40)
      for (const b of g.rivals)
        if (a !== b && Math.abs(a.x - b.x) < 1.9) gap = Math.min(gap, Math.abs(a.z - b.z))
    }
  }
  assert.ok(g.dist > 100000)
  assert.ok(merging)
  assert.ok(gap > 4.9, 'gap ' + gap)
})
