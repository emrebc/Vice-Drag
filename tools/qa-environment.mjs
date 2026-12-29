// Render the game's chase camera at a fixed time from the development server.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  cacheDir: '.local/qa-environment/vite',
  server: { host: '127.0.0.1', port: 5294, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const base = server.resolvedUrls.local[0].replace(/\/$/, '')
const tag = process.env.TAG || 'latest',
  folder = '.local/qa-environment/' + tag
await mkdir(folder, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(String(r.status()) + ' ' + r.url())
  })
  await page.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  await page.goto(base + '/cars/manifest.json')
  await page.setContent(
    '<!doctype html><base href="/"><link rel="icon" href="data:,"><body style="margin:0"><canvas style="width:100vw;height:100vh;display:block"></canvas>',
  )
  console.log(
    await page.evaluate(async () => {
      const { View } = await import('/src/view.ts')
      const { Race, tune } = await import('/src/race.ts')
      const data = await fetch('/cars/manifest.json').then((r) => r.json())
      const v = (window.v = new View())
      v.quality = 'high'
      await v.init(document.querySelector('canvas'), (e) => console.error(e.message))
      const car = tune(data.players[0]),
        g = (window.g = new Race(car, data.traffic))
      const t = performance.now()
      await v.stage()
      await v.select(car)
      await v.road(g, () => {})
      v.play(g, 0.016)
      v.r.render(0.016)
      return {
        gpu: v.r.stats.textures,
        loadMs: Math.round(performance.now() - t),
        w: v.r.stats.width,
        h: v.r.stats.height,
      }
    }),
  )
  const motion = await page.evaluate(async () => {
    g.dist = 114
    const result = []
    for (const t of [0, 2, 10, 50, 80, 146]) {
      g.t = t
      for (let i = 0; i < 3; i++) {
        await new Promise(requestAnimationFrame)
        v.play(g, 0.016)
        v.r.render(0.016)
      }
      const wheel = v.r.objects.find((o) => o.visible && o.model.joints.includes('Carriage0'))
      const hub = wheel.joint('Bearing').position
      let error = 0,
        tilt = 0
      for (let n = 0; n < 36; n++) {
        const start = (n * Math.PI) / 18
        const offset = { position: [24 * Math.cos(start), 24 * Math.sin(start), 0] }
        const pt = wheel.joint('Carriage' + n, offset)
        const delta = pt.position.map((x, i) => x - hub[i])
        error = Math.max(error, Math.abs(24 - Math.hypot(...delta)))
        tilt = Math.max(tilt, Math.abs(pt.rotation[0]), Math.abs(pt.rotation[2]))
      }
      const sail = wheel.joint('Sail0').rotation
      result.push({ time: t, error, tilt, sail, light: wheel.joint('Cycle').rotation })
    }
    return result
  })
  console.log('Marina', JSON.stringify(motion))
  await writeFile(folder + '/motion.json', JSON.stringify(motion, null, 2))
  assert.ok(motion.every((r) => r.error < 0.001 && r.tilt < 0.001))
  assert.ok(motion[0].sail[2] !== motion[3].sail[2])
  if (!process.env.MOTION_ONLY) {
    const metrics = [],
      places = [0, 65, 114, 152, 156, 170, 235, 318, 372, 494, 555, 620, 742, 791, 971, 1077, 1600, 1894, 2123]
    const samples = places.flatMap((d) => [0, 1].map((m) => [d, m, 2]))
    for (const d of [114, 494]) samples.push([d, 0, 6])

    for (const [d, m, t] of samples) {
      const item = await page.evaluate(
        async ([d, m, t]) => {
          g.dist = d
          g.t = t
          g.speed = 51
          v.mode = m
          v.fov = 0.855 + (g.speed / 95) * 0.166
          v.r.camera.cut()
          for (let i = 0; i < 6; i++) {
            await new Promise(requestAnimationFrame)
            v.play(g, 0.016)
            v.r.render(0.016)
          }
          const sc = v.r.stats.scene
          const active = v.terrain
            .filter((l) => l[0].visible)
            .map((l) => [
              l[0].position.z,
              l.findIndex((x, i) => i >= 1 && i < 5 && x.visible) - 1,
              l.findIndex((x, i) => i >= 5 && x.visible) - 5,
            ])
          return {
            objects: sc.objects,
            models: sc.models,
            draws: sc.draws,
            tex: sc.textureBytes,
            locations: v.locations,
            active,
          }
        },
        [d, m, t],
      )
      const image = await page.screenshot({ path: folder + '/' + d + '-' + m + '-' + t + '.jpg', quality: 96 })
      const data = await sharp(image).greyscale().raw().toBuffer()
      let clipped = 0,
        dark = 0
      for (const px of data) {
        if (px >= 250) clipped++
        if (px < 4) dark++
      }
      metrics.push({
        d,
        m,
        t,
        ...item,
        clipped: +((clipped / data.length) * 100).toFixed(3),
        dark: +((dark / data.length) * 100).toFixed(3),
      })
      for (const [z, c, h] of item.active) {
        assert.ok(c >= 0 && h >= 0)
      }
      if (!m) console.log(d, item.active.length, item.objects, metrics.at(-1).clipped)
    }
    const scan = await page.evaluate(async () => {
      const pairs = new Set()
      let maxgap = 0,
        minAhead = 1e9,
        minBehind = 1e9,
        bad = 0
      for (let i = 0; i < 228; i++)
        for (const delta of [0, 13.95, 14.05, 95, 135.9, 136.1, 191.95]) {
          const travel = 192 * (i + 1) + delta
          v.street(travel, false)
          const rows = v.terrain.filter((row) => row[0].visible).sort((a, b) => b[0].position.z - a[0].position.z)
          for (const [k, row] of rows.entries()) {
            const c = row.findIndex((x, j) => j >= 1 && j < 5 && x.visible) - 1
            const h = row.findIndex((x, j) => j >= 5 && x.visible) - 5
            if (c < 0 || h < 0 || row.filter((x) => x.visible).length !== 3) bad++
            pairs.add(c + '/' + h)
            if (k) maxgap = Math.max(maxgap, Math.abs(rows[k - 1][0].position.z - row[0].position.z - 192))
          }
          minAhead = Math.min(minAhead, 192 - rows.at(-1)[0].position.z)
          minBehind = Math.min(minBehind, rows[0][0].position.z)
        }
      return { maxgap, minAhead, minBehind, pairs: pairs.size, bad }
    })
    console.log(scan, errors)
    await writeFile(folder + '/stats.json', JSON.stringify({ scan, errors, metrics }, null, 2))
    assert.equal(scan.bad, 0)
    assert.ok(scan.maxgap < 0.001)
    assert.equal(scan.pairs, 24)
    assert.deepEqual(errors, [])
    for (const m of [0, 1]) {
      const comp = await Promise.all(
        places.map(async (d, i) => ({
          input: await sharp(folder + '/' + d + '-' + m + '-2.jpg')
            .resize(480, 270)
            .toBuffer(),
          left: (i % 4) * 480,
          top: Math.floor(i / 4) * 270,
        })),
      )
      await sharp({
        create: { width: 1920, height: Math.ceil(places.length / 4) * 270, channels: 3, background: '#000' },
      })
        .composite(comp)
        .jpeg({ quality: 92 })
        .toFile(folder + '/grid-' + m + '.jpg')
    }
  }
} finally {
  await browser.close()
  await server.close()
}
