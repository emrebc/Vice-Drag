import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
const folder = '.local/qa-mechanics/'
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const page = await browser.newPage({ viewport: { width: 1250, height: 704 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 300))
})
const wait = (fn) => page.waitForFunction(fn, undefined, { timeout: 40000 })
const action = (name) =>
  page
    .locator('[data-action=' + name + ']:visible')
    .first()
    .click()
const shot = (name) => page.screenshot({ path: folder + name + '.jpg', quality: 85 })
const results = {}
const stage = (n, data) => {
  console.log(n, JSON.stringify(data))
  results[n] = data
}
try {
  await page.goto(process.env.URL ?? 'http://127.0.0.1:5281/?qa')
  await page.waitForSelector('#home', { timeout: 120000 })
  await wait(() => window.vd)
  await action('garage')
  await page.locator('#go:enabled').click({ timeout: 60000 })
  await wait(() => window.vd.playing)
  await page.keyboard.down('w')
  await wait(() => window.vd.game.t > 0 && window.vd.game.gas > 0.9)
  await page.keyboard.down('Shift')
  await wait(() => window.vd.game.boosting)
  await page.keyboard.up('Shift')
  await page.keyboard.down('a')
  await wait(() => window.vd.game.x < -0.5)
  await page.keyboard.up('a')
  const left = await page.evaluate(() => window.vd.game.x)
  await page.keyboard.down('ArrowRight')
  await wait(() => window.vd.game.vx > 2)
  await page.keyboard.up('ArrowRight')
  await page.keyboard.up('w')
  const start = await page.evaluate(() => window.vd.game.speed)
  await page.keyboard.down('Space')
  await wait(() => window.vd.game.brake > 0.95)
  await page.keyboard.up('Space')
  const end = await page.evaluate(() => window.vd.game.speed)
  assert.ok(end < start)
  stage('controls', { left, start, end })
  const cameras = []
  for (let j = 0; j < 3; j++) {
    cameras.push(await page.evaluate(() => window.vd.view.mode))
    await page.keyboard.press('c')
  }
  assert.deepEqual(cameras, [0, 1, 0])
  stage('cameras', cameras)
  await page.keyboard.press('Escape')
  await wait(() => !window.vd.playing)
  const frozen = await page.evaluate(() => window.vd.game.dist)
  await page.waitForTimeout(550)
  assert.equal(await page.evaluate(() => window.vd.game.dist), frozen)
  await action('close')
  await wait(() => window.vd.game.gas < 0.01 && window.vd.game.brake < 0.01 && window.vd.game.dist > 0)
  stage('pause', { frozen, resumed: await page.evaluate(() => window.vd.playing) })
  const geometry = await page.evaluate(() => {
    const g = window.vd.game
    const a = g.rivals[16],
      body = g.cars[a.model]
    const x = (g.car.width + body.width) / 2 - 0.11
    const z = (g.car.length + body.length) / 2 - 0.26
    const checks = []
    for (const [dx, dz] of [
      [0, 0],
      [x - 0.05, 0],
      [x + 0.05, 0],
      [0, z - 0.05],
      [0, z + 0.05],
    ]) {
      checks.push(g.contact({ ...a, x: g.x + dx, z: dz, yaw: g.yaw }))
    }
    return checks
  })
  assert.deepEqual(geometry, [true, true, false, true, false])
  stage('physics', geometry)
  await page.evaluate(() => {
    const g = window.vd.game
    const a = g.rivals.find((a) => a.lane === 2 && !a.change)
    g.rivals.forEach((b, i) => (b.z = 128 + i * 8))
    g.x = 2.51
    g.vx = 0
    g.steer = 0
    g.yaw = 0
    g.speed = 49
    a.scored = false
    a.minGap = 99
    a.z = 6
    a.speed = 24
  })
  await wait(() => window.vd.game.score > 0)
  const earned = await page.evaluate(() => window.vd.game.score)
  stage('nearby', earned)
  await shot('nearby')
  for (let n = 2; n >= 0; n--) {
    await page.evaluate(() => {
      const g = window.vd.game
      const a = g.rivals.find((a) => a.lane === 2 && !a.change)
      g.shield = 0
      g.speed = 50
      g.x = 0
      g.vx = 0
      a.z = 3
    })
    await page.waitForFunction((n) => window.vd.game.hp === n, n, { timeout: 3500 })
  }
  await page.waitForSelector('#panel .dataRow')
  await shot('over')
  stage('over', await page.locator('#panel').innerText())
  await action('start')
  await wait(() => window.vd.playing)
  const reset = await page.evaluate(() => {
    const g = window.vd.game
    return [g.hp, g.cuts, g.combo, g.score, g.dist, g.speed, g.gear, g.shield, g.rivals.length]
  })
  const [health, cuts, combo, score, dist, speed, gear, shield, traffic] = reset
  assert.deepEqual([health, cuts, combo, score, dist, shield, traffic], [3, 0, 0, 0, 0, 0, 40])
  assert.ok(speed > 20 && speed <= 40 && gear > 1)
  stage('restart', reset)
  await page.keyboard.press('Escape')
  await action('home')
  await page.reload()
  await page.waitForSelector('#home', { timeout: 120000 })
  await wait(() => window.vd)
  const best = await page.locator('#best').textContent()
  assert.equal(Number(best.replaceAll('.', '')), earned)
  stage('record', best)
  assert.deepEqual(errors, [])
} catch (e) {
  await shot('error')
  console.log(errors, await page.locator('body').innerText())
  throw e
} finally {
  writeFileSync(folder + 'live.json', JSON.stringify({ results, errors }, null, 2))
  await browser.close()
}
