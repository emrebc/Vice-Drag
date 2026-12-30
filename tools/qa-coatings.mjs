import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
const dir = '.local/lacquer/' + (process.env.TURN || 'ui') + '/'
mkdirSync(dir, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5360, watch: null },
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
  p.setDefaultTimeout(70000)
  const key = (k) => p.keyboard.press(k)
  const snap = async (name) => {
    await p.evaluate(async () => {
      for (let i = 0; i < 7; i++) await new Promise(requestAnimationFrame)
    })
    await p.screenshot({ path: dir + name + '.jpg', quality: 95 })
  }
  const btn = (act, n) =>
    p.locator('[data-action="' + act + '"]' + (n == null ? '' : '[data-id="' + n + '"]'))
  const garage = async () => {
    await p.waitForSelector('#home')
    await key('Enter')
    await p.waitForSelector('#go:enabled')
  }
  const choose = async (id) => {
    await btn('choose', id).click()
    await p.waitForSelector('#go:enabled')
  }
  const active = () => p.locator('#coatTypes [aria-pressed=true]').getAttribute('data-id')
  const url = process.argv[2] || server.resolvedUrls.local[0] + '?qa'
  await p.goto(url)
  await garage()
  await snap('garage')
  for (const [w, h] of [
    [844, 390],
    [390, 844],
    [1024, 800],
    [1440, 810],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    await snap('garage' + w)
    const layout = await p.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect()
      const a = rect('#finishPanel'),
        b = rect('#customize')
      return { gap: Math.max(a.left - b.right, b.top - a.bottom), strip: rect('#change').top - a.bottom }
    })
    console.log(w, layout)
    assert.ok(layout.gap >= 0 && layout.strip >= 0)
  }
  for (let n = 0; n < 5; n++) {
    await btn('coating', n).click()
    assert.equal(await active(), String(n))
    await snap('style' + n)
  }
  await btn('coating', 2).click()
  await btn('paint', 11).click()
  await btn('neon', 1).click()
  assert.equal(await p.locator('#compare, #compareStatus').count(), 0)
  const cars = await p.evaluate(async () =>
    (await (await fetch('./cars/manifest.json')).json()).players.map((c) => c.id),
  )
  for (let i = 1; i < cars.length; i++) {
    await choose(i)
    assert.ok(await p.locator('#finishPanel').isVisible())
    assert.equal(await active(), '0')
    for (let n = 0; n < 5; n++) {
      await btn('coating', n).click()
      assert.equal(await active(), String(n))
    }
    await btn('coating', i % 5).click()
    await snap(cars[i])
    console.log(cars[i], '5 finishes OK')
  }
  await choose(0)
  assert.equal(await active(), '2')
  await p.reload()
  await garage()
  for (const i of [0, 1, 6, 12, 14, 0]) {
    await choose(i)
    assert.equal(await active(), String(i === 0 ? 2 : i % 5))
  }
  await p.locator('#go').click()
  await p.waitForSelector('#hud')
  if (await p.locator('#opening').isVisible()) await key('Enter')
  await key('c')
  await snap('race')
  await key('Escape')
  await p.locator('#panel [data-action=options]').click()
  assert.equal(await p.locator('[data-layer]').count(), 0)
  await snap('options')
  await key('Escape')
  await p.locator('#panel [data-action=close].primary').click()
  console.log(cars.length, 'cars, saved finishes, camera and settings passed.')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
