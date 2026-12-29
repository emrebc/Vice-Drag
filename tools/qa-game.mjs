// Whole-game black-box production run, followed by touch and RaySynapse diagnostics.
// No score injection or alteration of the car, real input and live rendering.
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const prod = process.env.URL || 'http://127.0.0.1:4281/'
const dev = process.env.DEV || 'http://127.0.0.1:5281/?qa'
const folder = '.local/qa-game/' + (process.env.ROUND || 'first')
mkdirSync(folder, { recursive: true })
const report = { console: [], failed: [], diagnostics: [] }
const save = () => writeFileSync(folder + '/journey.json', JSON.stringify(report, null, 2))
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const since = Date.now()
async function visit(url, touch = false) {
  const p = await b.newPage(
    touch
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1366, height: 768 } },
  )
  p.setDefaultTimeout(48000)
  p.on('pageerror', (e) => report.console.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') report.console.push(m.text().slice(0, 210))
  })
  p.on('response', (r) => {
    if (r.status() >= 400) report.failed.push([r.url(), r.status()])
  })
  await p.goto(url)
  await p.waitForSelector('#home', { timeout: 120000 })
  const el = (q) => p.locator(q).first(),
    click = (a) => el('[data-action=' + a + ']:visible')[touch ? 'tap' : 'click'](),
    key = (k) => p.keyboard.press(k),
    txt = (q) => el(q).innerText()
  const wait = (ms) => p.waitForTimeout(ms)
  async function capture(name) {
    report[name] = await p.evaluate(() => ({
      screen: document.body.dataset.screen,
      car: document.querySelector('#name').textContent,
      score: document.querySelector('#score').textContent,
      speed: document.querySelector('#speed').textContent,
      km: document.querySelector('#distance span').textContent,
      lives: document.querySelector('#hp').dataset.state,
    }))
    console.log(Date.now() - since, name, JSON.stringify(report[name]))
    if (touch)
      report.diagnostics.push(
        await p.evaluate((name) => {
          const v = window.vd
          if (!v || !v.sound.bus) return { name }
          const bus = v.sound.bus,
            st = bus.state
          return {
            name,
            mute: v.sound.muted,
            status: st.status,
            heard: st.heard,
            gaps: st.gaps,
            voices: bus
              .voices()
              .filter((a) => a.heard)
              .map((a) => [a.file, Number(a.level.toFixed(1))]),
            problems: bus.problems.length,
            mode: v.view.mode,
            gas: v.game?.gas,
            x: v.game?.x,
          }
        }, name),
      )
    await p.screenshot({ path: folder + '/' + name + '.jpg', quality: 92 })
    save()
  }
  return {
    p,
    el,
    click,
    key,
    txt,
    wait,
    capture,
    go: () => el('#go:enabled').waitFor(),
    road: () => el('#hud').waitFor(),
  }
}
async function desktop() {
  const { p, el, click, key, txt, wait, capture, go, road } = await visit(prod)
  await wait(1100)
  await capture('home')
  assert.equal(await p.evaluate(() => !!window.vd), false)
  await click('options')
  await key('Tab')
  report.tabInside = await p.evaluate(() => !!document.activeElement.closest('#panel'))
  const cams = await p.locator('#cam option').allTextContents()
  assert.equal(cams.length, 2)
  await el('#motion').uncheck()
  await key('Escape')
  await click('help')
  await capture('help')
  await key('Escape')
  await wait(120)
  let start = Date.now()
  await key('Enter')
  await go()
  report.coldGarage = Date.now() - start
  await capture('initial')
  await key('ArrowRight')
  await key('ArrowRight')
  await key('ArrowLeft')
  await go()
  assert.ok((await txt('#name')).includes('R35'))
  await p.mouse.move(880, 327)
  await p.mouse.down()
  await p.mouse.move(1040, 330, { steps: 5 })
  await p.mouse.up()
  await capture('selected')
  start = Date.now()
  await key('Enter')
  await wait(450)
  await capture('loading')
  await road()
  report.coldRoad = Date.now() - start
  await capture('ready')
  await p.keyboard.down('w')
  await p.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 145)
  await capture('accelerate')
  await key('c')
  await wait(450)
  await capture('hood')
  await key('c')
  await p.keyboard.down('Shift')
  await p.keyboard.down('a')
  await wait(200)
  await p.keyboard.up('a')
  await wait(1200)
  await p.keyboard.up('Shift')
  await capture('traffic')
  await p.keyboard.down('d')
  await wait(310)
  await p.keyboard.up('d')
  await wait(480)
  await key('p')
  await p.keyboard.up('w')
  await wait(180)
  await capture('paused')
  await click('options')
  assert.equal(await el('#cam').inputValue(), '0')
  assert.equal(await el('#motion').isChecked(), false)
  await el('#quality').selectOption('medium')
  await key('Escape')
  await key('p')
  await p.keyboard.down('w')
  await wait(1100)
  await capture('continue')
  for (let j = 0; j < 26 && !(await el('#panel .dataRow').isVisible()); j++) {
    const direction = ['a', 'd', 'd', 'a'][j % 4]
    await p.keyboard.down(direction)
    await wait(j === 0 ? 420 : 388)
    await p.keyboard.up(direction)
    await wait(615)
  }
  await p.keyboard.up('w')
  if (await el('body.impact').isVisible()) await el('#panel .dataRow').waitFor()
  if (await el('#panel .dataRow').isVisible()) {
    await capture('finished')
    report.finalRows = await p.locator('.dataRow').allTextContents()
    await click('start')
    await road()
    await wait(250)
    await capture('retry')
    assert.equal(report.retry.score, '0')
    assert.equal(report.retry.lives, '3')
    await key('Escape')
  } else await key('Escape')
  await click('garage')
  await go()
  await key('ArrowRight')
  await go()
  await capture('again')
  assert.match(report.again.car, /SUPRA/)
  await click('start')
  await road()
  await key('Enter')
  await p.waitForSelector('#opening', { state: 'hidden' })
  await p.keyboard.down('ArrowUp')
  await wait(3600)
  await p.keyboard.up('ArrowUp')
  await capture('second')
  await key('Escape')
  await click('home')
  report.best = await txt('#best')
  await p.reload()
  await p.waitForSelector('#home', { timeout: 120000 })
  await wait(1100)
  await capture('saved')
  assert.equal(await txt('#best'), report.best)
  await click('options')
  assert.equal(await el('#quality').inputValue(), 'medium')
  assert.ok(report.tabInside)
  await p.close()
}
async function mobile() {
  const { p, el, click, wait, capture, go, road } = await visit(dev, true)
  await wait(1000)
  await capture('phone')
  await click('help')
  await wait(425)
  await capture('phoneHelp')
  await click('close')
  await click('garage')
  await go()
  await capture('phoneGarage')
  await click('start')
  await road()
  await wait(900)
  await capture('phoneIntro')
  await click('skip')
  await p.waitForSelector('#touch button:visible')
  await capture('portrait')
  const cdp = await p.context().newCDPSession(p)
  const point = async (key, id) => {
    const box = await el('[data-drive=' + key + ']').boundingBox()
    return { id, x: box.x + 0.5 * box.width, y: box.y + 0.5 * box.height }
  }
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  let gas = await point('gas', 1)
  await touch('touchStart', [gas])
  await p.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 145)
  await touch('touchStart', [gas, await point('right', 2)])
  await wait(230)
  await capture('fingers')
  await touch('touchEnd', [])
  await click('camera')
  await p.setViewportSize({ width: 844, height: 390 })
  await wait(360)
  await capture('landscape')
  await click('pause')
  await wait(400)
  await capture('phonePause')
  await click('options')
  await el('#audible').uncheck()
  await click('close')
  await click('close')
  await wait(450)
  await capture('silent')
  await click('pause')
  await click('options')
  await el('#audible').check()
  await click('close')
  await click('close')
  await wait(510)
  await capture('restored')
  const d = Object.fromEntries(report.diagnostics.map((x) => [x.name, x]))
  assert.equal(d.landscape.mode, 1)
  assert.equal(d.fingers.mode, 0)
  assert.ok(d.fingers.x > 0 && d.fingers.gas > 0.9)
  assert.ok(d.phoneGarage.voices.filter(([file]) => /^fm[1-7]$/.test(file)).length === 1)
  assert.equal(d.phonePause.heard, 0)
  assert.ok(d.silent.mute && d.silent.heard === 0)
  assert.ok(!d.restored.mute && d.restored.heard > 0)
  assert.ok(report.diagnostics.every((r) => r.problems === 0))
  await p.close()
}
async function focus() {
  const { p, el, click, key, wait } = await visit(prod)
  await wait(700)
  await click('options')
  for (let i = 0; i < 13; i++) {
    await key('Tab')
    assert.ok(await p.evaluate(() => !!document.activeElement.closest('#panel')))
  }
  await key('Escape')
  await click('help')
  await key('Escape')
  await key('Enter')
  await el('#garage').waitFor({ timeout: 2400 })
  console.log('TAB + ESC / Enter OK')
  await p.close()
}
try {
  if (process.env.ONLY === 'focus') await focus()
  else {
    if (process.env.ONLY !== 'mobile') await desktop()
    if (process.env.ONLY !== 'desktop') await mobile()
  }
  assert.deepEqual(report.failed, [])
  console.log('COMPLETED', report.tabInside, report.console)
} catch (e) {
  console.log(e)
  process.exitCode = 1
} finally {
  save()
  await b.close()
}
