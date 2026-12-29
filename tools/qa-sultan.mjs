// Cold garage round trip. Use the actual controls and renderer on the QA dev server.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
const output = '.local/buildings/step5/car/'
mkdirSync(output, { recursive: true })
const { players } = JSON.parse(readFileSync('public/cars/manifest.json'))
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const errors = [],
    files = [],
    delays = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    const url = new URL(r.url()).pathname
    if (r.status() >= 400) errors.push([r.status(), url])
    if (url.endsWith('.rsbin') || url.endsWith('.wav') || url.endsWith('.glb')) files.push(url)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 140))
  })
  await p.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  const key = (k) => p.keyboard.press(k)
  const shot = async (name) => {
    await p.waitForTimeout(230)
    await p.screenshot({ path: output + name + '.jpg', quality: 97 })
  }
  const ready = async (id) => {
    await p.waitForSelector(id + ',#reason', { timeout: 90000 })
    if (await p.locator('#reason').count()) throw Error(await p.locator('#reason').textContent())
  }
  const select = async (car) => {
    const t = Date.now()
    await key('ArrowRight')
    await ready('#go:enabled')
    await p.waitForFunction((file) => window.vd.view.carFile === file, car.file, { timeout: 7000 })
    delays.push(Date.now() - t)
  }
  await p.goto('http://127.0.0.1:5281/?qa')
  await ready('body[data-screen=home] #home')
  const preloaded = files.filter((url) => url.startsWith('/fleet/')).length
  console.log('Preloaded', preloaded)
  assert.equal(preloaded, players.length + 22)
  await key('Enter')
  await ready('#go:enabled')
  const sultan = players.findIndex((c) => c.id === 'sultan')
  for (const car of players.slice(1, sultan + 1)) await select(car)
  assert.equal(await p.locator('#name').innerText(), 'SULTAN')
  assert.equal(files.filter((url) => /^\/(cars|fleet)\//.test(url)).length, preloaded)
  await shot('garage')
  const drive = async (id) => {
    await p.locator('#go:enabled').click()
    await ready('body[data-screen=race] #hud')
    await p.waitForFunction(() => window.vd.playing, {}, { timeout: 12000 })
    assert.equal(await p.evaluate(() => window.vd.game.car.id), id)
  }
  await drive('sultan')
  await p.keyboard.down('w')
  await shot('chase')
  await p.keyboard.down('Shift')
  await p.waitForFunction(() => window.vd.game.boosting, {}, { timeout: 3500 })
  await shot('nitro')
  await p.keyboard.up('Shift')
  await key('c')
  await shot('hood')
  assert.equal(await p.evaluate(() => window.vd.view.mode), 1)
  await key('c')
  await p.keyboard.up('w')
  await key('Escape')
  const stats = await p.evaluate(() => {
    const { view, game } = window.vd
    return {
      camera: view.mode,
      car: game.car.id,
      kmh: game.speed * 3.6,
      hp: game.hp,
      scene: view.r.stats.scene,
      memory: view.r.stats.memory,
      garage: view.garagePacks.size,
    }
  })
  console.log('First run', stats, delays)
  for (let i = 0; i < 3; i++) assert.ok(files.includes('/sfx/sultan-' + i + '.wav'))
  await p.locator('[data-action=garage]:visible').click()
  await ready('#go:enabled')
  assert.deepEqual(await p.evaluate(() => window.vd.view.stripes.map((l) => [...l.position])), [
    [-4, 2, 1],
    [4, 2, -1],
  ])
  assert.deepEqual(await p.evaluate(() => window.vd.view.terrain.map((row) => row[0].layers)), [9, 9, 9, 9])
  for (const car of [...players.slice(sultan + 1), ...players]) await select(car)
  await select(players[0])
  await drive('r34')
  await shot('again')
  assert.equal(files.filter((url) => /^\/(cars|fleet)\//.test(url)).length, preloaded)
  assert.deepEqual(errors, [])
  console.log('Second run OK. Additional vehicle requests: 0')
  writeFileSync(output + 'drive.json', JSON.stringify({ stats, delays, preloaded, errors }, null, 2))
} finally {
  await b.close()
}
