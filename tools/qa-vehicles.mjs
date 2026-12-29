// Mirrors RaySynapse's documented WebGPU import, per-object poses and night shot workflow.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { io } from './cars/mesh.mjs'
const fleet = JSON.parse(readFileSync('public/cars/manifest.json'))
const vehicles = [...fleet.players, ...fleet.traffic]
const path = '.local/qa-vehicles/' + (process.env.TURN || 'final') + '/'
mkdirSync(path, { recursive: true })
const measurements = []
for (const car of vehicles) {
  const root = (await io.read('public/cars/' + car.file)).getRoot()
  const parts = root.listMeshes()[0].listPrimitives()
  const wheels = car.hubs.map(() => 0)
  const spoiler = root
    .listSkins()[0]
    .listJoints()
    .findIndex((j) => j.getName() === 'ActiveSpoiler')
  let actuatorFaces = 0
  let triangles = 0,
    splits = 0,
    degenerate = 0
  for (const p of parts) {
    const js = p.getAttribute('JOINTS_0')?.getArray()
    const ix = p.getIndices().getArray()
    triangles += ix.length / 3
    for (let j = 0; j < ix.length; j += 3) {
      const a = ix[j],
        b = ix[j + 1],
        c = ix[j + 2]
      if (a === b || b === c || c === a) degenerate++
      if (!js) continue
      const bone = js[a * 4]
      if (bone !== js[b * 4] || bone !== js[c * 4]) {
        // Only the four extending support arms intentionally span chassis and deck.
        const actuator =
          car.id === 'porsche' &&
          spoiler > 0 &&
          [a, b, c].every((v) => js[v * 4] === 0 || js[v * 4] === spoiler)
        if (actuator) actuatorFaces++
        else splits++
      }
      if (bone && bone <= wheels.length) wheels[bone - 1]++
    }
  }
  const row = { id: car.id, triangles, wheels, degenerate, splits, textures: root.listTextures().length }
  assert.equal(triangles, car.triangles)
  assert.equal(splits, 0)
  assert.equal(actuatorFaces, car.id === 'porsche' ? 4 * 24 : 0)
  console.log(JSON.stringify(row))
  measurements.push(row)
}
writeFileSync(path + 'glb.json', JSON.stringify(measurements, null, 2))
if (process.env.GEOMETRY) process.exit(0)
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5293, strictPort: true,  watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const p = await b.newPage({ viewport: { width: 1024, height: 576 } })
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 200))
})
try {
  await p.route('**/favicon.ico', (route) => route.fulfill({ status: 204 }))
  await p.goto('http://127.0.0.1:5293/cars/manifest.json')
  await p.setContent(
    '<!doctype html><base href="/"><link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )
  await p.evaluate(async () => {
    const { View } = await import('/src/view.ts')
    const { Race, tune } = await import('/src/race.ts')
    const f = await fetch('./cars/manifest.json').then((r) => r.json())
    const v = new View()
    await v.init(document.querySelector('canvas'), (e) => console.error(e))
    await v.stage()
    await v.preloadFleet(f, () => {})
    const start = new Race(tune(f.players[0]), f.traffic, 97)
    await v.select(start.car)
    await v.road(start, () => {})
    let g, body, subject
    window.change = async (i) => {
      g = new Race(tune(f.players[i] || f.players[0]), f.traffic, 97)
      await v.select(g.car)
      await v.road(g, () => {})
      g.speed = 41
      subject = i < f.players.length ? -1 : g.rivals.findIndex((a) => a.model === i - f.players.length)
      for (let k = 0; k < g.rivals.length; k++) g.rivals[k].z = k === subject ? 10 : 160 + k * 6
      body = subject < 0 ? v.driver : v.nearPool[g.rivals[subject].model][0].object
      return {
        notes: body.model.notes,
        joints: body.model.joints,
        coat: body.model.material('paint').coat,
        roughness: body.model.material('paint').roughness,
      }
    }
    window.lod = async (z) => {
      g.rivals[subject].z = z
      const r = v.r,
        c = r.camera,
        far = v.distant[subject]
      c.cut()
      for (let k = 0; k < 5; k++) {
        v.play(g, 1 / 60)
        const x = g.rivals[subject].x
        c.position = [x + 1.3, 1.3, -z + 5.25]
        c.target = [x, 0.73, -z + 0.7]
        c.fov = 0.56
        await new Promise(requestAnimationFrame)
        r.render(1 / 60)
      }
      return [
        body.visible,
        far.visible,
        JSON.stringify(body.parameters.slice(1)) === JSON.stringify(far.parameters.slice(1)) &&
          body.model.material('paint').shader === 'traffic_paint' &&
          far.model.material('paint').shader === 'traffic_paint',
      ]
    }
    window.drive = async (stage) => {
      const brake = stage === 2 ? 1 : 0
      g.dist = [36, 197, 197, 626, 419][stage]
      const r = v.r,
        c = r.camera
      c.cut()
      for (let k = 0; k < 7; k++) {
        for (let j = 0; j < 2; j++)
          g.tick({ gas: 1 - brake, brake, turn: stage === 3 ? 0.65 : 0, boost: false })
        if (subject !== -1) {
          // Drive the brake channel of this single instance for the photograph.
          // Traffic AI triggering and release are exercised in lighting.test.ts.
          g.rivals[subject].braking = brake
          g.rivals[subject].z = 10 + (k - 3) * -0.18
          g.rivals[subject].yaw = stage === 3 ? 0.058 : 0
        }
        v.play(g, 1 / 60)
        if (stage !== 0 || subject !== -1) {
          const [x, , z] = body.position
          const side = stage === 3
          c.position = [
            x + (side ? (x < -3 ? 5 : -5) : 1.27),
            side ? 0.83 : 1.29,
            z + (side ? 1.66 : stage === 4 ? -5.5 : 5.2),
          ]
          c.target = [x, 0.68, z + (side ? 0.21 : stage === 4 ? -0.62 : 0.68)]
          c.fov = side ? 0.638 : 0.517
        }
        await new Promise(requestAnimationFrame)
        r.render(1 / 60)
      }
      const optics = ['tail', 'lens']
        .filter((k) => body.model.materials.includes(k))
        .map((k) => [k, ...body.model.material(k).emissive])
      const poses = body.model.joints.filter((k) => /^(Front|Rear|Middle)/.test(k)).map((k) => body.joint(k))
      return {
        detail: r.detail,
        simplified: r.stats.scene.simplified,
        speed: g.speed,
        steer: g.steer,
        brake: g.brake,
        optics,
        lampPower: body.parameters?.[0] ?? 0,
        poses,
        lights: v.head.map((h) => [...h.position]),
      }
    }
  })
  for (const [i, car] of vehicles.entries()) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(car.id)) continue
    const stats = await p.evaluate((i) => window.change(i), i)
    const phases = []
    for (let j = 0; j < 5; j++) {
      const result = await p.evaluate((j) => window.drive(j), j)
      phases.push(result)
      await p.screenshot({ path: path + car.id + '-' + j + '.jpg', quality: 96 })
    }
    if (i >= fleet.players.length) {
      for (const z of [63.9, 64.1, 63.8]) {
        const state = await p.evaluate((z) => window.lod(z), z)
        assert.deepEqual(state, [z <= 64, z > 64, true])
        if (z !== 63.8) await p.screenshot({ path: path + car.id + '-' + z + '.jpg', quality: 95 })
      }
    }
    Object.assign(measurements[i], stats, { phases })
    console.log(car.id, stats.coat, stats.roughness, stats.joints.length, phases[1].optics, phases[2].optics)
    writeFileSync(path + 'results.json', JSON.stringify(measurements, null, 2))
  }
  for (const [index, list] of [vehicles.slice(0, 6), fleet.players.slice(6), fleet.traffic].entries()) {
    const tiles = []
    for (const [k, m] of list.entries()) {
      if (!measurements[vehicles.indexOf(m)].phases) continue
      for (let j = 0; j < 5; j++)
        tiles.push({
          left: j * 480,
          top: k * 270,
          input: await sharp(path + m.id + '-' + j + '.jpg')
            .resize(480)
            .toBuffer(),
        })
    }
    if (tiles.length)
      await sharp({ create: { width: 2400, height: 270 * list.length, channels: 3, background: '#000' } })
        .composite(tiles)
        .jpeg({ quality: 93 })
        .toFile(path + 'sheet-' + index + '.jpg')
  }
  assert.deepEqual(errors, [])
  for (const [i, row] of measurements.entries()) {
    if (!row.phases) continue
    const [start, run, stop, turn] = row.phases
    assert.ok(
      row.wheels.every((n) => n > 0) &&
        row.joints.length === row.wheels.length + (row.id === 'porsche' ? 3 : 2) &&
        row.degenerate === 0 &&
        row.coat > 0 &&
        row.textures >= 12,
      row.id + ' geometry',
    )
    assert.ok(
      run.poses.length === row.wheels.length &&
        run.poses.every(
          (q, k) =>
            Math.abs(q.rotation.reduce((a, x, j) => a + x * start.poses[k].rotation[j], 0)) < 0.999999,
        ),
      row.id + ' roll',
    )
    assert.deepEqual(
      [run.lampPower, stop.lampPower, turn.lampPower],
      [0, 1, 0],
      row.id + ' independent stop channel',
    )
    if (i < fleet.players.length) {
      assert.ok(stop.brake > 0.8 && turn.steer > 0.35)
      assert.ok(
        run.optics.every(
          ([key, r], k) => stop.optics[k][1] > r * 2.2 && Math.abs(turn.optics[k][1] - r) < 0.001,
        ),
        row.id + ' brake response',
      )
    }
  }
} finally {
  await b.close()
  await server.close()
}
