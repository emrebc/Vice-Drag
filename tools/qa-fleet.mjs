// Repeatable native WebGPU inspection of the additional traffic models.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = '.local/commercial/' + (process.env.TURN || 'fleet')
mkdirSync(dir, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5313, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 220))
  })
  await p.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  await p.goto('http://127.0.0.1:5313/cars/manifest.json')
  await p.setContent(
    '<!doctype html><base href="/"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )
  const ids = await p.evaluate(async (packed) => {
    const f = await fetch('/cars/manifest.json').then((r) => r.json())
    const { View } = await import('/src/view.ts'),
      { Race, tune } = await import('/src/race.ts')
    const v = new View(),
      g = new Race(tune(f.players.find((c) => c.id === 'hellcat')), f.traffic, 1043)
    await v.init(document.querySelector('canvas'), (e) => {
      throw e
    })
    await v.stage()
    if (packed) await v.preloadFleet(f, () => {})
    await v.select(g.car)
    await v.road(g, () => {})
    v.speedBlur = false
    const r = v.r
    window.take = async (id, kind) => {
      const i = g.rivals.findIndex((a) => g.cars[a.model].id === id)
      const player = id === 'hellcat',
        a = g.rivals[i],
        m = player ? g.car : g.cars[a.model],
        front = kind === 'front',
        far = kind === 'far',
        side = kind === 'side'
      const high = m.height > 2
      for (const other of g.rivals) other.z = 375
      const z = player ? 0 : far ? 68 : 16
      if (!player) Object.assign(a, { z, x: 0, yaw: 0, braking: kind === 'brake' ? 1 : 0 })
      Object.assign(g, { brake: kind === 'brake' ? 1 : 0, speed: 35, t: 5, dist: 208 })
      r.camera.cut()
      for (let j = 0; j < 7; j++) {
        v.play(g, 1 / 60)
        const c = r.camera
        c.position = side
          ? [8.2, high ? 2.3 : 1.35, -z + 4.3]
          : [1.5, high ? 2.08 : 1.25, -z + (front ? -1 : 1) * (high ? 9.4 : 7.05)]
        c.target = [0, m.height * 0.47, -z]
        c.fov = side ? 0.68 : high ? 0.7 : 0.52
        await new Promise(requestAnimationFrame)
        r.render(1 / 60)
      }
      const obj = player ? v.driver : far ? v.distant[i] : v.nearPool[a.model][0].object
      if (!obj.visible) throw Error(id + ' hidden')
      return {
        id,
        kind,
        draws: r.stats.scene.draws,
        textureBytes: r.stats.scene.textureBytes,
        joints: obj.model.joints,
        notes: obj.model.notes,
      }
    }
    return ['hellcat', ...f.traffic.slice(4).map((c) => c.id)]
  }, !!process.env.PACKED)
  const rows = []
  for (const id of process.argv.length > 2 ? process.argv.slice(2) : ids)
    for (const k of ['back', 'brake', 'side', 'front', 'far']) {
      if (id === 'hellcat' && k === 'far') continue
      const row = await p.evaluate(([id, k]) => window.take(id, k), [id, k])
      rows.push(row)
      console.log(id, k, row.draws, row.textureBytes)
      await p.screenshot({ path: dir + '/' + id + '-' + k + '.jpg', quality: 96 })
    }
  writeFileSync(dir + '/stats.json', JSON.stringify(rows, null, 2))
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  await server.close()
}
