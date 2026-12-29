import { frames, replayCar } from './drive-line.mjs'
// Tap the Web Audio output of this game's RaySynapse mixer only. The
// simulation shares the control sequence, clock and seed of replay.mjs.
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
})
const out = '.local/dynamics/'
mkdirSync(out, { recursive: true })
try {
  const p = await b.newPage()
  p.on('pageerror', (e) => console.log(e.message))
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
  await p.goto('http://127.0.0.1:5281/?qa')
  await p.waitForSelector('#home', { timeout: 120000 })
  await p.waitForFunction(() => !!window.vd?.sound?.ready && !!window.tap, null, { timeout: 15000 })
  const info = await p.evaluate(
    async (id) => {
      const f = await fetch('/cars/manifest.json').then((r) => r.json())
      const { Race, tune } = await import('/src/race.ts')
      const { inputAt, leadFrames, frames, replaySeed } = await import('/tools/drive-line.mjs')
      const { collisionWorld } = await import('/src/runtime.ts')
      const sound = window.vd.sound
      sound.menu = false
      sound.unlock()
      const g = new Race(tune(f.players[id]), f.traffic, replaySeed)
      await Promise.all([collisionWorld(g), sound.prepare(g.car)])
      const marks = []
      const ctx = window.tap.context
      await ctx.resume()
      g.rollingStart()
      sound.start(g.car)
      const advance = () => {
        const hood = g.t >= 278 / 60 && g.t < 438 / 60
        sound.update(g, {
          position: [g.x, hood ? 1.25 : 2.45, hood ? -0.72 : 7.24],
          direction: [0, -0.1, -1],
          up: [0, 1, 0],
        })
        sound.frame(1 / 60)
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
        sound.effect(e, n, s)
        if (!['pass', 'close', 'rush', 'weave'].includes(e))
          marks.push([e, +(g.t + leadFrames / 60).toFixed(3)])
      }
      recorder.start()
      const start = ctx.currentTime
      let frame = 0
      while (frame < frames) {
        const elapsed = ctx.currentTime - start
        if (frame / 60 > elapsed) {
          await new Promise((r) => setTimeout(r, 3))
          continue
        }
        if (frame < leadFrames) {
          if (frame % 45 === 0) sound.tone(480)
          g.pace()
          g.pace()
        } else {
          if (frame === leadFrames) sound.tone(990)
          g.tick(inputAt(g))
          g.tick(inputAt(g))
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
    Number(process.env.CAR ?? replayCar),
  )
  const { data, ...stats } = info
  console.log(stats)
  writeFileSync(out + 'mix.webm', Buffer.from(data, 'base64'))
  writeFileSync(out + 'mix.json', JSON.stringify(stats, null, 2))
  assert.deepEqual(stats.problems, [])
  assert.equal(stats.status, 'playing')
  execFileSync('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-i',
    out + 'mix.webm',
    '-af',
    `afade=t=in:d=0.045,afade=t=out:st=${frames / 60 - 0.23}:d=0.23`,
    '-t',
    String(frames / 60),
    '-ar',
    '48000',
    out + 'drive.wav',
  ])
} finally {
  await b.close()
}
