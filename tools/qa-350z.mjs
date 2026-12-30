import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const round = process.env.TURN || 'after'
const dir = '.local/z/' + round
mkdirSync(dir, { recursive: true })
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5297, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 810 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('http://127.0.0.1:5297/cars/manifest.json')
  await p.setContent(
    '<!doctype html><base href="/"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )
  await p.evaluate(async (packed) => {
    const { View } = await import('/src/view.ts'),
      { Race, tune } = await import('/src/race.ts')
    const f = await fetch('/cars/manifest.json').then((r) => r.json())
    const g = new Race(tune(f.players.find((c) => c.id === '350z')), f.traffic, 17),
      v = new View()
    await v.init(document.querySelector('canvas'), (e) => {
      throw e
    })
    await v.stage()
    if (packed) await v.preloadFleet(f, () => {})
    await v.select(g.car)
    await v.road(g, () => {})
    v.speedBlur = false
    const { contours } = await import('/src/tailContours.ts')
    const { Trail } = await import('/engine/particles.js')
    const count = contours['350z'].flat().length
    const points = []
    const push = Trail.prototype.push
    // The leading outline is drawn first. Ignore longitudinal rays and exhausts.
    Trail.prototype.push = function (point, opts) {
      if (points.length < count && opts.color[0] > opts.color[2]) points.push(point)
      return push.call(this, point, opts)
    }
    const fx = v.fx.ribbons
    const draw = fx.frame
    window.capture = async ({ name, on }) => {
      const side = name === 'left' ? 1 : name === 'right' ? -1 : 0
      fx.clear()
      fx.frame = on ? draw : () => {}
      v.offset = 1
      v.fov = 1.07
      v.eyeX = 0
      v.look = 0
      for (let k = 0; k < 16; k++) {
        Object.assign(g, {
          speed: 60,
          gas: 1,
          boosting: true,
          boostTime: 0.9,
          dist: 189 + k,
          t: 4 + k / 60,
          vx: -6 * side,
          x: 0.1 * (15 - k) * side,
          yaw: 0.087 * side,
          roll: -0.021 * side,
          pitch: 0.018,
        })
        for (const [i, a] of g.rivals.entries()) a.z = 75 + i * 7
        points.length = 0
        v.play(g, 1 / 60)
        if (name === 'close') {
          const c = v.r.camera
          c.position = [0, 1.66, 5.9]
          c.target = [0, 0.8, 1.87]
          c.fov = 0.439
        }
        await new Promise(requestAnimationFrame)
        v.r.render(1 / 60)
      }
      return {
        name,
        draws: v.r.stats.scene.draws,
        points: on ? points.map((point) => v.r.project(point)) : [],
      }
    }
  }, process.env.PACKED === '1')
  const { default: sharp } = await import('sharp')
  const rows = []
  for (const name of ['straight', 'left', 'right', 'close']) {
    const render = async (on) => {
      const row = await p.evaluate((cfg) => window.capture(cfg), { name, on })
      await p.screenshot({ path: dir + '/' + name + (on ? '-on' : '-off') + '.png' })
      return row
    }
    const base = await render(false),
      row = await render(true)
    const { data, info } = await sharp(dir + '/' + name + '-off.png')
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    row.unlitDraws = base.draws
    row.distances = row.points.map(({ x, y }) => {
      let best = Infinity
      for (let j = Math.floor(y) - 48; j < y + 48; j++)
        for (let i = Math.floor(x) - 48; i < x + 48; i++) {
          const k = 3 * (j * info.width + i)
          if (data[k] > 135 && data[k] > 1.65 * Math.max(data[k + 1], data[k + 2]))
            best = Math.min(best, Math.hypot(x - i - 0.5, y - j - 0.5))
        }
      return +best.toFixed(2)
    })
    console.log(name, row.distances)
    rows.push(row)
  }
  writeFileSync(dir + '/shots.json', JSON.stringify(rows, null, 2))
  assert.deepEqual(errors, [])
  if (round !== 'before')
    for (const row of rows) {
      assert.ok(row.points.length >= 40)
      assert.ok(
        row.distances.every((x) => x < 2),
        JSON.stringify(row),
      )
    }
} finally {
  await b.close()
  await server.close()
}
