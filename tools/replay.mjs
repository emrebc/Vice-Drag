import { frames, leadFrames, replayCar } from './drive-line.mjs'
// Frame-by-frame gameplay capture with fixed analog controls.
// The game equations, traffic AI, hitboxes and points run unchanged.
import { chromium } from 'playwright'
import { mkdirSync, renameSync, writeFileSync, readFileSync } from 'node:fs'
import { once } from 'node:events'
import { execFileSync, spawn } from 'node:child_process'
import assert from 'node:assert/strict'
if (!process.env.REUSE_AUDIO) execFileSync(process.execPath, ['tools/mix.mjs'], { stdio: 'inherit' })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const directory = '.local/replay/'
mkdirSync(directory, { recursive: true })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  p.on('pageerror', (e) => console.log(e.message))
  await p.goto('http://127.0.0.1:5281/?qa')
  await p.waitForSelector('#home', { timeout: 120000 })
  await p.locator('[data-action=garage]').click()
  const index = Number(process.env.CAR ?? replayCar)
  for (let i = 0; i < index; i++) await p.keyboard.press('ArrowRight')
  await p.waitForSelector('#go:enabled')
  await p.waitForTimeout(700)
  if (index === 12) await p.screenshot({ path: 'docs/hellcat-garage.jpg', quality: 93 })
  await p.locator('#go:enabled').click({ timeout: 60000 })
  await p.waitForSelector('#hud', { timeout: 55000 })
  await p.keyboard.press('Escape')
  await p.evaluate(async () => {
    document.querySelector('#overlay').hidden = true
    document.querySelector('#count').textContent = ''
    const { Race, step } = await import('/src/race.ts')
    const { collisionWorld } = await import('/src/runtime.ts')
    const { hud, notice } = await import('/src/hud.ts')
    const { inputAt, leadFrames, replaySeed } = await import('/tools/drive-line.mjs')
    const { view: v, game } = window.vd
    const g = (window.replay = new Race(game.car, game.cars, replaySeed))
    await Promise.all([collisionWorld(g), v.road(g, () => {})])
    g.rollingStart()
    let time = 0
    g.onEvent = (e, n, s) => {
      v.fx.event(g, e, s, n)
      notice(e, n)
      if (['pass', 'close', 'weave', 'wall', 'impact'].includes(e)) time = g.t
    }
    const tick = () => g.tick(inputAt(g), step)

    window.draw = async (frame) => {
      const current = frame - leadFrames
      const camera = current >= 278 && current < 438 ? 1 : 0
      document.querySelector('#count').textContent =
        current < 0 ? String(Math.ceil(-current / 45)) : current < 37 ? 'GAZLA' : ''
      if (camera !== v.mode) {
        v.mode = camera
        v.r.camera.cut()
      }
      if (frame >= 0) for (let j = 0; j < 2; j++) current < 0 ? g.pace() : tick()
      v.play(g, 1 / 60)
      v.r.render(1 / 60)
      hud(g)
      for (const anim of document.querySelector('#toast').getAnimations()) {
        anim.pause()
        anim.currentTime = (g.t - time) * 1000
      }
      await new Promise(requestAnimationFrame)
    }
    for (let j = 0; j < 10; j++) await window.draw(-1)
  })
  const ff = spawn(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-c:v',
      'mjpeg',
      '-framerate',
      '60',
      '-i',
      'pipe:0',
      '-i',
      '.local/dynamics/drive.wav',
      '-c:a',
      'aac',
      '-b:a',
      '224k',
      '-vf',
      'scale=1440:810:in_range=full:out_range=tv,format=yuv420p',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '16',
      '-movflags',
      '+faststart',
      directory + 'take.mp4',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const finished = once(ff, 'close')
  try {
    for (let i = 0; i < frames; i++) {
      await p.evaluate((i) => window.draw(i), i)
      const bytes = await p.screenshot({ type: 'jpeg', quality: 92 })
      if (i === leadFrames + 98) writeFileSync(directory + 'cover.jpg', bytes)
      if ([35, 108, leadFrames + 98, leadFrames + 139, leadFrames + 315].includes(i))
        writeFileSync(directory + 'frame-' + i + '.jpg', bytes)
      if (!ff.stdin.write(bytes)) await once(ff.stdin, 'drain')
      if (i % 48 === 0) console.log('frame', i)
    }
  } finally {
    ff.stdin.end()
  }
  assert.equal((await finished)[0], 0)
  const result = await p.evaluate(() => {
    const g = window.replay
    return { hp: g.hp, cuts: g.cuts, score: g.score, peak: g.peak, dist: g.dist }
  })
  console.log(result)
  assert.ok(result.cuts >= 6 && result.hp === 3)
  const mix = JSON.parse(readFileSync('.local/dynamics/mix.json'))
  assert.equal(mix.score, result.score)
  renameSync(directory + 'take.mp4', 'docs/drive.mp4')
  renameSync(directory + 'cover.jpg', 'docs/drive.jpg')
} finally {
  await browser.close()
}
