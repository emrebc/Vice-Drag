// Draw the same RaySynapse scene on every pass, toggling only the tail
// ribbons for the reference. No extra lights or postprocessing in photos.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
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
    const v = new View()
    await v.init(document.querySelector('canvas'), (e) => console.error(e))
    await Promise.all([v.stage(), v.preloadFleet(f, () => {})])
    window.test = async ({ id, kind }) => {
      const g = new Race(tune(f.players.find((x) => x.id === id)), f.traffic, 17)
      await v.select(g.car)
      await v.road(g, () => {})
      const on = kind !== 'off'
      v.mode = kind === 'hood' ? 1 : 0
      const draw = v.fx.ribbons.frame
      if (!on) v.fx.ribbons.frame = () => {}
      const boost = kind !== 'gas'
      for (let k = 0; k < 23; k++) {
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
        await new Promise(requestAnimationFrame)
        v.r.render(1 / 60)
      }
      v.fx.ribbons.frame = draw
      return {
        id,
        kind,
        segments: v.fx.ribbons.segments,
        draws: v.r.stats.scene.draws,
        bytes: v.r.stats.scene.textureBytes,
      }
    }
  })
  const report = []
  const cars = (process.env.CARS || 'r34,r35,mercedes,ferrari,juniper').split(',')
  for (const id of cars)
    for (const kind of id === 'r34' ? ['off', 'on', 'gas', 'swerve', 'hood'] : ['on']) {
      const stats = await p.evaluate((args) => window.test(args), { id, kind })
      report.push(stats)
      console.log(id, kind, stats.segments, stats.draws)
      await p.screenshot({ path: dir + '/' + id + '-' + kind + '.png' })
    }
  writeFileSync(dir + '/report.json', JSON.stringify(report, null, 2))
  for (const row of report) assert.equal(row.segments > 0, !['off', 'hood', 'gas'].includes(row.kind))
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  await server.close()
}
