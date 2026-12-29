// Fixed poses for lamp recesses and photometric checks. Never substitutes
// asset URLs in the published build. BASELINE points at archived fleet data.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const root = '.local/xenon/'
const folder = root + (process.env.TURN || 'trial') + '/'
mkdirSync(folder, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5313, watch: null },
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
  if (process.env.BASELINE) {
    await page.route('**/fleet/*', (r) =>
      r.fulfill({ path: join(root, 'before', r.request().url().split('/').pop()) }),
    )
    await page.route('**/shaders.json', (r) => r.fulfill({ path: join(root, 'baseline-shaders.json') }))
    await page.route('**/cars/manifest.json', (r) => r.fulfill({ path: join(root, 'manifest.json') }))
  }
  await page.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  await page.goto(server.resolvedUrls.local[0] + 'fleet/index.json')
  await page.setContent(
    '<!doctype html><title>Vice Drag</title><base href="/"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )

  const cars = await page.evaluate(async () => {
    const { View } = await import('/src/view.ts')
    const { Race, tune } = await import('/src/race.ts')
    const { roadBeam, shoulderBeam } = await import('/src/headlights.ts')
    const v = new View(),
      f = await fetch('/cars/manifest.json').then((r) => r.json())
    await v.init(document.querySelector('canvas'), (e) => console.error(e))
    await Promise.all([v.stage(), v.preloadFleet(f, () => {})])
    const r = v.r,
      c = r.camera
    let g, car, z
    v.motion = false
    v.speedBlur = false
    window.take = async (id) => {
      const traffic = f.traffic.find((o) => o.id === id)
      car = traffic || f.players.find((o) => o.id === id)
      g = new Race(tune(traffic ? f.players[0] : car), f.traffic, 97)
      await v.select(g.car)
      await v.road(g, () => {})
      g.dist = 384
      g.speed = 45
      g.rivals.forEach((a, i) => {
        a.z = 190 + i * 5
      })
      z = 0
      if (traffic) {
        const a = g.rivals.find((o) => g.cars[o.model].id === id)
        a.x = 0
        a.z = 12
        z = -12
      }
      return { id, triangles: car.triangles, bytes: car.bytes }
    }
    window.shot = async (pose, mode) => {
      const [x, y, nose] = car.lamps.front
      const wide = pose === 'full'
      const q = pose === 'near' || pose === 'angle' || wide
      const classic = ['r34', 'supra', 'm3gtr'].includes(car.id)
      v.mode = Number(pose === 'hood')
      v.fov = 0.855 + (g.speed / 95) * 0.166
      r.resetHistory()
      for (let i = 0; i < 9; i++) {
        v.play(g, 1 / 60)
        if (mode !== 'new') {
          for (let j = 0; j < 2; j++) {
            const b = v.head[j],
              w = v.spill[j],
              d = 2 * j - 1,
              k = classic ? 0.94 : 0.78
            const strength = mode === 'off' ? 0 : classic ? 367 : 435
            const spill = mode === 'off' ? 0 : 56
            b.direction = [0.043 * d, j ? -0.052 : -0.076, -1]
            b.layers = 1
            b.range = 72
            b.inner = 0.104
            b.outer = 0.278
            b.intensity = [strength * k, strength * 0.92, strength]
            w.direction = [0.18 * d, -0.2, -1]
            w.range = 23
            w.inner = 0.32
            w.outer = 0.73
            w.intensity = [spill * k, spill * 0.92, spill]
          }
        } else {
          for (let j = 0; j < 2; j++) {
            Object.assign(v.head[j], roadBeam, { layers: 8 })
            Object.assign(v.spill[j], shoulderBeam)
          }
        }
        if (q) {
          const target = z + nose
          c.position = wide
            ? [1.25, y + 0.49, target - 3.45]
            : pose === 'angle'
              ? [x + 1.016, y + 0.197, target - 0.899]
              : [x + 0.209, y + 0.067, target - 1.36]
          c.target = wide ? [0, y + 0.086, target + 0.484] : [x, y, target]
          c.fov = wide ? 0.52 : 0.315
          c.up = [0, 1, 0]
        }
        if (pose === 'map') {
          c.position = [0, 14, -14.5]
          c.target = [0, 0, -14.5]
          c.up = [0, 0, -1]
          c.fov = Math.PI / 2
        }
        if (!i) c.cut()
        r.render(1 / 60)
        await new Promise(requestAnimationFrame)
      }
      return {
        pose,
        mode,
        draws: r.stats.scene.draws,
        memory: r.stats.memory,
        textures: r.stats.scene.textureBytes,
        beam: [...v.head[0].intensity],
      }
    }
    return [...f.players, ...f.traffic].map((c) => c.id)
  })
  const metadata = []
  const photo = async (label, pose, mode) => {
    const frame = await page.evaluate(([a, b]) => window.shot(a, b), [pose, mode])
    await page.screenshot({
      path: folder + label + (pose === 'map' ? '.png' : '.jpg'),
      ...(pose === 'map' ? {} : { quality: 97 }),
    })
    return frame
  }
  if (!process.env.SKIP_BEAMS) {
    await page.evaluate(() => window.take('sultan'))
    for (const pose of ['map', 'hood', 'drive'])
      for (const mode of ['off', 'old', 'new']) {
        if (mode === 'off' && pose !== 'map') continue
        metadata.push(await photo(pose + '-' + mode, pose, mode))
      }
    writeFileSync(folder + 'beams.json', JSON.stringify(metadata, null, 2))
    console.log('Beams measured', errors)
  }
  const list = process.argv.slice(2)
  if (!process.env.BEAMS_ONLY)
    for (const id of cars) {
      if (list.length && !list.includes(id)) continue
      const item = await page.evaluate((id) => window.take(id), id)
      for (const pose of process.env.QUICK ? ['near', 'angle'] : ['full', 'near', 'angle'])
        item[pose] = await photo(id + '-' + pose, pose, process.env.BASELINE ? 'old' : 'new')
      console.log(id, item.triangles, item.near.draws)
      metadata.push(item)
      writeFileSync(folder + 'visual.json', JSON.stringify(metadata, null, 2))
    }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
