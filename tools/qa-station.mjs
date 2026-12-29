// npm run dev, then node tools/qa-station.mjs. Real MP3s and the game's audio mixer.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const folder = '.local/clearance/station/'
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = [],
    order = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('http://127.0.0.1:5281/?qa')
  await p.waitForSelector('body[data-screen=home] #home', { timeout: 120000 })
  await p.locator('#home [data-action=options]').click()
  const settings = await p
    .locator('#panel input[type=range]')
    .evaluateAll((nodes) => nodes.map((n) => [n.id, n.valueAsNumber]))
  console.log(settings)
  assert.deepEqual(settings, [
    ['volume', 100],
    ['song', 100],
    ['radioVolume', 100],
  ])
  await p.screenshot({ path: folder + 'defaults.jpg' })
  await p.keyboard.press('Escape')
  async function read(previous = '', menu = false) {
    await p.waitForFunction(
      ([prev, isMenu]) => {
        const { radio, bus } = window.vd.sound
        const playing = bus.voices().filter((v) => v.heard && v.file.startsWith('fm'))
        return (
          playing.length === 1 &&
          playing[0].file !== prev &&
          radio.onAir &&
          !radio.pending &&
          playing[0].file === radio.slot &&
          document.querySelector(isMenu ? '#nowPlaying' : '#onAir.live strong')?.textContent ===
            radio.name.toLocaleUpperCase('en-US')
        )
      },
      [previous, menu],
      { timeout: 20000 },
    )
    const file = await p.evaluate(
      () => window.vd.sound.bus.voices().find((v) => v.heard && v.file.startsWith('fm')).file,
    )
    console.log(menu ? 'Garage' : 'FM', file)
    return file
  }
  const tracks = Array.from({ length: 7 }, (_, i) => 'fm' + (i + 1))
  const menuOrder = [await read('', true)]
  for (let i = 1; i < 7; i++) {
    await p.keyboard.press('n')
    menuOrder.push(await read(menuOrder.at(-1), true))
  }
  assert.deepEqual([...menuOrder].sort(), tracks)
  await p.keyboard.press('Enter')
  await p.waitForSelector('#go:enabled')
  assert.equal(await read('', true), menuOrder.at(-1))
  await p.keyboard.press('n')
  const opener = await read(menuOrder.at(-1), true)
  await p.evaluate(() => {
    const r = window.vd.sound.radio
    window.garageVoice = r.voice
    window.dropped = []
    window.monitor = true
    function sample() {
      if (!window.monitor) return
      if (!r.onAir || r.voice !== window.garageVoice) window.dropped.push(document.body.dataset.screen)
      requestAnimationFrame(sample)
    }
    sample()
  })
  await p.locator('#go:enabled').click({ timeout: 60000 })
  await p.waitForFunction(() => window.vd.playing, null, { timeout: 60000 })
  await p.keyboard.press('Enter')
  async function drive() {
    await p.waitForFunction(() => window.vd.playing && window.vd.game.t > 0.15)
    await p.evaluate(() => {
      window.vd.game.rivals = []
    })
    return read()
  }
  order.push(await drive())
  assert.equal(order[0], opener)
  const dropped = await p.evaluate(() => {
    window.monitor = false
    return window.dropped
  })
  assert.deepEqual(dropped, [])
  console.log('Same voice from garage through loading and launch', opener)
  await p.waitForTimeout(420)
  const shot = async (n) => p.screenshot({ path: folder + n + '.jpg', quality: 93 })
  await shot('air')
  await p.waitForSelector('#onAir', { state: 'hidden', timeout: 12000 })
  for (let i = 1; i < 7; i++) {
    await p.keyboard.press('n')
    order.push(await read(order.at(-1)))
    if (order.at(-1) === 'fm7') {
      await p.waitForTimeout(480)
      await shot('label')
    }
  }
  assert.deepEqual([...order].sort(), tracks)
  const impact = async () => {
    await p.evaluate(() => {
      window.firstVoice = window.vd.sound.radio.voice
      window.vd.game.hp = 0
    })
    await p.waitForSelector('body.impact')
    await p.waitForFunction(() => window.vd.sound.bus.voices().some((v) => v.file === 'wasted' && v.heard))
    assert.ok(await p.evaluate(() => !window.vd.sound.radio.onAir))
  }
  const resumed = async () => {
    await p.waitForFunction(
      () => {
        const { radio, bus } = window.vd.sound
        return (
          radio.onAir &&
          bus.voices().some((v) => v.heard && v.file === radio.slot) &&
          !bus.voices().some((v) => v.heard && v.file === 'wasted')
        )
      },
      null,
      { timeout: 15000 },
    )
    assert.ok(await p.evaluate(() => window.firstVoice === window.vd.sound.radio.voice))
  }
  await impact()
  const t0 = Date.now()
  await p.waitForTimeout(590)
  await shot('impact')
  await p.waitForSelector('#panel .dataRow')
  await p.waitForTimeout(650)
  assert.ok(await p.evaluate(() => !window.vd.sound.radio.onAir))
  await shot('finish')
  await resumed()
  const seconds = (Date.now() - t0) / 1000
  console.log('Natural resume', seconds)
  assert.ok(seconds > 6.9 && seconds < 10)
  await p.locator('#panel [data-action=start]').click()
  assert.equal(await drive(), order.at(-1))
  await impact()
  await p.waitForTimeout(300)
  await p.evaluate(() => {
    window.overlaps = []
    const check = () => {
      const voices = window.vd.sound.bus.voices().filter((v) => v.heard)
      if (voices.some((v) => v.file === 'wasted') && voices.some((v) => v.file.startsWith('fm')))
        window.overlaps.push(performance.now())
      requestAnimationFrame(check)
    }
    check()
  })
  await p.keyboard.press('Enter')
  await p.waitForSelector('body[data-screen=load]')
  await resumed()
  assert.equal(await drive(), order.at(-1))
  await p.keyboard.press('Escape')
  await p.locator('#panel [data-action=garage]').click()
  await p.waitForSelector('#go:enabled')
  assert.equal(await read('', true), order.at(-1))
  await p.keyboard.press('Escape')
  await p.waitForSelector('body[data-screen=home]')
  await resumed()
  assert.equal(await read('', true), order.at(-1))
  await p.keyboard.press('n')
  const next = await read(order.at(-1), true)
  const overlaps = await p.evaluate(() => window.overlaps)
  console.log({ overlaps, errors })
  assert.deepEqual(overlaps, [])
  assert.deepEqual(errors, [])
  writeFileSync(
    folder + 'results.json',
    JSON.stringify({ settings, menuOrder, opener, dropped, order, next, seconds, overlaps, errors }, null, 2),
  )
} finally {
  await browser.close()
}
