// Two fixed cameras, matched end position and shutter timing on RaySynapse.
import sharp from 'sharp'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const before = process.env.BEFORE === '1'
const output = '.local/speed/' + (before ? 'before' : process.env.TURN || 'current')
mkdirSync(output, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5296, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 810 } })
  const errors = []
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  if (before) {
    await p.route('**/road/deck.glb', (r) => r.fulfill({ path: '.local/speed/deck-before.glb' }))
    await p.route('**/shaders.json', (r) => r.fulfill({ path: '.local/speed/shaders-before.json' }))
  }
  await p.goto('http://127.0.0.1:5296/cars/manifest.json')
  await p.setContent(
    '<!doctype html><base href="/"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )
  await p.evaluate(
    async (base) => {
      const { View } = await import(base + 'view.ts')
      const { Race, tune } = await import(base + 'race.ts')
      const f = await fetch('./cars/manifest.json').then((r) => r.json())
      const v = new View()
      await v.init(document.querySelector('canvas'), (e) => console.error(e))
      await v.stage()
      const g = new Race(tune(f.players[0]), f.traffic, 56)
      await v.select(g.car)
      await v.road(g, () => {})
      const scene = g.rivals.map((a) => ({ ...a }))
      window.shot = async ({ mode = 0, speed = 280, blur = true, model = -1 }) => {
        const c = v.r.camera,
          dt = 1 / 60
        v.mode = mode
        v.speedBlur = blur
        v.shake = 0
        v.eyeX = v.look = v.offset = 0
        v.fov = 0.855 + (speed / 3.6 / 95) * 0.166
        c.cut()
        const same = scene
          .map((a, i) => (a.model === model ? i : -1))
          .filter((i) => i >= 0)
          .slice(0, 4)
        for (let frame = 0; frame <= 15; frame++) {
          const time = (frame - 15) * dt
          g.dist = (model === -1 ? 65 : 190) + (time * speed) / 3.6
          g.speed = speed / 3.6
          g.t = 3 + time
          g.rivals.forEach((a, i) => {
            a.z = 390 + i * 5
            const place = model === -1 ? [0, 9, 20, 28, 36, 22, 16, 33].indexOf(i) : same.indexOf(i)
            if (place >= 0) {
              a.x = model === -1 ? [-3.8, 3.8, 0, -7.6, 7.6, 0, 3.8, -3.8][place] : (place - 1.5) * 3.55
              a.z = (model === -1 ? [8, 11, 36, 23, 31, 83, 76, 49][place] : 15) + (28 - g.speed) * time
            }
          })
          v.play(g, dt)
          if (model >= 0) {
            c.position = [0, 3.55, -2.87]
            c.target = [0, 0.76, -15.0]
            c.fov = 0.755
          }
          await new Promise(requestAnimationFrame)
          v.r.render(dt)
        }
        const finish = v.r.effects.finish
        return {
          model,
          speed,
          mode,
          blur,
          shutter: finish.shutter,
          max: finish.maxBlurPixels,
          paints: same.map((i) => v.distant[i].parameters),
          history: v.r.stats.temporal.historyFrames,
          stats: v.r.stats.scene,
        }
      }
      window.cut = async () => {
        g.speed = 81
        v.speedBlur = true
        v.mode = 1 - v.mode
        v.play(g, 1 / 60)
        const cut = v.r.effects.finish.shutter
        v.garage()
        return [cut, v.r.effects.finish.shutter]
      }
    },
    before ? '/.local/speed/initial/' : '/src/',
  )
  const report = {}
  async function shoot(name, args) {
    const data = await p.evaluate((a) => window.shot(a), args)
    report[name] = data
    console.log(name, data.shutter, data.max, data.history)
    await p.screenshot({ path: output + '/' + name + '.png' })
  }
  for (const model of [0, 1, 2, 3]) await shoot('paint-' + model, { model, speed: 0 })
  for (const mode of [0, 1]) {
    await shoot('drive-' + mode, { mode })
    if (!before) await shoot('off-' + mode, { mode, blur: false })
  }
  if (!before) {
    await shoot('low', { speed: 100 })
    assert.equal(report.low.shutter, 0)
    assert.ok(report['drive-0'].shutter > 0)
    for (const n of [0, 1]) assert.ok(report['drive-' + n].history > 0, 'moving lights erased motion vectors')
    for (const n of [0, 1, 2, 3])
      assert.equal(new Set(report['paint-' + n].paints.map((p) => p.slice(1).join())).size, 4)
    assert.equal(report['off-1'].shutter, 0)
    // A nonzero shutter alone can give identical frames when the light
    // history is resetting. Check actual pixels at a fixed simulation time.
    for (const mode of [0, 1]) {
      const frames = await Promise.all(
        ['off-', 'drive-'].map((file) =>
          sharp(output + '/' + file + mode + '.png')
            .greyscale()
            .raw()
            .toBuffer(),
        ),
      )
      const contrast = (left, top, w, h) => {
        const samples = frames.map((image) => {
          let sum = 0
          for (let y = top; y < top + h; y++)
            for (let x = left; x < left + w; x++) {
              const i = y * 1440 + x
              sum += Math.abs(image[i] - image[i + 1]) + Math.abs(image[i] - image[i + 1440])
            }
          return sum / (w * h)
        })
        return samples[1] / samples[0]
      }
      const roadRatio = contrast(60, 585, 440, 214)
      const centreRatio = contrast(588, mode ? 716 : 479, 261, mode ? 88 : 157)
      assert.ok(roadRatio < 0.9 && centreRatio > 0.8)
      report['drive-' + mode].contrast = { roadRatio, centreRatio }
    }
    assert.deepEqual(await p.evaluate(() => window.cut()), [0, 0])
  }
  writeFileSync(output + '/metrics.json', JSON.stringify(report, null, 2))
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  await server.close()
}
