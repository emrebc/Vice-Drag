// npm run dev, then node tools/qa-station.mjs. Real MP3s and the game's audio mixer.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const folder = '.local/bypass/station/'
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = [],
    order = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('http://127.0.0.1:5281/?qa')
  await p.waitForSelector('body[data-screen=home] #home', { timeout: 120000 })
  await p.keyboard.press('Alt')
  async function read(previous = '') {
    await p.waitForFunction(
      (prev) => {
        const { radio, bus } = window.vd.sound
        return (
          radio.slot !== prev &&
          !!radio.voice &&
          !radio.pending &&
          bus.voices().some((v) => v.file === radio.slot && v.heard)
        )
      },
      previous,
      { timeout: 52000 },
    )
    await p.waitForTimeout(280) // Allow the previous 40 ms fade and the mixer status update.
    const r = await p.evaluate(() => {
      const { radio, bus } = window.vd.sound
      return {
        title: document.querySelector('#nowPlaying').textContent,
        file: radio.slot,
        heard: bus.voices().filter((v) => v.heard && v.file.startsWith('fm')).length,
      }
    })
    assert.equal(r.heard, 1)
    order.push(r.file)
    console.log(r)
  }
  await read()
  await p.screenshot({ path: folder + 'home.jpg' })
  for (let i = 1; i < 10; i++) {
    if (i === 5) {
      // End a real track naturally with the maximum supported mixer pitch.
      const ok = await p.evaluate(() => {
        const a = window.vd.sound
        return a.bus.pitch(a.radio.voice, 8)
      })
      assert.equal(ok, true)
    } else await p.keyboard.press('n')
    await read(order[i - 1])
  }
  for (const i of [0, 5]) assert.deepEqual(order.slice(i, i + 5).sort(), ['fm1', 'fm2', 'fm3', 'fm4', 'fm5'])
  await p.evaluate(() => {
    window.original = window.vd.sound.radio.voice
  })
  await p.keyboard.press('Enter')
  await p.locator('#go:enabled').click({ timeout: 60000 })
  await p.waitForFunction(() => window.vd.playing && window.vd.game.t > 0.5, null, { timeout: 40000 })
  const same = await p.evaluate(() => {
    const { radio, bus } = window.vd.sound
    return window.original === radio.voice && bus.voices().some((v) => v.file === radio.slot && v.heard)
  })
  assert.equal(same, true)
  assert.deepEqual(errors, [])
  console.log('Menu -> drive same voice', same)
  writeFileSync(folder + 'results.json', JSON.stringify({ order, same, errors }, null, 2))
} finally {
  await browser.close()
}
