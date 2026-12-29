import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const root = '.local/bypass/'
const folder = root + (process.env.TURN || 'trial') + '/'
mkdirSync(folder, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5341, watch: null },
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
    const g = new Race(tune(f.players[0]), f.traffic, 97)
    await v.select(g.car)
    await v.road(g, () => {})
    v.motion = true
    v.speedBlur = false
    const r = v.r
    g.speed = 48
    g.x = 0
    for (const [i, a] of g.rivals.entries()) {
      a.z = [40, 70, 114, 146, 196, 234][i] ?? 400
      a.x = [-3.8, 3.8, -7.6, 7.6, 0, -3.8][i] ?? 0
      a.yaw = 0
    }
    // Fixed scene load and camera. Presentation timing is sampled using
    // requestAnimationFrame, independently of the chosen simulation step.
    window.sweep = async (begin, end, mode) => {
      v.mode = mode
      r.resetHistory()
      const samples = []
      let last = await new Promise(requestAnimationFrame)
      for (let d = begin - 48; d < end; d += 2) {
        g.dist = d - 36
        g.t = d / 48
        v.play(g, 2 / 48)
        r.render(2 / 48)
        const now = await new Promise(requestAnimationFrame)
        if (d >= begin) samples.push({ d, ms: now - last, draws: r.stats.scene.draws })
        last = now
      }
      const sorted = samples.map((x) => x.ms).sort((a, b) => a - b)
      const mean = sorted.reduce((s, x) => s + x, 0) / sorted.length
      return {
        begin,
        end,
        mode,
        mean,
        fps: 1000 / mean,
        p95: sorted[Math.floor(sorted.length * 0.95)],
        max: sorted.at(-1),
        samples,
      }
    }
    window.capture = async (d, mode, profile) => {
      g.dist = d - 36
      g.t = d / 48
      v.mode = mode
      r.resetHistory()
      for (let j = 0; j < 9; j++) {
        v.play(g, 1 / 60)
        if (profile) {
          // Inspection camera only. Keep the game limited to two driving views.
          r.camera.position = [86, 7, -18]
          r.camera.target = [0, -7, -104]
          r.camera.fov = 0.718
        }
        r.render(1 / 60)
        await new Promise(requestAnimationFrame)
      }
      return {
        d,
        mode,
        profile,
        camera: [r.camera.position.x, r.camera.position.y, r.camera.position.z],
        draws: r.stats.scene.draws,
        memory: r.stats.memory,
        textures: r.stats.scene.textureBytes,
        triangles: r.stats.scene.triangles,
      }
    }
  })
  const results = []
  const samples = process.argv.slice(2)
  for (const raw of samples.length
    ? samples
    : [
        '2200',
        '2370',
        '2480',
        '2550',
        '2630',
        '2710',
        '2770',
        '2840',
        '2914',
        '2965',
        '3000',
        '3050',
        '3120',
        '3180',
        '3255',
        '3312',
        '3490',
        '6030',
        '2550h',
        '2914h',
        '3120h',
        '2400',
        '2510',
        '2750',
        '2947',
        '2965h',
        '3270',
        '3105h',
        '3375',
        '3484h',
      ]) {
    const frame = await page.evaluate(
      (x) => window.capture(parseInt(x), Number(x.endsWith('h')), x.endsWith('s')),
      raw,
    )
    results.push(frame)
    console.log(raw, frame.draws, frame.memory, frame.textures)
    await page.screenshot({ path: folder + raw + '.jpg', quality: 97 })
    writeFileSync(folder + 'results.json', JSON.stringify(results, null, 2))
  }
  if (process.env.SWEEP) {
    const rows = []
    for (const [a, b, mode] of [
      [960, 2200, 0],
      [2240, 3540, 0],
      [2240, 3540, 1],
      [3264, 5376, 0],
      [3264, 5376, 1],
    ]) {
      if (process.env.SWEEP === 'bridge' && a !== 3264) continue
      const row = await page.evaluate(([a, b, m]) => window.sweep(a, b, m), [a, b, mode])
      rows.push(row)
      const { samples, ...summary } = row
      console.log(summary)
      writeFileSync(folder + 'stats.json', JSON.stringify(rows, null, 2))
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
