import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const root = '.local/finish/'
const folder = root + (process.env.TURN || 'trial') + '/'
mkdirSync(folder, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5324, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 220))
  })
  if (process.env.RAW)
    await page.route('**/cars/*.glb', (route) => {
      const file = route.request().url().split('/').pop()
      return file.includes('-far') ? route.continue() : route.fulfill({ path: join(process.env.RAW, file) })
    })
  await page.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  await page.goto(server.resolvedUrls.local[0] + 'fleet/index.json')
  await page.setContent(
    '<!doctype html><title>Vice Drag</title><base href="/"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )

  const cars = await page.evaluate(async (raw) => {
    const { View } = await import('/src/view.ts')
    const { Race, tune } = await import('/src/race.ts')
    const v = new View(),
      f = await fetch('/cars/manifest.json').then((r) => r.json())
    await v.init(document.querySelector('canvas'), (e) => console.error(e))
    await v.stage()
    if (!raw) await v.preloadFleet(f, () => {})
    else {
      for (const car of f.players)
        v.garagePacks.set(
          'cars/' + car.file,
          await fetch('/' + raw + '/' + car.file).then((r) => r.arrayBuffer()),
        )
    }
    const r = v.r,
      c = r.camera
    v.motion = false
    v.speedBlur = false
    window.photo = async (id, pose) => {
      const car = [...f.players, ...f.traffic].find((o) => o.id === id),
        traffic = f.traffic.includes(car)
      const g = new Race(tune(traffic ? f.players[0] : car), f.traffic, 97)
      await v.select(g.car)
      await v.road(g, () => {})
      g.dist = 384
      g.speed = 43
      g.x = 0
      let z = 0
      for (const a of g.rivals) a.z = 345
      if (traffic) {
        const a = g.rivals.find((o) => g.cars[o.model].id === id)
        a.x = 0
        a.z = 12
        z = -12
      }
      const smoke = ['brake', 'slide', 'late'].includes(pose)
      if (smoke) g.rivals = []
      r.resetHistory()
      const n = smoke ? (pose === 'late' ? 49 : 18) : 9
      for (let j = 0; j < n; j++) {
        if (smoke)
          for (let k = 0; k < 2; k++)
            g.tick({ gas: 0, turn: pose === 'brake' || j >= 18 ? 0 : 1, brake: j < 18 ? 1 : 0, boost: false })
        v.play(g, 1 / 60)
        if (!smoke) {
          const t = car.height,
            w = car.width,
            e = car.id === 'scania' ? -2.35 : car.id === 'sprinter' ? -1.48 : 0
          c.position =
            pose === 'side' ? [w * 1.62, t * 1.03, z + e - 0.55] : [w * 0.72, t * 1.04, z + e - 3.44]
          c.target = [0, t * 0.73, z + e]
          c.fov = pose === 'side' ? 0.65 : 0.55
          c.up = [0, 1, 0]
        }
        r.render(1 / 60)
        await new Promise(requestAnimationFrame)
      }
      return {
        id,
        pose,
        draws: r.stats.scene.draws,
        speed: g.speed,
        slip: g.tyreSlip,
        smoke: v.fx.smoke?.drawn,
        mem: r.stats.memory,
      }
    }
    return [...f.players, ...f.traffic].map((x) => x.id)
  }, process.env.RAW)
  const shots = []
  const ids = process.argv.slice(2)
  for (const id of ids.length ? ids : cars) {
    for (const pose of process.env.POSES?.split(',') ??
      (id === 'r34' ? ['brake', 'slide', 'late', 'side', 'front'] : ['side', 'front'])) {
      const frame = await page.evaluate(([id, pose]) => window.photo(id, pose), [id, pose])
      await page.screenshot({ path: folder + id + '-' + pose + '.jpg', quality: 98 })
      console.log(id, pose, frame.draws, frame.smoke, frame.slip)
      shots.push(frame)
    }
    writeFileSync(folder + 'frames.json', JSON.stringify(shots, null, 2))
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
