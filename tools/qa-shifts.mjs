import { chromium } from 'playwright'
import { createServer } from 'vite'
import { writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
// Isolate a full-throttle 1–6 run. Exercise the production RaySynapse
// mixer and fixed-step gearbox without pass sounds, radio or collisions.
const fps = Number(process.env.FPS || 60)
const lift = !!process.env.LIFT
const frames = fps * (lift ? 21 : 15)
if (![24, 30, 40, 60, 120].includes(fps)) throw Error('Use a divisor of 120 Hz')
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5317, strictPort: false, hmr: false, watch: null },
})
await server.listen()
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
})
const out = '.local/m3/' + (process.env.TURN || 'run') + '/'
mkdirSync(out, { recursive: true })
try {
  const p = await b.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 200))
  })
  await p.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (dest, ...rest) {
      if (dest === this.context.destination && !window.tap) {
        window.tap = this.context.createMediaStreamDestination()
        connect.call(this, window.tap)
      }
      return connect.call(this, dest, ...rest)
    }
  })
  await p.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()])
  })
  await p.goto(server.resolvedUrls.local[0] + 'cars/manifest.json')
  await p.setContent('<base href="/">')
  const info = await p.evaluate(
    async ({ frames, gearSound, fps, lift }) => {
      const f = await fetch('/cars/manifest.json').then((r) => r.json())
      const { Race, tune } = await import('/src/race.ts')
      const { Sound } = await import('/src/audio.ts')
      const sound = new Sound()
      await sound.init()
      sound.radio.volume = 0
      sound.menu = false
      sound.unlock()
      const g = new Race(tune(f.players.find((x) => x.id === 'm3gtr')), f.traffic, 1)
      await sound.prepare(g.car)
      const marks = []
      const ctx = window.tap.context
      await ctx.resume()
      g.rivals.length = 0
      sound.start(g.car)
      const advance = () => {
        sound.update(g, {
          position: [g.x, 2.45, 7.24],
          direction: [0, -0.1, -1],
          up: [0, 1, 0],
        })
        sound.frame(1 / fps)
      }
      for (let n = 0; n < 18; n++) {
        advance()
        await new Promise((r) => setTimeout(r, 17))
      }
      const recorder = new MediaRecorder(window.tap.stream, {
        mimeType: 'audio/webm;codecs=opus',
        audioBitsPerSecond: 192000,
      })
      const chunks = []
      recorder.ondataavailable = (e) => chunks.push(e.data)
      const stopped = new Promise((r) => (recorder.onstop = r))
      g.onEvent = (e, n, s) => {
        if (gearSound) sound.effect(e, n, s)
        if (!['pass', 'close', 'rush', 'weave'].includes(e)) marks.push([e, +g.t.toFixed(3), n])
      }
      recorder.start()
      const start = ctx.currentTime
      let frame = 0
      while (frame < frames) {
        const elapsed = ctx.currentTime - start
        if (frame / fps > elapsed) {
          await new Promise((r) => setTimeout(r, 3))
          continue
        }
        const coasting = lift && g.t >= 12 && g.t < 14.5
        const input = { gas: +!coasting, turn: 0, brake: +(coasting && g.t > 12.5), boost: false }
        for (let step = 0; step < 120 / fps; step++) {
          const gear = g.gear
          g.tick(input)
          if (g.gear < gear) marks.push(['down', +g.t.toFixed(3), g.gear])
        }
        advance()
        frame++
      }
      await new Promise((r) => setTimeout(r, 190))
      recorder.stop()
      await stopped
      const data = new Uint8Array(await new Blob(chunks).arrayBuffer())
      let text = ''
      for (let j = 0; j < data.length; j += 8192) text += String.fromCharCode(...data.subarray(j, j + 8192))
      return {
        marks,
        hp: g.hp,
        cuts: g.cuts,
        score: g.score,
        status: sound.bus.state.status,
        problems: sound.bus.problems,
        data: btoa(text),
      }
    },
    { frames, gearSound: !process.env.DRY, fps, lift },
  )
  const { data, ...stats } = info
  console.log(stats)
  writeFileSync(out + 'mix.webm', Buffer.from(data, 'base64'))
  writeFileSync(out + 'mix.json', JSON.stringify(stats, null, 2))
  assert.deepEqual(stats.problems, [])
  assert.equal(stats.status, 'playing')
  assert.deepEqual(
    stats.marks
      .filter(([k]) => k === 'shift')
      .slice(0, 5)
      .map((m) => m[2]),
    [2, 3, 4, 5, 6],
  )
  if (lift) {
    assert.ok(stats.marks.some(([e]) => e === 'down'))
    assert.ok(stats.marks.some(([e, t]) => e === 'shift' && t > 14.5))
  }
  execFileSync('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-i',
    out + 'mix.webm',
    '-af',
    `afade=t=in:d=0.045,afade=t=out:st=${frames / fps - 0.23}:d=0.23`,
    '-t',
    String(frames / fps),
    '-ar',
    '48000',
    out + 'drive.wav',
  ])
  assert.deepEqual(errors, [])
  // Reject deep cuts in the first five upshifts, relative to the preceding
  // 120 ms of steady load. Use the same mono signal as the listening test.
  const buf = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', out + 'drive.wav', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'],
    { maxBuffer: 8000000 },
  )
  const samples = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4)
  const drops = stats.marks
    .filter(([e]) => e === 'shift')
    .slice(0, 5)
    .map(([, time]) => {
      const start = Math.round((time - 0.17) * 48000)
      const levels = Array.from({ length: 38 }, (_, i) => {
        const pos = start + i * 480
        const ms = samples.subarray(pos, pos + 480).reduce((sum, n) => sum + n * n, 0) / 480
        return 10 * Math.log10(ms + 1e-12)
      })
      const previous = levels.slice(0, 12).reduce((a, b) => a + b, 0) / 12
      assert.ok(previous > -45, 'expected audible engine')
      return +(previous - Math.min(...levels.slice(17))).toFixed(2)
    })
  console.log('Gear change dips (dB)', drops)
  assert.ok(
    drops.every((n) => n < 6),
    'abrupt engine dropout',
  )
} finally {
  await b.close()
  await server.close()
}
