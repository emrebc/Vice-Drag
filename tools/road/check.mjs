// Independent image review of the road GLBs in RaySynapse WebGPU.
import { roadLights } from './test-lights.mjs'
import { stripTypeScriptTypes } from 'node:module'
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile, mkdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP, KHRMaterialsEmissiveStrength, KHRMaterialsUnlit } from '@gltf-transform/extensions'
import assert from 'node:assert/strict'
import { inspectDeck, inspectPrimitive, inspectSigns } from './inspect.mjs'

const io = new NodeIO().registerExtensions([KHRMaterialsEmissiveStrength, EXTTextureWebP, KHRMaterialsUnlit])
const files = ['deck', 0, 1, 2, 3, 4, 5].filter(
  (v, i) => !process.env.DECK_ONLY || i === 0 || (i === 1 && process.env.SIGN),
)
const dir = '.local/road'
await mkdir(dir, { recursive: true })
for (const name of files) {
  const url = 'public/road/' + name + '.glb'
  const doc = await io.read(url),
    root = doc.getRoot()
  let minZ = Infinity,
    maxZ = -Infinity,
    maxX = 0,
    tris = 0,
    vertices = 0,
    groups = 0
  for (const m of root.listMeshes())
    for (const p of m.listPrimitives()) {
      inspectPrimitive(name, p)
      const positions = p.getAttribute('POSITION')
      const min = positions.getMin([]),
        max = positions.getMax([])
      assert(min.every(Number.isFinite) && max.every(Number.isFinite))
      maxX = Math.max(maxX, Math.abs(min[0]), Math.abs(max[0]))
      minZ = Math.min(minZ, min[2])
      maxZ = Math.max(maxZ, max[2])
      tris += p.getIndices().getCount() / 3
      vertices += positions.getCount()
      groups++
    }
  inspectSigns(name, root)
  if (name === 'deck') {
    await inspectDeck(root, (await io.read('public/road/walls.glb')).getRoot())
    assert.equal(minZ, -192)
    assert(Math.abs(maxZ) < 1e-5)
  }
  assert(minZ >= -192 && maxZ <= 1e-5 && maxX <= 13, name + ' exceeds section bounds')
  console.log(name, { minZ, maxZ, maxX, tris, vertices, groups, bytes: (await stat(url)).size })
}
if (process.env.NO_SCREENSHOTS) process.exit()
const server = createServer(async (req, res) => {
  const id = req.url.split('?')[0]
  if (id === '/') {
    res.setHeader('Content-Type', 'text/html')
    return res.end(
      '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><body style="margin:0;background:#000"><canvas style="display:block;width:100vw;height:100vh"></canvas>',
    )
  }
  if (id === '/sky.js') {
    res.setHeader('Content-Type', 'text/javascript')
    return res.end(stripTypeScriptTypes(await readFile('src/sky.ts', 'utf8')))
  }
  if (!/^\/(road|world|node_modules\/raysynapse\/dist)\//.test(id) || id.includes('..')) {
    res.writeHead(404)
    return res.end()
  }
  const file = !id.startsWith('/node_modules/') ? 'public' + id : '.' + id
  try {
    const bytes = await readFile(file)
    res.writeHead(200, {
      'Content-Type':
        {
          '.wasm': 'application/wasm',
          '.js': 'text/javascript',
          '.json': 'application/json',
          '.glb': 'model/gltf-binary',
        }[path.extname(file)] || 'application/octet-stream',
    })
    res.end(bytes)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('console', (msg) => console.log(msg.text().slice(0, 500)))
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('http://127.0.0.1:' + server.address().port + '/')
  await page.evaluate(
    async ({ files, quality, exposure, city, lights }) => {
      const { createRenderer } = await import('/node_modules/raysynapse/dist/index.js')
      const { midnight } = await import('/sky.js')
      const renderer = await createRenderer({
        canvas: document.querySelector('canvas'),
        quality,
        sky: midnight(),
        skyOptions: { rotation: -Math.PI / 2 },
        lighting: { direction: [-0.4, 0.64, 0.45], radiance: [0.32, 0.38, 0.68], exposure: exposure || 1.07 },
        effects: {
          fog: { extinction: 0.0027, albedo: [0.42, 0.36, 0.85], ambientScale: 0.32, distance: 320 },
          exposure: { mode: 'manual' },
          finish: { sharpen: 0.36, bloom: 0.089, bloomFilter: 'pyramid', contrast: 1.13, saturation: 1.14 },
        },
        pipeline: { diffuseGrid: false, outputPass: true, bloomPyramid: true },
      })
      window.renderer = renderer
      const models = []
      for (const name of files) {
        const m = await renderer.load('/road/' + name + '.glb')
        if (m.notes.length) throw Error(name + ' import notes: ' + JSON.stringify(m.notes))
        for (const tag of m.materials) if (/^(Through|Connector|Tab)$/.test(tag)) m.material(tag).unlit = true
        models.push(m)
      }
      if (city) {
        for (let s = 0; s < files.length - 1; s++) {
          const id = [0, 1, 2, 3, 1, 0][s]
          const city = await renderer.load('/world/' + id + '.glb')
          for (const tag of city.materials) if (/^costa\.[a-z]/.test(tag)) city.material(tag).unlit = true
          renderer.spawn(city, { position: [0, 0, -192 * s] })
        }
      }
      const [deck, ...landmarks] = models
      const walls = await renderer.load('/road/walls.glb')
      for (let j = 0; j < Math.max(1, landmarks.length); j++)
        for (const m of [deck, walls]) renderer.spawn(m, { position: [0, 0, -192 * j] })
      landmarks.forEach((m, i) => renderer.spawn(m, { position: [0, 0, -192 * i] }))
      window.lamps = lights.map((l) => renderer.addLight(l))
      renderer.camera.position = [0, 2.4, -1]
      renderer.camera.target = [0, 1, -15]
      renderer.camera.fov = 0.91
      await renderer.ready
      window.framesDrawn = 0
      renderer.start(() => window.framesDrawn++)
    },
    {
      files,
      lights: roadLights(0, Math.max(1, files.length - 1)),
      quality: process.env.QUALITY || 'low',
      exposure: Number(process.env.EXPOSURE),
      city: !!process.env.CITY,
    },
  )
  await page.waitForFunction(() => window.framesDrawn > 7)
  const places = process.env.PLACES
    ? process.env.PLACES.split(',').map(Number)
    : [1, 36, 192, 384, 576, 768, 1005]
  for (const z of places) {
    await page.evaluate(
      ({ z, lights }) => {
        const r = window.renderer
        r.camera.position = [0, 2.4, -z]
        r.camera.target = [0, 1, -14 - z]
        for (const [i, { position, intensity }] of lights.entries()) {
          window.lamps[i].position = position
          window.lamps[i].intensity = intensity
        }
        r.camera.cut()
      },
      { z, lights: roadLights(z, Math.max(1, files.length - 1)) },
    )
    const before = await page.evaluate(() => window.framesDrawn)
    await page.waitForFunction((start) => window.framesDrawn > start + 10, before)
    await page.screenshot({ path: dir + '/road-' + z + '.png' })
  }
  assert.deepEqual(errors, [])
  console.log(await page.evaluate(() => renderer.stats.textures))
} finally {
  await browser.close()
  server.close()
}
