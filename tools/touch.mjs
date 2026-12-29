import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const folder = '.local/touch/'
mkdirSync(folder, { recursive: true })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const errors = []
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 226))
  })
  p.on('pageerror', (e) => errors.push(e.message))
  const shot = (name) => p.screenshot({ path: folder + name + '.jpg', quality: 91 })
  await p.goto('http://127.0.0.1:5281/?qa')
  await p.waitForSelector('#home', { timeout: 120000 })
  await p.waitForTimeout(1100)
  await shot('home')
  await p.locator('[data-action=garage]').tap()
  await p.waitForSelector('#go:enabled', { timeout: 48000 })
  await p.waitForTimeout(430)
  await shot('garage')
  await p.locator('#go').tap()
  await p.waitForSelector('#hud', { timeout: 47000 })
  await p.waitForTimeout(500)
  await shot('standing')
  await p.setViewportSize({ width: 844, height: 390 })
  await p.waitForTimeout(280)
  const finger = async (target, id) => {
    const b = await p.locator('[data-drive=' + target + ']').boundingBox()
    return { id, x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }
  const a = await finger('gas', 1),
    s = await finger('right', 2)
  const cdp = await p.context().newCDPSession(p)
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  await touch('touchStart', [a])
  await p.waitForFunction(() => window.vd.game.t > 0 && window.vd.game.gas > 0.9)
  await touch('touchStart', [a, s])
  await p.waitForTimeout(220)
  await shot('drive')
  console.log(
    await p.evaluate(() => [
      window.vd.game.speed,
      window.vd.game.x,
      window.vd.game.gas,
      window.vd.game.steer,
    ]),
  )
  assert.ok(await p.evaluate(() => window.vd.game.x > 0 && window.vd.game.gas > 0.9))
  await touch('touchEnd', [])
  await p.locator('[data-action=camera]').tap()
  assert.equal(await p.evaluate(() => window.vd.view.mode), 1)
  await shot('hood')
  await p.locator('[data-action=pause]').tap()
  await p.waitForSelector('#panel .primary')
  console.log(errors)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
