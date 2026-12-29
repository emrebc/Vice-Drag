// Render the game's chase camera at a fixed time from the development server.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  cacheDir: '.local/road/vite',
  server: { host: '127.0.0.1', port: 5378, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const base = server.resolvedUrls.local[0].replace(/\/$/, '')
const tag = process.env.TAG || 'drive',
  folder = '.local/road'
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
  page.on('console', (m) => console.log(m.text().slice(0, 180)))
  if (process.env.DECK)
    await page.route('**/road/deck.glb', (r) =>
      r.fulfill({ contentType: 'model/gltf-binary', path: process.env.DECK }),
    )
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
      await v.init(document.querySelector('canvas'), (e) => console.log(e.message))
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
  const positions = process.env.PLACES?.split(',').map(Number) || [0, 11, 87, 146]
  for (const dist of positions) {
    await page.evaluate(async (d) => {
      g.dist = d
      v.play(g, 0.016)
      v.r.camera.cut()
      for (let i = 0; i < 20; i++) {
        await new Promise(requestAnimationFrame)
        v.r.render(0.016)
      }
    }, dist)
    const shot = await page.screenshot({ path: folder + '/' + tag + '-' + dist + '.png' })
    const meta = await sharp(shot).metadata()
    assert.equal(meta.width, 1920)
    const patch = await sharp(shot)
      .extract({ left: 258, top: 756, width: 410, height: 320 })
      .greyscale()
      .raw()
      .toBuffer()
    const diffs = [1, 4, 24].map((k) => {
      let sum = 0,
        n = 0
      for (let i = 0; i < patch.length - k; i++)
        if (i % 410 < 410 - k) {
          sum += Math.abs(patch[i] - patch[i + k])
          n++
        }
      return (sum / n).toFixed(2)
    })
    console.log(dist, diffs)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
