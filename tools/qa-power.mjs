// Render every model under boost and on lift using RaySynapse, with sound.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const dir = '.local/dynamics/power/'
mkdirSync(dir, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5298, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
})
const p = await b.newPage({ viewport: { width: 976, height: 548 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 150))
})
try {
  await p.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  await p.goto('http://127.0.0.1:5298/cars/manifest.json')
  await p.setContent(
    '<!doctype html><base href="/"><style>body{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>',
  )
  await p.evaluate(async () => {
    const { View } = await import('/src/view.ts')
    const { Sound } = await import('/src/audio.ts')
    const { Race, tune } = await import('/src/race.ts')
    const f = await fetch('/cars/manifest.json').then((r) => r.json())
    const sound = new Sound(),
      v = new View()
    await Promise.all([sound.init(), v.init(document.querySelector('canvas'), (e) => console.error(e))])
    sound.menu = false
    sound.unlock()
    await v.stage()
    let g, events
    window.drive = async (i, boost) => {
      if (boost) {
        events = []
        sound.silence()
        g = new Race(tune(f.players[i]), f.traffic, 17)
        g.onEvent = (k, n, s) => {
          events.push(k)
          v.fx.event(g, k, s, n)
          sound.effect(k, n, s)
        }
        await Promise.all([v.select(g.car), sound.prepare(g.car)])
        await v.road(g, () => {})
        for (const a of g.rivals) a.z = 280
        g.gear = Math.min(4, g.car.gears)
        g.speed = g.car.top * 0.155
        g.gas = 1
        g.dist = 210
        sound.start(g.car)
        v.r.camera.cut()
      }
      for (let frame = 0; frame < (boost ? 22 : 7); frame++) {
        for (let f = 0; f < 2; f++) g.tick({ turn: 0, gas: +boost, brake: 0, boost })
        v.play(g, 1 / 60)
        const c = v.r.camera
        c.position = [0.82, 0.875, 5.75]
        c.target = [0, 0.49, 1.58]
        c.fov = 0.492
        sound.update(g, c)
        sound.frame(1 / 60)
        await new Promise(requestAnimationFrame)
        v.r.render(1 / 60)
      }
      return {
        id: g.car.id,
        events,
        status: sound.bus.state.status,
        issues: sound.bus.problems,
        ready: !!sound.motor,
        jet: !!sound.jet,
      }
    }
  })
  const gallery = [],
    audit = []
  for (let i = 0; i < 12; i++) {
    for (const boost of [true, false]) {
      const info = await p.evaluate((args) => window.drive(...args), [i, boost])
      const bytes = await p.screenshot({ path: dir + info.id + '-' + +boost + '.png' })
      console.log(info.id, boost, info.events, info.status, info.issues)
      assert.ok(info.ready)
      assert.equal(info.jet, boost)
      assert.deepEqual(info.issues, [])
      assert.equal(info.status, 'playing')
      if (!boost) assert.equal(info.events.includes('pop'), i !== 11)
      const crop = await sharp(bytes)
        .extract({ left: 80, top: 210, width: 770, height: 322 })
        .resize(468, 196)
        .png()
        .toBuffer()
      gallery.push({ left: (i % 2) * 946 + (boost ? 0 : 470), top: Math.floor(i / 2) * 202, input: crop })
      audit.push(info)
    }
  }
  assert.deepEqual(errors, [])
  writeFileSync(dir + 'audit.json', JSON.stringify(audit, null, 2))
  await sharp({ create: { width: 1884, height: 1206, channels: 3, background: '#0f1523' } })
    .composite(gallery)
    .jpeg({ quality: 94 })
    .toFile(dir + 'pairs.jpg')
} finally {
  await b.close()
  await server.close()
}
