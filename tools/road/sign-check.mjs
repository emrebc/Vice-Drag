// Render the game's chase camera at a fixed time from the development server.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { createServer } from 'vite'
import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP, KHRMaterialsEmissiveStrength, KHRMaterialsUnlit } from '@gltf-transform/extensions'
const server = await createServer({
  configFile: false,
  cacheDir: '.local/road/signs/cache',
  server: { host: '127.0.0.1', port: 5297, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const base = server.resolvedUrls.local[0].replace(/\/$/, '')
const tag = process.env.TAG || 'after',
  folder = '.local/road/signs'
const io = new NodeIO().registerExtensions([EXTTextureWebP, KHRMaterialsEmissiveStrength, KHRMaterialsUnlit])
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
  if (process.env.MODELS || tag === 'control') {
    await page.route(/road\/[0235]\.glb/, async (r) => {
      const path = (process.env.MODELS || 'public/road') + '/' + r.request().url().split('/').pop()
      const contentType = 'model/gltf-binary'
      if (tag !== 'control') return r.fulfill({ contentType, path })
      // Isolate the original printed faces in memory, with no frames, backing or supports.
      const doc = await io.read(path)
      for (const mesh of doc.getRoot().listMeshes())
        for (const p of mesh.listPrimitives()) {
          if (!/^(Through|Connector|Tab|Fascia)$/.test(p.getMaterial().getName())) mesh.removePrimitive(p)
        }
      return r.fulfill({ contentType, body: Buffer.from(await io.writeBinary(doc)) })
    })
  }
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

  const positions = process.env.PLACES?.split(',').map(Number) || [315, 248, 220, 194, 165, 142, 118, 98, 71, 49, 28]
  for (const id of (process.env.SIGNS || '0').split(',').map(Number)) {
    for (const distance of positions) {
      const info = await page.evaluate(
        async ({ id, distance }) => {
          const k = [6, -1, 2, 3, -1, 5][id],
            z = [50.974, 0, 63.705, 95.974, 0, 87.546][id]
          g.dist = 192 * k + z + 7.07 - distance - 36
          g.speed = 0
          g.t = 5.18
          v.fov = 0.9
          v.play(g, 0.016)
          v.r.camera.fov = 0.9
          for (const [i, row] of v.terrain.entries())
            for (let j = 5; j < row.length; j++) row[j].visible = j === id + 5 && i === k % 4
          v.r.camera.cut()
          for (let i = 0; i < 5; i++) {
            await new Promise(requestAnimationFrame)
            v.r.render(0.016)
          }
          return {
            x: v.r.camera.position.x,
            y: v.r.camera.position.y,
            z: v.r.camera.position.z,
            sign: v.terrain[k % 4][id + 5].position.z,
            draws: v.r.stats.scene.draws,
          }
        },
        { distance, id },
      )
      const file = folder + '/' + tag + '-' + id + '-' + distance
      const shot = await page.screenshot()
      if (process.env.FULL || [248, 98, 28].includes(distance))
        await sharp(shot)
          .jpeg({ quality: 94 })
          .toFile(file + '-full.jpg')
      const width = Math.min(1920, 2 * Math.ceil(16800 / distance))
      await sharp(shot)
        .extract({ left: 960 - width / 2, top: 0, width, height: 520 })
        .png()
        .toFile(file + '.png')
      console.log(id, distance, info.sign, info.draws)
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
