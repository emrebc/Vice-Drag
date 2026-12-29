import { roadLights } from '../road/test-lights.mjs'
import { stripTypeScriptTypes } from 'node:module'
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import assert from 'node:assert/strict'
import { EXTTextureWebP, KHRMaterialsUnlit, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions'
const io = new NodeIO().registerExtensions([EXTTextureWebP, KHRMaterialsEmissiveStrength, KHRMaterialsUnlit])
const names = [0, 1, 2, 3]
for (const id of [...names, 'spokes', 'lens']) {
  const model = await io.read('public/world/' + id + '.glb')
  let minX = 1e4,
    minZ = 1e4,
    maxZ = -1e4,
    tris = 0
  const promenade = [new Set(), new Set()]
  const palmRoots = [0, 0]
  for (const mesh of model.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      const attr = p.getAttribute('POSITION')
      assert.equal(attr.getCount(), p.getAttribute('NORMAL').getCount())
      assert.equal(attr.getCount(), p.getAttribute('TEXCOORD_0').getCount())
      const indices = p.getIndices().getArray()
      assert.equal(indices.length % 3, 0)
      assert(indices.every((n) => n < attr.getCount()))
      tris += indices.length / 3
      const a = p.getAttribute('POSITION').getArray()
      const material = p.getMaterial().getName()
      const warmGlass = material === 'costa.22'
      for (let i = 0; i < a.length; i += 3) {
        assert(Number.isFinite(a[i + 1]))
        if (material === 'costa.bark' && Math.abs(a[i + 1] + 2.4) < 0.001)
          palmRoots[Number(Math.abs(a[i]) > 25)]++
        if (warmGlass && Math.abs(Math.abs(a[i]) - 17.5) < 0.3 && a[i + 1] > 1.7 && a[i + 1] < 2.3) {
          promenade[Number(a[i] > 0)].add(Math.round(-a[i + 2]))
          assert(a[i + 1] >= 1.8399 && a[i + 1] <= 2.0301)
        }
        minX = Math.min(minX, Math.abs(a[i]))
        minZ = Math.min(minZ, a[i + 2])
        maxZ = Math.max(maxZ, a[i + 2])
      }
    }
  console.log(id, { minX, minZ, maxZ, tris })
  if (id === 'spokes') {
    const joints = model.getRoot().listSkins()[0].listJoints()
    assert.equal(joints.length, 43)
    assert.equal(joints.filter((j) => j.getName().startsWith('Carriage')).length, 36)
    assert.equal(joints.filter((j) => j.getName().startsWith('Sail')).length, 4)
    assert(tris > 16000 && tris < 22000)
    const used = new Set()
    for (const p of model.getRoot().listMeshes()[0].listPrimitives()) {
      const indices = p.getAttribute('JOINTS_0').getArray(),
        weights = p.getAttribute('WEIGHTS_0').getArray()
      for (let i = 0; i < indices.length; i += 4) {
        const j = indices[i]
        assert(j >= 1 && j < 43)
        assert.equal(weights[i], 255)
        used.add(j)
      }
    }
    assert.equal(used.size, 42)
    continue
  }
  if (typeof id === 'string') {
    assert(tris >= 600 && tris <= 3500)
    continue
  }
  // Each trunk starts at pavement level, with two base vertices per face.
  // Street palms have nine faces around the trunk and background palms six.
  const palms = [palmRoots[0] / 18, palmRoots[1] / 12]
  assert.deepEqual(palms, [[19, 15], [14, 0], [17, 19], [13, 0]][id], 'Palm counts in district ' + id)
  assert(tris > [60000, 45000, 60000, 50000][id] && tris < 150000)
  assert.deepEqual(promenade, [new Set([31, 76, 130, 173]), new Set([5, 54, 99, 149])])
  assert(minX >= 12.999 && minZ >= -192.01 && maxZ <= 0.01)
}
if (process.env.BOUNDS_ONLY) process.exit()
await mkdir('.local/world', { recursive: true })
const server = createServer(async (req, res) => {
  const name = req.url.split('?')[0]

  if (name === '/landmarks.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' })
    return res.end(stripTypeScriptTypes(await readFile('src/landmarks.ts', 'utf8')))
  }
  if (name === '/favicon.ico') {
    res.writeHead(204)
    return res.end()
  }
  if (name === '/')
    return res.end(
      '<!doctype html><meta charset="utf-8"><style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>',
    )
  if (!/^\/(road|world|node_modules\/raysynapse\/dist)\//.test(name) || name.includes('..')) {
    res.writeHead(404)
    return res.end()
  }
  try {
    const data = await readFile((name.startsWith('/node_modules/') ? '.' : 'public') + name)
    res.writeHead(200, {
      'Content-Type':
        {
          '.wasm': 'application/wasm',
          '.js': 'text/javascript',
          '.json': 'application/json',
          '.glb': 'model/gltf-binary',
        }[path.extname(name)] || 'application/octet-stream',
    })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu', '--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => console.log(msg.text().slice(0, 320)))
  await page.goto('http://127.0.0.1:' + server.address().port + '/')
  await page.evaluate(
    async ({ names, quality, ev, roads, lights }) => {
      const { createRenderer } = await import('/node_modules/raysynapse/dist/index.js')
      const r = await createRenderer({
        canvas: document.querySelector('canvas'),
        quality,
        sky: { top: [0.002, 0.004, 0.025], horizon: [0.062, 0.085, 0.195], ground: [0.006, 0.008, 0.023] },
        lighting: { direction: [-0.4, 0.64, 0.45], radiance: [0.32, 0.38, 0.68], exposure: ev },
        effects: {
          fog: { extinction: 0.0027, albedo: [0.42, 0.36, 0.85], ambientScale: 0.32, distance: 320 },
          exposure: { mode: 'manual' },
          finish: { sharpen: 0.36, bloom: 0.089, bloomFilter: 'pyramid', contrast: 1.13, saturation: 1.14 },
        },
        pipeline: { diffuseGrid: false, outputPass: true, bloomPyramid: true },
      })
      window.r = r
      r.camera.far = 560
      r.camera.near = 0.13
      const deck = await r.load('/road/deck.glb')
      const models = []
      for (const id of names) {
        const t = performance.now()
        const model = await r.load('/world/' + id + '.glb')
        if (model.notes.length) throw Error('Model ' + id + ' has import notes ' + model.notes.join(', '))
        console.log(id + ' in ' + (performance.now() - t).toFixed() + ' ms: ' + JSON.stringify(model.notes))
        // alpha.12 does not set this flag from GLB. Restore prelit texture colour.
        for (const tag of model.materials) if (/^costa\.[a-z]/.test(tag)) model.material(tag).unlit = true
        models.push(model)
      }
      for (let i = 0; i < 6; i++) {
        const position = [0, 0, -192 * i]
        r.spawn(deck, { position })
        r.spawn(models[i % names.length], { position })
        if (roads && i < 4) r.spawn(await r.load('/road/' + i + '.glb'), { position })
      }
      window.lamps = lights.map((l) => r.addLight(l))
      r.camera.position = [0, 2.6, 0]
      r.camera.target = [0, 1, -20]
      r.camera.fov = 0.95
      const { landmarks } = await import('/landmarks.js')
      window.decor = await landmarks(r)
      window.decor([NaN, NaN], 0)
      window.decor([-192, -576], 0)
      r.start(() => {})
    },
    {
      names,
      roads: !!process.env.ROADS,
      lights: roadLights(0, 6),
      quality: process.env.QUALITY || 'low',
      ev: Number(process.env.EXPOSURE || '1.07'),
    },
  )

  const closeups = {
    laguna: [[-17, 6, 4], [-35, 8, -21], 0.83],
    nautilus: [[-14, 7, -39], [-38, 9, -60], 0.79],
    flamingo: [[-6, 5, -70], [-27, 7, -97], 0.76],
    marisol: [[-16, 13, -150], [-34, 12, -161], 0.79],
    palmetto: [[14, 7, 4], [36, 8, -21], 0.84],
    orbit: [[15, 5, -48], [36, 6, -73], 0.81],
    capri: [[14, 10, -105], [33, 9, -120], 0.81],
    solara: [[10, 6, -134], [35, 8, -158], 0.79],
    palm: [[9, 10, -47], [19.5, 13, -57], 0.73],
    sail: [[-22, 5, -237], [-39, 3, -217], 0.67],
    shell: [[-16, 19, -56], [-36, 19, -68], 0.92],
    clock: [[14, 16, -147], [33, 18, -168], 0.74],
    market: [[-24, 2, -7], [-32, 1, -18], 0.75],
    bay: [[-8, 6, -211], [-38, 2, -247], 0.7],
    pier: [[-24, 4, -214], [-43, -1.3, -210], 0.72],
    wheel: [[3, 8, -213], [52, 23, -278], 0.72, 0.5],
    boatA: [[-24, 7, -203], [-40, 3, -217], 0.96, 0.5],
    boatB: [[-24, 7, -203], [-40, 3, -217], 0.96, 4],
    wheelB: [[3, 8, -213], [52, 23, -278], 0.72, 3],
    towers: [[-7, 18, -414], [-38, 26, -460], 0.96],
    towerbay: [[4, 6, -465], [38, 14, -508], 0.96],
    beacon: [[-4, 10, -608], [-29, 17, -665], 0.68, 0.3],
    beaconB: [[-4, 10, -608], [-29, 17, -665], 0.68, 2.7],
    lens: [[-19, 26, -654], [-29, 28.4, -665], 0.56, 0.55],
    liner: [[4, 10, -555], [78, 15, -648], 0.56],
    cabins: [[32, 15, -649], [66, 18, -675], 0.63],
    cranes: [[-25, 14, -601], [-143, 27, -684], 0.67],
  }
  const requested = process.env.CLOSEUPS
  const places = (process.env.PLACES || '0,30,58,125,180,222,292,382,467,503,557,620,676').split(',').map(Number)
  const views = requested ? (requested === 'all' ? Object.keys(closeups) : requested.split(',')) : places
  for (const id of views) {
    const roads = !!process.env.ROADS
    const view =
      typeof id === 'number'
        ? [
            [0, roads ? 2.47 : 2.6, -id],
            [0, roads ? 0.15 : 1, -(roads ? 23 : 20) - id],
            roads ? 0.89 : 0.95,
            id * 0.0475,
          ]
        : closeups[id]
    if (!view) throw Error('Unknown landmark ' + id)
    await page.evaluate(
      ({ view: [eye, target, fov, t = 0], lights }) => {
        const r = window.r
        r.camera.position = eye
        r.camera.target = target
        r.camera.fov = fov
        window.decor([-192, -576], t)
        for (const [i, { position, intensity }] of lights.entries()) {
          window.lamps[i].position = position
          window.lamps[i].intensity = intensity
        }
        r.camera.cut()
      },
      { view, lights: roadLights(-view[0][2], 6) },
    )
    await page.waitForTimeout(430)
    await page.screenshot({
      path: '.local/world/' + (requested ? 'detail-' : roads ? 'road-' : 'view-') + id + '.jpg',
      quality: 94,
    })
  }
  console.log(await page.evaluate(() => window.r.stats.textures))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.close()
}
