// Run the actual browser physics module and the same collision boxes as the game.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:5281/cars/manifest.json')
  await page.setContent('<!doctype html><base href="/">')
  const results = await page.evaluate(async () => {
    const { Race, tune, occupiedLanes } = await import('/src/race.ts')
    const { collisionWorld } = await import('/src/runtime.ts')
    const f = await fetch('/cars/manifest.json').then((r) => r.json())
    const rows = []
    for (const car of f.players) {
      for (const side of [-1, 1]) {
        const g = new Race(tune(car), f.traffic, 19)
        await collisionWorld(g)
        const [left, right] = [g.rivals[8], g.rivals[16]]
        const lead = g.rivals[side < 0 ? 9 : 17]
        g.rivals = [lead, left, right]
        g.x = -1.9 + 0.51 * side
        g.speed = 74
        Object.assign(lead, { z: 2.6, desired: 23, speed: 23 })
        for (const r of [left, right]) Object.assign(r, { z: -14, speed: 40, desired: 40 })
        let overlaps = 0,
          held = 0,
          gap = Infinity
        for (let n = 0; n < 600; n++) {
          g.tick({ turn: 0, gas: 0, brake: 1, boost: false })
          if (occupiedLanes(g.x, g.yaw, car.width, car.length) === 6) held++
          gap = Math.min(gap, -left.z, -right.z)
          if (g.contact(left) || g.contact(right)) overlaps++
        }
        rows.push({ id: car.id, side, held, gap, hp: g.hp, overlaps, cuts: g.cuts })
      }
    }
    return rows
  })
  mkdirSync('.local/rolling', { recursive: true })
  writeFileSync('.local/rolling/rear.json', JSON.stringify(results, null, 2))
  assert.equal(results.length, 24)
  for (const r of results) {
    assert.equal(r.held, 600, JSON.stringify(r))
    assert.equal(r.hp, 2, JSON.stringify(r))
    assert.equal(r.overlaps, 0, JSON.stringify(r))
    assert.equal(r.cuts, 0)
    assert.ok(r.gap >= 9.49, JSON.stringify(r))
  }
  console.log(
    'Passed',
    results.length,
    'impacts; closest following centre',
    Math.min(...results.map((r) => r.gap)),
  )
} finally {
  await browser.close()
}
