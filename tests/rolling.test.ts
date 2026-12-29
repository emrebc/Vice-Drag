import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race, tune, occupiedLanes, step, type Catalog } from '../src/race.ts'
const fleet: Catalog = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
const idle = { turn: 0, gas: 0, brake: 0, boost: false }
const laneX = (lane: number) => (lane - 2) * 3.8
test('all 15 models start at traffic speed with moving wheels and no pre-race credit', () => {
  for (const p of fleet.players)
    for (let seed = 0; seed < 12; seed++) {
      const g = new Race(tune(p), fleet.traffic, seed)
      const initial = g.rivals.map((a) => a.speed).sort((a, b) => a - b)
      g.rollingStart()
      assert.equal(g.speed, initial[20])
      assert.ok(g.rpm > 0 && g.rpm <= g.car.limit)
      assert.equal(g.gear === 1, !g.car.cylinders)
      for (let i = 0; i < 270; i++) g.pace()
      assert.ok(Math.abs(g.travel - g.speed * 2.25) < 0.001)
      assert.deepEqual([g.t, g.dist, g.score, g.cuts, g.hp], [0, 0, 0, 0, 3])
      assert.ok(g.rivals.filter((a) => a.lane === 2 && a.z > 0).every((a) => a.z > 40))
      const z = g.travel
      g.tick({ ...idle, gas: 1 })
      assert.ok(g.travel > z && g.dist > 0 && g.dist < 0.5)
      assert.equal(g.shift, 0)
    }
})
test('the full projected body reserves every touched lane, through yaw and on each shoulder', () => {
  for (const p of fleet.players) {
    for (let i = 0; i < 5; i++) assert.equal(occupiedLanes(laneX(i), 0, p.width, p.length), 1 << i)
    for (let i = 0; i < 4; i++)
      for (const d of [-0.82, 0, 0.82])
        assert.equal(occupiedLanes(laneX(i) + 1.9 + d, 0, p.width, p.length), 3 << i)
    assert.equal(occupiedLanes(-0.8, 0.19, p.width, p.length), 6)
    assert.equal(occupiedLanes(10, 0, p.width, p.length), 16)
  }
})
test('a stationary driver blocks both rear queues even off-centre, adjacent lanes keep passing', () => {
  for (const p of fleet.players)
    for (let lane = 0; lane < 4; lane++)
      for (const offset of [-0.77, 0, 0.77]) {
        const g = new Race(tune(p), fleet.traffic, 101)
        g.x = laneX(lane) + 1.9 + offset
        const pair = [g.rivals[lane * 8], g.rivals[(lane + 1) * 8]]
        const free = g.rivals[((lane + 2) % 5) * 8]
        g.rivals = [...pair, free]
        for (const a of g.rivals) Object.assign(a, { z: -26, desired: 40, speed: 40 })
        for (let i = 0; i < 600; i++) {
          g.tick(idle)
          for (const a of pair) assert.ok(a.z <= -9.49, p.id + ' ' + lane + ' ' + a.z)
        }
        assert.ok(free.z > 0)
        assert.equal(g.hp, 3)
        assert.equal(g.score, 0)
        g.x = laneX(lane + 1)
        for (let i = 0; i < 520; i++) g.tick(idle)
        assert.ok(pair[0].z > 0 && pair[1].z < -9.49)
      }
})
test('a collision plus sudden braking cannot let a following or merging car run through the player', () => {
  for (const car of fleet.players)
    for (const order of [false, true]) {
      const g = new Race(tune(car), fleet.traffic, 22)
      const [lead, back, merge] = [g.rivals[16], g.rivals[17], g.rivals[8]]
      Object.assign(lead, { z: 4, speed: 24, desired: 24 })
      Object.assign(back, { z: -14, speed: 40, desired: 40 })
      Object.assign(merge, { z: -31, speed: 40, desired: 40, from: 2, lane: 1, change: 0.9 })
      g.rivals = order ? [back, merge, lead] : [lead, back, merge]
      g.speed = 75
      g.tick(idle)
      assert.equal(g.hp, 2)
      for (let j = 0; j < 360; j++) {
        g.tick({ ...idle, brake: 1 })
        assert.ok(back.z < -9.49)
        if (merge.change > 0) assert.ok(merge.z < -9.49)
      }
      assert.equal(g.hp, 2)
      assert.equal(g.cuts, 0)
    }
})
test('one Scania and two each of the Sprinter and Ranger remain in the rolling pool', () => {
  const g = new Race(tune(fleet.players[0]), fleet.traffic, 1043)
  const group = (name: string) => g.rivals.filter((r) => g.cars[r.model].id === name)
  for (let i = 0; i < 60; i++) {
    assert.equal(g.rivals.length, 40)
    assert.equal(group('scania').length, 1)
    assert.equal(group('sprinter').length, 2)
    assert.equal(group('ranger').length, 2)
    assert.ok(group('scania').every((a) => a.lane >= 3 && a.from >= 3))
    assert.ok(group('sprinter').every((a) => a.lane >= 2 && a.from >= 2))
    for (let k = 0; k < 120; k++) g.tick({ ...idle, gas: 1 })
  }
})

test('M3 GTR exposes a continuous shift phase for each shift under load and braking', () => {
  const g = new Race(tune(fleet.players.find((p) => p.id === 'm3gtr')!), fleet.traffic)
  g.rivals.length = 0
  const gears: number[] = []
  let previous = 0
  for (let i = 0; i < 120 * 21; i++) {
    const gear = g.gear,
      braking = i >= 12 * 120 && i < 14.5 * 120
    g.tick({ ...idle, gas: +!braking, brake: +(braking && i >= 12.5 * 120) })
    const phase = g.shiftPhase
    assert.ok(phase >= 0 && phase < 1)
    if (g.gear !== gear) {
      gears.push(g.gear)
      assert.equal(phase, 0)
    } else if (g.shift > 0) assert.ok(phase > previous)
    else assert.equal(phase, 0)
    previous = phase
  }
  assert.deepEqual(gears, [2, 3, 4, 5, 6, 5, 4, 5, 6])
})
