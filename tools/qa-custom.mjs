import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
const dir = '.local/cheetah/' + (process.env.TURN || 'fleet') + '/'
mkdirSync(dir, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5356, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 400))
  })
  await p.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  const shot = async (name) => p.screenshot({ path: dir + name + '.jpg', quality: 96 })
  const go = () => p.locator('#go:enabled').click()
  const pick = async (kind, n) => {
    await p.locator('[data-action=' + kind + '][data-id="' + n + '"]').click()
    await p.waitForFunction(
      ([kind, n]) =>
        document.querySelector('[data-action=' + kind + '][aria-pressed=true]').dataset.id === String(n),
      [kind, n],
    )
  }
  const garage = async () => {
    await p.waitForSelector('#home', { timeout: 100000 })
    await p.keyboard.press('Enter')
    await p.waitForSelector('#go:enabled')
  }
  const inspect = () =>
    p.evaluate(async () => {
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
      const v = window.vd.view
      const rect = (s) => document.querySelector(s).getBoundingClientRect()
      return {
        id: v.selected.id,
        base: v.driver.model.material('paint').base,
        lights: v.pool.visible,
        draws: v.r.stats.scene.draws,
        gap: Math.round(rect('#customize').top - rect('#data').bottom),
        car: document.querySelector('#dots .active').dataset.id,
        neon: document.querySelector('#neonOptions [aria-pressed=true]').dataset.id,
        paint: document.querySelector('#paintOptions [aria-pressed=true]').dataset.id,
      }
    })
  await p.goto(server.resolvedUrls.local[0] + '?qa')
  await garage()
  const cars = await p.evaluate(async () => {
    await Promise.all(Array.from(document.querySelectorAll('#dots img'), (i) => i.decode()))
    return (await (await fetch('cars/manifest.json')).json()).players
  })
  assert.deepEqual(
    await p.evaluate(() =>
      ['#dots', '#paintOptions', '#neonOptions'].map((s) => document.querySelector(s).children.length),
    ),
    [15, 16, 8],
  )
  const result = []
  for (const [i, car] of cars.entries()) {
    await pick('choose', i)
    await p.waitForSelector('#go:enabled')
    const initial = await inspect()
    assert.equal(initial.id, car.id)
    assert.equal(initial.paint, '0')
    assert.equal(initial.lights, false)
    assert.ok(initial.gap >= 0, 'Stats overlap ' + car.id)
    const choice = ((i + 4) % 15) + 1
    await pick('paint', choice)
    await pick('neon', (i % 7) + 1)
    const active = await inspect()
    assert.notDeepEqual(active.base, initial.base)
    assert.equal(active.lights, true)
    await shot(car.id)
    await pick('paint', 0)
    await pick('neon', 0)
    const restored = await inspect()
    assert.deepEqual(restored.base, initial.base)
    assert.equal(restored.lights, false)
    if (i === 0 || i === 14) {
      await pick('neon', i ? 4 : 2)
      if (!i) await pick('paint', 10)
    }
    result.push({ id: car.id, gap: initial.gap, before: initial.draws, after: active.draws })
    console.log(car.id, initial.gap, initial.draws, active.draws)
  }
  writeFileSync(dir + 'checks.json', JSON.stringify(result, null, 2))
  await p.reload()
  await garage()
  const last = await inspect()
  assert.deepEqual([last.id, last.paint, last.neon, last.lights], ['cheetah', '0', '4', true])
  await p.keyboard.press('ArrowRight')
  await p.waitForSelector('#go:enabled')
  const first = await inspect()
  assert.deepEqual([first.id, first.paint, first.neon, first.lights], ['r34', '10', '2', true])
  await p.keyboard.press('ArrowLeft')
  await p.waitForSelector('#go:enabled')
  await go()
  await p.waitForSelector('#opening', { timeout: 60000 })
  await p.waitForTimeout(400)
  await p.keyboard.press('Escape')
  const paused = await p.evaluate(() => window.vd.game.travel)
  await p.waitForTimeout(320)
  assert.equal(await p.evaluate(() => window.vd.game.travel), paused)
  await p.keyboard.press('Escape')
  await p.keyboard.press('Enter')
  await p.waitForFunction(() => window.vd.game.t > 0)
  assert.ok(
    await p.evaluate(
      () =>
        !document.body.classList.contains('opening') &&
        window.vd.game.warmTime < 3 &&
        window.vd.view.pool.visible,
    ),
  )
  console.log('reload, pause, resume and skip OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
