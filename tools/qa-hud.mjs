import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = '.local/flat/' + (process.env.TURN || 'hud')
mkdirSync(dir, { recursive: true })
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
})
const issues = []
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  p.on('pageerror', (e) => {
    issues.push(e.message)
    console.log('ERR', e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      issues.push(m.text())
      console.log(m.text().slice(0, 200))
    }
  })
  const shot = async (n) => p.screenshot({ path: dir + '/' + n + '.jpg', quality: 96 })
  const click = (a) =>
    p
      .locator('[data-action=' + a + ']:visible')
      .first()
      .click()
  await p.goto('http://127.0.0.1:5281/?qa')
  await p.waitForSelector('#home', { timeout: 120000 })
  await click('options')
  await shot('options')
  const waitForStation = (title) =>
    p.waitForFunction((name) => document.querySelector('#trackTitle').textContent === name, title)
  await p.waitForFunction(() => / · track[1-5]\.mp3$/.test(document.querySelector('#trackTitle').textContent))
  assert.ok(await p.locator('#clearStation').isHidden())
  await click('close')
  await click('garage')
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowLeft')
  await p.locator('#go:enabled').click()
  await p.waitForSelector('#hud', { timeout: 60000 })
  await shot('start')
  assert.equal(
    await p.evaluate(
      () => window.vd.sound.bus.voices().filter((v) => v.file.startsWith('fm') && v.heard).length,
    ),
    0,
  )
  await p.keyboard.down('w')
  await p.waitForFunction(() => window.vd.game.t > 0.15)
  const fm = () =>
    p.evaluate(() => {
      const s = window.vd.sound
      return {
        file: s.radio.title,
        gain: s.radio.gain,
        duration: s.bus.info(s.radio.slot).seconds,
        streamed: s.bus.info(s.radio.slot).streamed,
        level: s.bus.voices().find((v) => v.file === s.radio.slot)?.level,
        heard: s.bus.voices().filter((v) => v.file.startsWith('fm') && v.heard).length,
        problems: s.bus.problems.map((x) => x.message),
      }
    })
  const normal = await fm()
  await p.waitForFunction(() => window.vd.game.wing === 1, null, { timeout: 12000 })
  await shot('gas')
  await p.keyboard.down('Shift')
  await p.waitForTimeout(440)
  const nitro = await fm()
  await shot('nos')
  await p.keyboard.up('Shift')
  await p.keyboard.up('w')
  await p.waitForTimeout(90)
  await shot('release')
  await p.keyboard.press('Escape')
  await p.waitForTimeout(150)
  const pause = await fm()
  await click('options')
  await p.locator('#gauges').check()
  await p.locator('#radioFile').setInputFiles('public/midnight.mp3')
  await waitForStation('midnight.mp3')
  await shot('loaded')
  await click('close')
  await click('close')
  await p.waitForTimeout(220)
  await shot('detail')
  const custom = await fm()
  assert.equal(custom.heard, 1)
  await p.keyboard.press('Escape')
  await p.evaluate(async () => {
    document.querySelector('#overlay').hidden = true
    const { hud, setGauges } = await import('/src/hud.ts')
    const { game: g, view: v } = window.vd
    Object.assign(g, {
      dist: 10290,
      t: 406.03,
      speed: 259 / 3.6,
      gear: 6,
      boost: 99,
      combo: 1,
      remaining: 4,
      score: 4389973,
      rpm: 5540,
      wing: 1,
      boosting: false,
      shake: 0,
      yaw: 0,
      roll: 0,
      pitch: 0,
      x: 0,
    })
    setGauges(false)
    for (let i = 0; i < 12; i++) {
      v.play(g, 1 / 60)
      v.r.render(1 / 60)
      hud(g)
      await new Promise(requestAnimationFrame)
    }
  })
  await shot('reference')
  await p.evaluate(async () => {
    const { hud, setGauges } = await import('/src/hud.ts')
    setGauges(true)
    hud(window.vd.game)
  })
  await shot('reference-extra')
  await p.reload()
  await p.waitForSelector('#home', { timeout: 120000 })
  await click('options')
  await p.waitForFunction(() => document.querySelector('#trackTitle').textContent === 'midnight.mp3', null, {
    timeout: 6000,
  })
  await p.locator('#clearStation').click()
  await p.waitForSelector('#clearStation', { state: 'hidden' })
  await p.waitForFunction(() => / · track[1-5]\.mp3$/.test(document.querySelector('#trackTitle').textContent))
  const report = { normal, nitro, pause, custom, issues }
  assert.ok(normal.duration > 179 && normal.duration < 181)
  assert.ok(normal.streamed)
  console.log(report)
  writeFileSync(dir + '/report.json', JSON.stringify(report, null, 2))
  assert.deepEqual(issues, [])
  assert.equal(normal.heard, 1)
  assert.ok(nitro.gain < normal.gain)
  assert.equal(nitro.heard, 1)
  assert.equal(pause.heard, 0)
  assert.deepEqual(nitro.problems, [])
} finally {
  await b.close()
}
