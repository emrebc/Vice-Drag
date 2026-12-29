import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race, tune, type Catalog } from '../src/race.ts'
const fleet: Catalog = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
const drive = { turn: 0, gas: 1, brake: 0, boost: false }
test('overrun follows sustained throttle, respects lift, and never fires on an EV', () => {
  for (const p of fleet.players) {
    const g = new Race(tune(p), fleet.traffic)
    g.rivals = []
    const pops: number[] = []
    const nitrous: string[] = []
    g.onEvent = (ev) => {
      if (ev === 'pop') pops.push(g.t)
      if (ev === 'nos' || ev === 'release') nitrous.push(ev)
    }
    for (let n = 0; n < 120 * 7; n++) g.tick({ ...drive, boost: n > 780 })
    for (let n = 0; n < 120; n++) g.tick({ ...drive, gas: 0 })
    assert.deepEqual(nitrous, ['nos', 'release'], p.id)
    if (!g.car.cylinders) assert.equal(pops.length, 0)
    else {
      assert.ok(pops.length >= 2 && pops.length <= 3, p.id)
      assert.ok(pops[1] - pops[0] > 0.14)
    }
    const count = pops.length
    for (let n = 0; n < 220; n++) g.tick({ ...drive, gas: +(n % 12 < 5) })
    assert.equal(pops.length, count)
  }
})
test('all 39 car loops are distinct 48 kHz PCM WAV with a clean join', () => {
  const bank: Buffer[] = []
  for (const p of fleet.players) {
    for (let j = 0; j < 3; j++) {
      const data = readFileSync('public/sfx/' + p.id + '-' + j + '.wav')
      assert.equal(data.readUInt32LE(24), 48000)
      assert.equal(data.readUInt16LE(34), 16)
      assert.ok(data.length > 80000)
      assert.ok(!bank.some((b) => b.equals(data)))
      assert.ok(Math.abs(data.readInt16LE(44) - data.readInt16LE(data.length - 2)) < 8192)
      bank.push(data)
    }
  }
  assert.equal(bank.length, fleet.players.length * 3)
})
test('a four-car rolling block separates by speed and keeps the full group on the road', () => {
  const g = new Race(tune(fleet.players[0]), fleet.traffic, 24)
  g.rivals = g.rivals.filter((_, i) => i % 8 === 0).slice(0, 4)
  for (const a of g.rivals) Object.assign(a, { speed: 30, desired: 30, z: 90 })
  g.speed = 43
  g.contact = () => false
  for (let i = 0; i < 120 * 3; i++) g.tick({ ...drive, gas: 0 })
  const positions = g.rivals.map((a) => a.z)
  assert.ok(Math.max(...positions) - Math.min(...positions) > 14)
  assert.equal(g.rivals.length, 4)
})
