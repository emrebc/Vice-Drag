import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const width = Number(process.env.WIDTH || 1440),
  height = Number(process.env.HEIGHT || 810)
const where = process.env.DIR || 'shots'
await mkdir(where, { recursive: true })
const p = await b.newPage({ viewport: { width, height }, hasTouch: !!process.env.TOUCH })
const q = async (name) => {
  console.log(name)
  await p.screenshot({ path: where + '/' + name + '.jpg', quality: 95 })
}
const issues = []
p.on('pageerror', (e) => issues.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') issues.push(m.text().slice(0, 150))
})
p.on('console', (m) => console.log(m.text().slice(0, 380)))
p.on('requestfailed', (req) => console.log(req.url(), req.failure()))
p.on('response', (res) => {
  if (res.status() >= 400) console.log(res.status(), res.url())
})
const click = async (a) =>
  p
    .locator('[data-action=' + a + ']:visible')
    .first()
    .click()
try {
  await p.goto(process.env.URL || 'http://127.0.0.1:5281/?qa')
  await p.waitForSelector('#home', { timeout: 120000 })
  await p.waitForTimeout(1250)
  await q('home')
  await click('options')
  await q('options')
  const blur = p.locator('#speedBlur')
  const initialBlur = await blur.isChecked()
  await blur.setChecked(!initialBlur)
  await click('close')
  await p.reload()
  await p.waitForSelector('#home', { timeout: 120000 })
  await click('options')
  assert.equal(await blur.isChecked(), !initialBlur)
  await blur.setChecked(initialBlur)
  await click('close')
  await click('garage')
  await p.waitForSelector('#go:enabled', { timeout: 36000 })
  await p.waitForTimeout(600)
  await q('garage')
  if (process.env.CARS) {
    for (let i = 1; i <= 12; i++) {
      await click('next')
      await p.waitForSelector('#go:enabled')
      await p.waitForTimeout(180)
      await q('garage-' + i)
    }
  }
  await click('start')
  await p.waitForTimeout(450)
  await q('loading')
  await p.waitForSelector('#hud', { timeout: 40000 })
  await p.waitForTimeout(1100)
  await q('countdown')
  await p.keyboard.down('w')
  await p.waitForTimeout(2170)
  await q('race')
  await p.waitForTimeout(3500)
  await q('bay')
  const speed = Number(await p.locator('#speed').textContent())
  console.log('Road speed', speed)
  assert.ok(speed > 10)
  await p.keyboard.press('c')
  await p.waitForTimeout(140)
  await q('hood')
  await p.keyboard.press('c')
  await p.keyboard.down('a')
  await p.waitForTimeout(380)
  await p.keyboard.up('a')
  await p.waitForTimeout(1300)
  await q('bridge')
  await p.keyboard.down('Shift')
  await p.waitForTimeout(950)
  await p.keyboard.up('Shift')
  await q('accel')
  await p.waitForTimeout(1700)
  await q('cruise')
  await p.keyboard.up('w')
  console.log(
    await p.evaluate(() => {
      if (!window.vd) return false
      const { game: g, view: v } = window.vd
      return {
        speed: g.speed * 3.6,
        d: g.dist,
        hp: g.hp,
        cuts: g.cuts,
        score: g.score,
        audio: window.vd.sound.bus?.state.status,
        problems: window.vd.sound.bus?.problems,
        stats: v.r.stats.scene,
        ssr: v.r.stats.reflections,
        aa: v.r.stats.temporal,
      }
    }),
  )
  await p.keyboard.press('Escape')
  await p.waitForTimeout(240)
  await q('pause')
  if (await p.locator('[data-action=close]:visible').count()) await click('close')
  if (await p.evaluate(() => !!window.vd)) {
    await p.waitForTimeout(300)
    await p.evaluate(() => {
      const g = window.vd.game
      g.hp = 1
      g.speed = 51
      g.shield = 0
      g.x = 0
      const a = g.rivals.find((car) => car.lane === 2 && !car.change)
      a.z = 4
      a.scored = false
    })
    await p.waitForTimeout(360)
    await p.waitForSelector('#panel .dataRow')
    await q('over')
    await click('start')
    await p.waitForSelector('#hud')
    await p.waitForTimeout(680)
    await p.keyboard.press('Escape')
    await click('garage')
    await p.waitForSelector('#go:enabled')
    await click('home')
    await p.waitForTimeout(900)
    await q('record')
  }
  assert.deepEqual(issues, [])
} catch (e) {
  console.log('FAIL', e.message)
  console.log((await p.locator('body').innerText()).slice(-450))
  await q('error')
  process.exitCode = 1
} finally {
  await b.close()
}
