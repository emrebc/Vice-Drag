// Draw the same RaySynapse scene on every pass, toggling only the tail
// ribbons for the reference. No extra lights or postprocessing in photos.
import sharp from 'sharp'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5294, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const dir = '.local/rolling/' + (process.env.TURN || 'streaks')
mkdirSync(dir, { recursive: true })
const errors = []
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 810 } })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.log(m.text().slice(0, 240))
    }
  })
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  await p.goto('http://127.0.0.1:5294/cars/manifest.json')
  await p.setContent(
    '<!doctype html><base href="/"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )
  await p.evaluate(async () => {
    const f = await fetch('/cars/manifest.json').then((r) => r.json())
    const { View } = await import('/src/view.ts'),
      { Race, tune } = await import('/src/race.ts')
    const { contours } = await import('/src/tailContours.ts')
    const { carPoint } = await import('/src/carPose.ts')
    const v = new View()
    await v.init(document.querySelector('canvas'), (e) => console.error(e))
    await Promise.all([v.stage(), v.preloadFleet(f, () => {})])
    window.test = async ({ id, kind }) => {
      const g = new Race(tune(f.players.find((x) => x.id === id)), f.traffic, 17)
      await v.select(g.car)
      await v.road(g, () => {})
      v.offset = 1
      v.fov = 1.07
      v.eyeX = 0
      v.look = 0
      v.r.resetHistory()
      const on = !kind.includes('off')
      const close = kind.startsWith('close')
      const times = []
      v.mode = kind === 'hood' ? 1 : 0
      const draw = v.fx.ribbons.frame
      if (!on) v.fx.ribbons.frame = () => {}
      const boost = kind !== 'gas'
      for (let k = kind === 'gas' || kind === 'hood' ? 18 : 0; k < 23; k++) {
        g.dist = 204 + (k - 22)
        g.speed = 60
        g.t = g.dist / 60
        g.gas = 1
        g.boosting = boost
        g.boostTime = boost ? (k + 1) / 60 : 0
        if (kind === 'swerve') {
          g.vx = -6
          g.x = -0.1 * (k - 22)
          g.yaw = 0.085
          g.roll = -0.024
        }
        for (const [i, a] of g.rivals.entries()) a.z = 75 + i * 7 - 0.5 * (k - 22)
        v.play(g, 1 / 60)
        if (close) {
          v.r.camera.position = [0, 1.57, 6.19]
          v.r.camera.target = [0, 0.76, 1.97]
          v.r.camera.fov = 0.402
        }
        times.push(await new Promise(requestAnimationFrame))
        v.r.render(1 / 60)
      }
      v.fx.ribbons.frame = draw
      return {
        id,
        kind,
        pixels: !on
          ? contours[id]
              .flat()
              .map(([x, y, z]) => v.r.project(v.route.tangent(carPoint(g, x / 1000, y / 1000, z / 1000))))
          : undefined,
        segments: v.fx.ribbons.segments,
        draws: v.r.stats.scene.draws,
        frames: times.slice(8).map((v, i) => v - times[i + 7]),
        vertexBytes: v.r.stats.scene.vertexBytes,
        indexBytes: v.r.stats.scene.indexBytes,
        bytes: v.r.stats.scene.textureBytes,
      }
    }
  })
  const report = []
  const cars =
    process.env.CARS?.split(',') ??
    JSON.parse(readFileSync('public/cars/manifest.json')).players.map((c) => c.id)
  for (const id of cars)
    for (const kind of process.env.SHOTS?.split(',') ?? [
      'off',
      'on',
      'close-off',
      'close',
      'gas',
      'swerve',
      'hood',
    ]) {
      const stats = await p.evaluate((args) => window.test(args), { id, kind })
      report.push(stats)
      console.log(id, kind, stats.segments, stats.draws)
      const png = await p.screenshot({ path: dir + '/' + id + '-' + kind + '.png' })
      if (stats.pixels) {
        // Check projected lens points against visibly red pixels, without
        // the trail itself passing the check or hiding a dark section.
        const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
        const distance = ({ x, y }) => {
          let nearest = 50
          for (let j = Math.floor(y) - 24; j < y + 24; j++)
            for (let i = Math.floor(x) - 24; i < x + 24; i++) {
              const k = (j * info.width + i) * 3
              if (data[k] > 135 && data[k] > 1.65 * Math.max(data[k + 1], data[k + 2]))
                nearest = Math.min(nearest, Math.hypot(i + 0.5 - x, j + 0.5 - y))
            }
          return +nearest.toFixed(2)
        }
        stats.distances = stats.pixels.map(distance)
        delete stats.pixels
        console.log(
          'projection',
          id,
          kind,
          Math.max(...stats.distances),
          stats.distances.filter((x) => x > (kind === 'off' ? 2 : 5)).length,
        )
      }
      writeFileSync(dir + '/report.json', JSON.stringify(report, null, 2))
    }
  for (const row of report)
    assert.equal(row.segments > 0, !['off', 'close-off', 'hood', 'gas'].includes(row.kind))
  for (const { id, kind, distances } of report) {
    if (!distances) continue
    assert.ok(
      distances.length && Math.max(...distances) < (kind === 'off' ? 2 : 5),
      id + ' ' + kind + ' projected off the red LED',
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  await server.close()
}
