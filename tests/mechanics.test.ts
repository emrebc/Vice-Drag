import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { Race, tune, step, type Catalog, type Input } from '../src/race.ts'
const fleet: Catalog = JSON.parse(
  readFileSync(new URL('../public/cars/manifest.json', import.meta.url), 'utf8'),
)
const game = (i = 0, seed = 56) => new Race(tune(fleet.players[i]), fleet.traffic, seed)
const drive = { turn: 0, gas: 1, brake: 0, boost: false }
function tick(g: Race, seconds: number, input: Input = drive) {
  for (let i = 0; i < Math.round(seconds / step); i++) g.tick(input)
}
test('both shoulders and a fixed line cannot sustain a points stream', () => {
  for (const x of [-10, 10, 1.9]) {
    const g = game()
    g.x = x
    tick(g, 100)
    assert.equal(g.score, 0)
    if (Math.abs(x) > 9) assert.ok(g.dist > 7600 && g.hp === 3)
  }
  const g = game()
  for (let j = 0; j < 100 / step; j++)
    g.tick({ ...drive, turn: Math.min(1, 0.9 * (10 - g.x) - 0.161 * g.vx) })
  assert.ok(Math.abs(g.x - 10) < 0.03)
  assert.equal(g.score, 0)
})
test('one steering move can clear two vehicles, repeating the pass does not mint more points', () => {
  const g = game()
  const a = g.rivals[16],
    b = g.rivals[24]
  g.rivals = [a, b]
  g.speed = 52
  g.x = 1.9
  for (const car of g.rivals) {
    car.phase = 0
    car.z = 6
    car.speed = car.desired = 24
  }
  const events: string[] = []
  g.onEvent = (e) => {
    if (e !== 'shift') events.push(e)
  }
  tick(g, 0.6)
  assert.deepEqual(events, ['close', 'weave'])
  const amount = g.score
  assert.equal(g.cuts, 2)
  assert.equal(g.combo, 2)
  g.rivals = [a]
  a.z = 10
  g.x = -2.35
  tick(g, 0.8)
  assert.equal(g.score, amount)
  assert.equal(g.hp, 3)
  a.z = 3
  g.x = 0
  tick(g, 0.03)
  assert.equal(g.hp, 2, 'the car must remain solid after awarding points')
  assert.equal(g.combo, 0)
})
test('a run ends on the third distinct contact and stops advancing', () => {
  const g = game()
  const a = g.rivals[16]
  g.rivals = [a]
  for (let n = 2; n >= 0; n--) {
    g.x = 0
    g.speed = 40
    a.z = 3
    g.vx = 0
    g.tick(drive)
    assert.equal(g.hp, n)
    if (!n) break
    g.x = 4
    a.z = 16
    tick(g, 2.2)
  }
  const end = [g.t, g.speed, g.dist, g.score, g.x]
  tick(g, 5, { ...drive, turn: 1, boost: true })
  assert.deepEqual([g.t, g.speed, g.dist, g.score, g.x], end)
})
test('stable steering under keyboard pulses, gears, brake and boost bounds for all 13 players', () => {
  for (let i = 0; i < fleet.players.length; i++) {
    const left = game(i),
      right = game(i)
    for (const g of [left, right]) {
      g.rivals = []
      g.speed = 50
      tick(g, 0.4, { ...drive, turn: g === left ? -1 : 1 })
      tick(g, 0.7)
      assert.ok(Math.abs(g.vx) < 0.05)
      assert.ok(Math.abs(g.x) > 2.1 && Math.abs(g.x) < 4.1, g.car.id + ' ' + g.x)
      tick(g, 4, { ...drive, boost: true })
      assert.ok(g.boost >= 0 && g.boost < 10 && !g.boosting)
      assert.ok(g.shake >= 0 && g.gear >= 1 && g.gear <= g.car.gears)
      assert.ok(g.speed <= (g.car.top / 3.6) * 1.11 && g.rpm <= g.car.limit)
      tick(g, 9, { ...drive, gas: 0, brake: 1 })
      assert.equal(g.speed, 0)
      assert.equal(g.gear, 1)
    }
    assert.ok(Math.abs(left.x + right.x) < 1e-5)
  }
})
test('traffic stays local at matching speed and after queues, across all 13 cars and two seeds per car', () => {
  let gap = Infinity,
    samples = 0,
    min = Infinity,
    max = -Infinity
  for (let i = 0; i < 2 * fleet.players.length; i++) {
    const g = game(i % fleet.players.length, 7109 + i)
    // Bypass player damage here to observe the pool over many minutes.
    g.contact = () => false
    for (let j = 0; j < Math.round(160 / step); j++) {
      const period = g.t % 48,
        limit = period < 16 ? 100 : period < 32 ? 32 : 0
      g.tick({
        gas: +(g.speed < limit),
        brake: +(g.speed > limit + 1),
        turn: Math.sin(g.t * 0.71),
        boost: period > 4 && period < 8,
      })
      if (j % 24) continue
      assert.equal(g.rivals.length, 40)
      for (const a of g.rivals) {
        min = Math.min(min, a.z)
        max = Math.max(max, a.z)
        for (const b of g.rivals) {
          if (a === b || Math.abs(a.x - b.x) > 1.9) continue
          samples++
          gap = Math.min(gap, Math.abs(a.z - b.z))
        }
      }
    }
  }
  assert.ok(min >= -160 && max <= 540, JSON.stringify({ min, max }))
  assert.ok(gap > 4.9, 'traffic gap ' + gap)
  console.log('pool', { samples, gap, min, max })
})
test('hard braking cuts boost on the first step even with throttle held', () => {
  const g = game()
  g.rivals = []
  g.speed = 50
  tick(g, 1, { ...drive, boost: true })
  assert.equal(g.boosting, true)
  const remaining = g.boost
  g.tick({ ...drive, brake: 1, boost: true })
  assert.equal(g.boosting, false)
  assert.ok(g.boost >= remaining)
})
