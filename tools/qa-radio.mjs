// Run with npm run dev. Exercise the actual ESC handler and RaySynapse mixer.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = '.local/finish/' + (process.env.TURN || 'radio') + '/'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = [],
    log = []
  p.on('pageerror', (e) => errors.push(e.message))
  // Tap a copy of this headless page's mixer. The test never reads system
  // audio or the microphone and doesn't change the OS volume.
  await p.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (target, ...rest) {
      if (this instanceof AudioWorkletNode && target === this.context.destination) {
        const tap = this.context.createAnalyser()
        tap.fftSize = 4096
        tap.smoothingTimeConstant = 0
        connect.call(this, tap)
        window.readFM = () => {
          const bins = new Float32Array(tap.frequencyBinCount)
          tap.getFloatFrequencyData(bins)
          const db = Math.max(...bins)
          const hz = (bins.indexOf(db) * tap.context.sampleRate) / tap.fftSize
          return { seconds: tap.context.currentTime, db, position: (hz - 800) / 200 }
        }
      }
      return connect.call(this, target, ...rest)
    }
  })
  await p.goto('http://127.0.0.1:5281/?qa')
  await p.waitForSelector('body[data-screen=home] #home', { timeout: 120000 })
  await p.keyboard.press('Enter')
  await p.locator('#go:enabled').click({ timeout: 60000 })
  await p.waitForFunction(
    () => window.vd.playing && window.vd.game.t > 0 && window.vd.sound.radio.voice,
    null,
    { timeout: 40000 },
  )
  await p.evaluate(() => {
    const { sound, game } = window.vd
    game.rivals = []
    window.firstFM = sound.radio.voice
  })
  async function sample(name) {
    await p.waitForTimeout(600)
    const r = await p.evaluate(() => {
      const { sound, playing } = window.vd,
        b = sound.bus
      return {
        playing,
        paused: sound.radio.paused,
        live: b.playing(window.firstFM),
        same: sound.radio.voice === window.firstFM,
        fm: b
          .voices()
          .filter((x) => x.file.startsWith('fm'))
          .map((o) => [o.file, o.heard, o.why]),
      }
    })
    log.push({ name, ...r })
    console.log(name, JSON.stringify(r))
    writeFileSync(dir + 'radio.json', JSON.stringify(log, null, 2))
    return r
  }
  await sample('initial')
  for (const key of ['Escape', 'Escape', 'p', 'Escape', 'Escape', 'Escape']) {
    await p.keyboard.press(key)
    await sample(key)
  }
  await p.evaluate(() => (window.vd.sound.radio.volume = 0))
  await sample('radio off')
  await p.evaluate(() => (window.vd.sound.radio.volume = 0.35))
  await sample('radio on')
  assert.deepEqual(errors, [])
  for (const [i, r] of log.entries()) {
    assert.equal(r.live && r.same, true, 'FM voice was replaced at ' + i)
    assert.equal(r.paused, !!(i % 2))
    if (!r.paused) assert.equal(r.fm.filter((x) => x[1]).length, 1)
    else assert.equal(r.fm.filter((x) => x[1]).length, 0)
  }
  // Separate position test on a temporary, unsaved 32-second swept sine.
  // 800 + 200*t Hz marks file time t, so we can measure the actual audio
  // playhead even if a retained Voice were to reset its decoder on resume.
  await p.evaluate(async () => {
    const { sound } = window.vd
    sound.volume = 0
    sound.apply()
    sound.radio.volume = 0.85
    const rate = 24000,
      n = rate * 32,
      b = new ArrayBuffer(44 + 2 * n),
      v = new DataView(b)
    function tag(i, s) {
      for (let j = 0; j < s.length; j++) v.setUint8(i + j, s.charCodeAt(j))
    }
    function int(i, x) {
      v.setUint32(i, x, true)
    }
    function short(i, x) {
      v.setInt16(i, x, true)
    }
    tag(0, 'RIFF')
    int(4, b.byteLength - 8)
    tag(8, 'WAVEfmt ')
    int(16, 16)
    short(20, 1)
    short(22, 1)
    int(24, rate)
    int(28, rate * 2)
    short(32, 2)
    short(34, 16)
    tag(36, 'data')
    int(40, n * 2)
    for (let j = 0; j < n; j++) {
      const t = j / rate
      short(44 + 2 * j, 6000 * Math.sin(2 * Math.PI * (800 * t + 100 * t * t)))
    }
    await sound.radio.select(new File([b], 'position.wav'), false)
  })
  await p.waitForFunction(() => window.vd.sound.radio.voice && window.vd.sound.radio.custom)
  // Flush the preceding music from the analyser window. Verify the sweep's slope.
  await p.waitForTimeout(1500)
  const initial = await p.evaluate(() => window.readFM())
  await p.waitForTimeout(600)
  const settled = await p.evaluate(() => window.readFM())
  console.log('Sweep calibration', initial, settled)
  assert.ok(initial.position > 1 && initial.position < 2.2)
  assert.ok(Math.abs(settled.position - initial.position - 0.6) < 0.2)
  const positions = []
  for (let i = 0; i < 2; i++) {
    const before = await p.evaluate(() => window.readFM())
    await p.keyboard.press('Escape')
    await p.waitForTimeout(1350)
    const paused = await p.evaluate(() => window.readFM())
    await p.keyboard.press('Escape')
    await p.waitForTimeout(680)
    const after = await p.evaluate(() => window.readFM())
    const advanced = after.position - before.position
    positions.push({ before, paused, after, advanced })
    console.log('Playhead', before.position, '->', after.position, 'advance', advanced)
    writeFileSync(dir + 'playhead.json', JSON.stringify(positions, null, 2))
    assert.ok(paused.db < -75, 'radio audible while paused')
    assert.ok(advanced > 0.35 && advanced < 1.1, 'FM decoder lost its position')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
