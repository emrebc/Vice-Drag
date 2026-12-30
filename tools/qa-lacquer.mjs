import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
const root = '.local/lacquer/'
const folder = root + (process.env.TURN || 'trial') + '/'
mkdirSync(folder, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5357, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 550))
  })
  await page.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  await page.goto(server.resolvedUrls.local[0] + 'fleet/index.json')
  await page.setContent(
    '<!doctype html><title>Vice Drag</title><base href="/"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )

  await page.evaluate(async () => {
    const { View } = await import('/src/view.ts')
    const { Race, tune } = await import('/src/race.ts')
    const v = new View(),
      f = await fetch('/cars/manifest.json').then((r) => r.json())
    await v.init(document.querySelector('canvas'), (e) => console.error(e))
    await Promise.all([v.stage(), v.preloadFleet(f, () => {})])
    const r = v.r
    v.speedBlur = false
    let g
    window.choose = async (id) => {
      g = new Race(tune(f.players.find((p) => p.id === id)), f.traffic, 97)
      g.speed = 48
      for (const [i, a] of g.rivals.entries()) {
        a.z = [40, 70, 114, 146, 196, 234][i] ?? 400
        a.x = [-3.8, 3.8, -7.6, 7.6, 0, -3.8][i] ?? 0
        a.yaw = 0
      }
      await v.select(g.car)
      await v.road(g, () => {})
      const m = v.driver.model.material('paint')
      return {
        id,
        triangles: g.car.triangles,
        coat: m.coat,
        rough: m.lobes.coatRoughness,
        normal: m.normalScale,
      }
    }
    window.finish = (finish) => v.coating(finish)
    window.photo = async (name) => {
      const studio = ['rear', 'front', 'detail'].includes(name)
      if (studio) v.garage()
      else {
        v.mode = Number(name.endsWith('h'))
        g.dist = parseInt(name) - 36
        g.t = parseInt(name) / 48
      }
      v.angle = name === 'front' ? -1.59 : 0
      v.fov = 0.855 + (48 / 95) * 0.166
      r.resetHistory()
      for (let n = 0; n < 9; n++) {
        if (studio) v.pose(0)
        else v.play(g, 1 / 60)
        if (name === 'detail') {
          r.camera.position = [-2.6, 1.68, -3.13]
          r.camera.target = [-0.36, 0.69, -1.26]
          r.camera.fov = 0.435
        }
        r.render(1 / 60)
        await new Promise(requestAnimationFrame)
      }
      const s = r.stats.scene
      return {
        draws: s.draws,
        vertexBytes: s.vertexBytes,
        indexBytes: s.indexBytes,
        textures: s.textureBytes,
      }
    }
    window.bench = async (d, mode, finish, count) => {
      window.finish(finish)
      v.mode = mode
      r.resetHistory()
      const samples = []
      let last = await new Promise(requestAnimationFrame)
      for (let j = -24; j < count; j++) {
        g.dist = d - 36 + 2 * j
        g.t = (g.dist + 36) / 48
        v.play(g, 2 / 48)
        r.render(2 / 48)
        const now = await new Promise(requestAnimationFrame)
        if (j >= 0) samples.push(now - last)
        last = now
      }
      return { d, mode, finish, draws: r.stats.scene.draws, samples }
    }
  })
  const photos = [],
    measure = []
  const ids =
    process.env.CARS?.split(',') ??
    JSON.parse(readFileSync('public/cars/manifest.json')).players.map((c) => c.id)
  for (const id of ids) {
    console.log(await page.evaluate((id) => window.choose(id), id))
    for (const finish of (process.env.FINISH || '0').split(',').map(Number)) {
      await page.evaluate((m) => window.finish(m), finish)
      if (!process.env.BENCH)
        for (const name of process.argv.length > 2
          ? process.argv.slice(2)
          : ['rear', 'front', 'detail', '45', '118', '120h', '2500', '3737', '5222']) {
          const stats = await page.evaluate((name) => window.photo(name), name)
          photos.push({ id, finish, name, ...stats })
          console.log(id, finish, name, stats.draws)
          await page.screenshot({ path: folder + id + '-' + finish + '-' + name + '.jpg', quality: 97 })
          writeFileSync(folder + 'photos.json', JSON.stringify(photos))
        }
    }
    if (process.env.BENCH)
      for (const [d, mode] of [
        [38, 0],
        [400, 1],
        [2496, 0],
        [3630, 0],
      ]) {
        for (const finish of [0, 1, 2, 3, 4]) {
          const a = await page.evaluate(
            (args) => window.bench(...args),
            [d, mode, finish, Number(process.env.BENCH)],
          )
          console.log(
            id,
            d,
            mode,
            finish,
            ((1000 * a.samples.length) / a.samples.reduce((a, b) => a + b)).toFixed(2),
            a.draws,
          )
          measure.push({ id, ...a })
          writeFileSync(folder + 'measure.json', JSON.stringify(measure))
        }
      }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
