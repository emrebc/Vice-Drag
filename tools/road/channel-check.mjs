// Fixed external camera. RaySynapse and the active game sky, no player or traffic.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const folder = '.local/road/channel',
  tag = process.env.TAG || 'after'
const W = Number(process.env.W) || 1280,
  H = Math.round((W * 9) / 16)
const output = folder + '/' + tag + '-' + W
await mkdir(output, { recursive: true })
const server = await createServer({
  configFile: false,
  cacheDir: folder + '/cache',
  server: { host: '127.0.0.1', port: 5307, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => console.log(e.text().slice(0, 170)))
  await page.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  if (process.env.MODEL)
    await page.route('**/road/4.glb', (r) => r.fulfill({ contentType: 'model/gltf-binary', path: process.env.MODEL }))
  await page.route('**/channel.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto(server.resolvedUrls.local[0] + 'channel.html')
  await page.setContent(
    '<!doctype html><base href="/"><link rel="icon" href="data:,"><body style="margin:0"><canvas style="width:100vw;height:100vh;display:block"></canvas>',
  )
  const info = await page.evaluate(async () => {
    const { View } = await import('/src/view.ts')
    const { streetlight } = await import('/src/streetlights.ts')
    const v = new View()
    v.quality = 'high'
    const canvas = document.querySelector('canvas')
    await v.init(canvas, (e) => console.error(e.message))
    const r = v.r
    await v.stage()
    v.contact.visible = false
    v.terrain[0].forEach((obj) => (obj.visible = false))
    for (const l of [...v.garageLights, ...v.stripes, ...v.chase, ...v.head, ...v.tail]) l.intensity = [0, 0, 0]
    const [road, bridge, ...city] = await Promise.all(
      ['road/deck.glb', 'road/4.glb', ...[2, 3, 1, 0].map((i) => 'world/' + i + '.glb')].map((f) => v.cache(f)),
    )
    const target = r.spawn(bridge),
      env = city.map((m) => [r.spawn(road), r.spawn(m)])
    const out = document.createElement('canvas')
    out.width = canvas.width
    out.height = canvas.height
    const ctx = out.getContext('2d', { willReadFrequently: true })
    const speed = 48,
      eye = 7.07 + (speed / 95) * 0.25
    const c = r.camera
    c.position = [0, 2.47, eye]
    c.target = [0, 0.15, -16]
    c.fov = 0.855 + (speed / 95) * 0.166
    window.capture = async (d, urban, cut, full) => {
      const z = 37.5 + eye - d
      target.position.z = z
      for (const [i, row] of env.entries())
        for (const obj of row) {
          obj.visible = urban
          obj.position.z = z + 192 * (2 - i)
        }
      for (const [i, l] of v.lights.entries()) {
        const { position, intensity } = streetlight(i, 4 * 192 + z)
        l.position = position
        l.intensity = urban ? intensity : [0, 0, 0]
      }
      if (cut) c.cut()
      for (let n = 0; n < (cut ? 5 : 1); n++) {
        await new Promise(requestAnimationFrame)
        r.render(1 / 60)
      }
      ctx.drawImage(canvas, 0, 0)
      const patch = document.createElement('canvas')
      patch.width = full ? out.width : Math.round(out.width * 0.46)
      patch.height = full ? out.height : Math.round(out.height * 0.48)
      patch.getContext('2d').drawImage(out, -Math.floor((out.width - patch.width) / 2), 0)
      return {
        png: patch.toDataURL('image/png').split(',')[1],
        draws: r.stats.scene.draws,
        vertexBytes: r.stats.scene.vertexBytes,
        texture: r.stats.scene.textureBytes,
      }
    }
    return { w: out.width, h: out.height, fov: c.fov, eye, speed }
  })
  console.log(info)
  assert.equal(info.w, W)
  const all = []
  async function frame(d, urban, cut, full) {
    const { png, ...stats } = await page.evaluate(([d, u, c, f]) => window.capture(d, u, c, f), [d, urban, cut, full])
    const path = (urban ? 'road' : 'clean') + '-' + d + '.png'
    await writeFile(output + '/' + path, Buffer.from(png, 'base64'))
    all.push({ d, urban, full, path, ...stats })
    if (cut) console.log(path, stats)
  }
  for (const d of [260, 150, 72, 38]) await frame(d, true, true, true)
  for (const start of [288, 166, 83]) {
    const n = Number(process.env.FRAMES) || 48
    for (let i = 0; i < n; i++) await frame(+(start - 0.8 * i).toFixed(1), false, !i, false)
  }
  assert.deepEqual(errors, [])
  await writeFile(output + '/run.json', JSON.stringify({ info, all }, null, 2))
} finally {
  await browser.close()
  await server.close()
}
