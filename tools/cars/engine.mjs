// Use the same renderer, light rig, sky and vehicle loader as the running development server.
// The blank test document is fulfilled in memory. It does not start a driving session.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'

const base = 'http://127.0.0.1:' + (process.env.PORT || 5281)
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const folder = '.local/cars/'
mkdirSync(folder, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1050, height: 632 } })
  const problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  await page.route(base + '/favicon.ico', (r) => r.fulfill({ status: 204 }))
  await page.goto(base + '/cars/manifest.json')
  await page.setContent(
    '<!doctype html><base href="/"><link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )
  const ids = await page.evaluate(async () => {
    const { View } = await import('/src/view.ts')
    const data = await fetch('/cars/manifest.json').then((x) => x.json())
    const view = (window.inspectView = new View())
    view.quality = 'medium'
    await view.init(document.querySelector('canvas'), (err) => console.error(err.message))
    window.inspectVehicles = [...data.players, ...data.traffic]
    return window.inspectVehicles.map((m) => m.id)
  })
  const selection = process.argv.slice(2)
  const targets = selection.length ? selection : ids
  const columns = Math.min(4, Math.ceil(Math.sqrt(targets.length)))
  const panels = []
  for (const [i, id] of targets.entries()) {
    assert(ids.includes(id), 'Unknown vehicle ' + id)
    const stats = await page.evaluate(async (id) => {
      const view = window.inspectView
      const item = window.inspectVehicles.find((c) => c.id === id)
      await view.select(item)
      const r = view.r
      r.camera.position = [0.59, 1.68, 5.24]
      r.camera.target = [0, 0.69, 1.32]
      r.camera.fov = 0.588
      for (let j = 0; j < 16; j++) {
        await new Promise(requestAnimationFrame)
        r.render(0.016)
      }
      return { materials: [...view.driver.model.materials], bytes: r.stats.textures.gpuBytes }
    }, id)
    assert(
      stats.materials.includes('tail') && stats.materials.includes('plate'),
      'Required materials missing on ' + id,
    )
    assert.deepEqual(problems, [])
    const capture = await page.screenshot({ path: folder + 'engine-' + id + '.jpg', quality: 96 })
    const input = await sharp(capture).resize(525).png().toBuffer()
    panels.push({ input, left: (i % columns) * 525, top: Math.floor(i / columns) * 316 })
    console.log(id, stats.materials.length, 'materials imported,', stats.bytes, 'texture bytes in scene')
  }
  await sharp({
    create: {
      width: 525 * columns,
      height: 316 * Math.ceil(targets.length / columns),
      channels: 3,
      background: '#0c0e1c',
    },
  })
    .composite(panels)
    .jpeg({ quality: 94 })
    .toFile(folder + 'night.jpg')
} finally {
  await browser.close()
}
