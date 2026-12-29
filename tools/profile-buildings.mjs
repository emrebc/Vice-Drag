// Rerun the same approach to the first Downtown tower.
// Example: node tools/profile-buildings.mjs label path/to/district.glb [laps]
// Set COMPARE_TOWER to a second GLB to alternate both models in one scene.
// COMPARE_WORLD optionally adds a third layout. Place the original four
// districts together beside the baseline GLB, the new four in COMPARE_WORLD.
import { dirname, join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
// VENUES=1 captures the coastal route. COMPARE_COAST points to a second
// directory with districts 0..3. Use a lap count of zero for photos only.
// MID_COAST adds the intermediate storefronts in the first comparison.
// In a two-way coast run, only B enables the current horizon proxies.
// Compare against the four source districts used to generate those proxies.
import { venueViews } from './world/venue-views.mjs'
import { replayCar } from './drive-line.mjs'

const [label = 'current', path = 'public/world/2.glb', laps = '3'] = process.argv.slice(2)
const folder = '.local/buildings/' + label
mkdirSync(folder, { recursive: true })
const glb = readFileSync(path)
const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
const parts = json.meshes.flatMap((x) => x.primitives)
const triangles = parts.reduce((n, p) => n + json.accessors[p.indices].count / 3, 0)
const coast = process.env.COMPARE_COAST
const mid = coast && process.env.MID_COAST
const venues = !!(coast || process.env.VENUES)
const alternative = coast || (process.env.COMPARE_TOWER && readFileSync(process.env.COMPARE_TOWER))
const finalWorld = process.env.COMPARE_WORLD
if (finalWorld && !alternative) throw Error('Set COMPARE_TOWER for the intermediate model')
const sequence = mid
  ? 'ABCCABBAC'
  : coast
    ? process.env.ORDER || 'ABBABAAB'
    : finalWorld
      ? ['ABC', 'BCA', 'CAB', 'CBA', 'ACB', 'BAC'].join('')
      : alternative
        ? 'ABBABAABABBA'
        : 'A'.repeat(Number(laps))
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5320, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  let served = false
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }))
  await p.route('**/world/2.glb', (r) => {
    served = true
    return r.fulfill({ body: glb, contentType: 'model/gltf-binary' })
  })
  if (alternative && !coast)
    await p.route('**/world/comparison.glb', (r) =>
      r.fulfill({ body: alternative, contentType: 'model/gltf-binary' }),
    )
  if (finalWorld || coast || venues) {
    for (const n of [0, 1, 2, 3]) {
      if (n !== 2)
        await p.route('**/world/' + n + '.glb', (r) =>
          r.fulfill({ path: join(dirname(path), n + '.glb'), contentType: 'model/gltf-binary' }),
        )
      if (mid)
        await p.route('**/world/intermediate-' + n + '.glb', (r) =>
          r.fulfill({ path: join(mid, n + '.glb'), contentType: 'model/gltf-binary' }),
        )
      if (coast || finalWorld)
        await p.route('**/world/candidate-' + n + '.glb', (r) =>
          r.fulfill({ path: join(coast || finalWorld, n + '.glb'), contentType: 'model/gltf-binary' }),
        )
    }
  }
  await p.goto(server.resolvedUrls.local[0] + '?qa')
  await p.waitForSelector('body[data-screen=home] #home, #reason', { timeout: 120000 })
  if (await p.locator('#reason').count()) throw Error(await p.locator('#reason').textContent())
  await p.locator('[data-action=garage]').click()
  const count = await p.evaluate(
    async () => (await fetch('/cars/manifest.json').then((r) => r.json())).players.length,
  )
  for (let i = 0; i < (count - replayCar) % count; i++) await p.keyboard.press('ArrowLeft')
  await p.locator('#go:enabled').click()
  await p.waitForSelector('#hud, #reason', { timeout: 60000 })
  if (await p.locator('#reason').count()) throw Error(await p.locator('#reason').textContent())
  await p.keyboard.press('Escape')
  assert.ok(served)
  const config = await p.evaluate(
    async ([index, coastal]) => {
      document.querySelector('#overlay').hidden = true
      document.querySelector('#count').textContent = ''
      const { view: v, game } = window.vd
      const { Race } = await import('/src/race.ts')
      const { hud } = await import('/src/hud.ts')
      const { collisionWorld } = await import('/src/runtime.ts')
      const { inputAt, leadFrames, replaySeed } = await import('/tools/drive-line.mjs')
      if (game.car.id !== (await fetch('/cars/manifest.json').then((r) => r.json())).players[index].id)
        throw Error('garage selection mismatch')
      const r = v.r
      v.mode = 0
      const step = (g) => {
        g.tick(inputAt(g))
        g.tick(inputAt(g))
      }
      async function start() {
        const g = new Race(game.car, game.cars, replaySeed)
        await collisionWorld(g)
        await v.road(g, () => {})
        g.rollingStart()
        for (let i = 0; i < leadFrames * 2; i++) g.pace()
        g.onEvent = (e, n, s) => v.fx.event(g, e, s, n)
        return g
      }
      window.run = async () => {
        const g = await start()
        if (!coastal) for (let i = 0; i < 88; i++) step(g)
        const dt = [],
          draws = [],
          prof = r.profiler
        let t0, from
        let last
        const first = coastal ? 0 : 144
        const frames = coastal ? 540 : 180
        if (coastal) {
          // Warm up without advancing the replay or changing the traffic seed.
          for (let i = 0; i < 56; i++) {
            await new Promise(requestAnimationFrame)
            v.play(g, 1 / 60)
            hud(g)
            r.render(1 / 60)
          }
        }
        for (let i = coastal ? 0 : 88; i < first + frames; i++) {
          const now = await new Promise(requestAnimationFrame)
          if (i === first) {
            t0 = now
            from = g.travel + 36
            prof.start()
          }
          if (i > first) dt.push(now - last)
          last = now
          step(g)
          v.play(g, 1 / 60)
          hud(g)
          r.render(1 / 60)
          if (i >= first && i % 12 === 0) draws.push(r.stats.scene.draws)
        }
        const end = await new Promise(requestAnimationFrame)
        dt.push(end - last)
        prof.stop()
        const data = prof.report(),
          stats = r.stats
        const sorted = dt.slice().sort((a, b) => a - b)
        return {
          fps: (frames * 1000) / (end - t0),
          ms: (end - t0) / frames,
          p95: sorted[Math.ceil(frames * 0.95) - 1],
          p99: sorted[Math.ceil(frames * 0.99) - 1],
          slow: dt.filter((x) => x > 34).length,
          gpu: data.gpuMs,
          draws,
          memory: stats.memory,
          scene: stats.scene,
          textures: stats.textures,
          dt,
          from,
          to: g.travel + 36,
          hp: g.hp,
          cuts: g.cuts,
          score: g.score,
          width: stats.temporal.width,
          height: stats.temporal.height,
        }
      }
      window.photo = async (distance, detail) => {
        const g = await start()
        if (coastal && distance < g.travel + 36) g.approach = distance - 36
        for (let i = 0; g.travel + 36 < distance; i++) {
          if (i > 1500) throw Error('Capture out of range')
          step(g)
        }
        document.querySelector('#hud').style.visibility = detail ? 'hidden' : 'visible'
        r.camera.cut()
        for (let i = 0; i < 22; i++) {
          v.play(g, 1 / 60)
          hud(g)
          if (detail) {
            const z = g.travel + 36 - 408
            r.camera.position = [10, 14, z + 19]
            r.camera.target = [40, 17, z + 2]
            r.camera.fov = 0.93
            if (Array.isArray(detail)) {
              const pt = ([x, y, t]) => [x, y, t + g.travel + 36]
              r.camera.position = pt(detail[0])
              r.camera.target = pt(detail[1])
              r.camera.fov = detail[2]
            }
            if (detail === 'boulevard') {
              r.camera.position = [-4, 5, 8]
              r.camera.target = [18, 6, -32]
            }
            if (detail === 'lobby') {
              r.camera.position = [15, 3.6, z + 37]
              r.camera.target = [34, 4.3, z + 17]
              r.camera.fov = 0.67
            }
            if (detail === 'arcade') {
              r.camera.position = [21, 1.6, z + 8]
              r.camera.target = [30, 2.2, z + 13]
              r.camera.fov = 0.91
            }
            if (detail === 'roof') {
              r.camera.position = [12, 57, z + 27]
              r.camera.target = [43, 41, z]
            }
            if (detail === 'corner') {
              r.camera.position = [15, 14, z + 33]
              r.camera.target = [39, 15, z + 11]
              r.camera.fov = 0.77
            }
          }
          r.render(1 / 60)
          await new Promise(requestAnimationFrame)
        }
      }
      return { car: game.car.id, seed: replaySeed, level: v.quality }
    },
    [replayCar, venues],
  )
  if (alternative) {
    await p.evaluate(
      async ([third, coast, mid]) => {
        // Only swap scenery, leaving every road and the deck intact.
        const v = window.vd.view
        const A = v.terrain.map((row) => row.slice(1, 5))
        const expanded = !coast && (await v.load('world/comparison.glb'))
        const spawn = (model) => v.r.spawn(model, { visible: false })
        const B = !coast && A.map((row) => row.map((obj, i) => (i === 2 ? spawn(expanded) : obj)))
        const versions = coast ? { A } : { A, B }
        if (third || coast) {
          const models = []
          for (let i = 0; i < 4; i++) models.push(await v.load('world/candidate-' + i + '.glb'))
          versions[coast && !mid ? 'B' : 'C'] = A.map(() => models.map(spawn))
          if (mid) {
            const intermediate = [...models]
            for (const i of [0, 3]) intermediate[i] = await v.load('world/intermediate-' + i + '.glb')
            versions.B = A.map(() => intermediate.map(spawn))
          }
        }
        const horizon = v.horizon
        window.selectTower = (version) => {
          for (const o of horizon) o.visible = false
          v.horizon = coast && version === 'B' && !mid ? horizon : []

          v.terrain.forEach((row, k) => {
            for (let i = 0; i < 4; i++) {
              row[i + 1].visible = false
              row[i + 1] = versions[version][k][i]
            }
          })
        }
        window.checkTower = (version) => {
          if (coast) {
            for (const [key, layout] of Object.entries(versions)) {
              const visible = layout.some((row) => row.some((o) => o.visible))
              if (visible !== (key === version)) throw Error('Unexpected coastal layout')
            }
            return
          }
          for (const [key, layout] of Object.entries(versions))
            if (layout[2][2].visible !== (key === version)) throw Error('Unexpected Downtown visibility')
        }
      },
      [!!finalWorld, !!coast, !!mid],
    )
  }
  const results = []
  for (const [i, variant] of [...sequence].entries()) {
    const item = await p.evaluate(async (variant) => {
      window.selectTower?.(variant)
      const result = await window.run()
      window.checkTower?.(variant)
      return { ...result, variant }
    }, variant)
    console.log(
      label,
      variant,
      i,
      item.fps.toFixed(2),
      item.p95.toFixed(1),
      item.gpu,
      item.width,
      item.height,
      item.from.toFixed(1),
      item.to.toFixed(1),
      item.hp,
      item.score,
    )
    assert.equal(item.dt.length, venues ? 540 : 180)
    assert.equal(item.hp, 3)
    assert.deepEqual([item.width, item.height], [1440, 810])
    if (i && alternative) {
      for (const field of ['score', 'cuts', 'from', 'to', ...(finalWorld || coast ? [] : ['draws'])])
        assert.deepEqual(item[field], results[0][field], field)
    }
    results.push(item)
    writeFileSync(
      folder + '/data.json',
      JSON.stringify(
        {
          config,
          chrome: b.version(),
          triangles,
          bytes: glb.length,
          parts: parts.length,
          comparisonBytes: coast ? undefined : alternative?.length,
          results,
        },
        null,
        2,
      ),
    )
  }
  if (!process.env.NO_PHOTO) {
    for (const version of new Set(sequence || 'A')) {
      if (mid && version === 'B') continue
      if (alternative) await p.evaluate((v) => window.selectTower(v), version)
      const output = alternative ? folder + '/' + version : folder
      mkdirSync(output, { recursive: true })
      for (const [name, d, detail] of venues
        ? venueViews
        : [
            ['road', 341, false],
            ['east', 347, false],
            ['entry', 351, false],
            ['approach', 312, false],
            ['tower', 360, true],
            ['corner', 360, 'corner'],
            ['passing', 355, false],
            ['downtown', 374, false],
            ['boulevard', 370, 'boulevard'],
            ['lobby', 370, 'lobby'],
            ['arcade', 370, 'arcade'],
            ...(finalWorld
              ? [
                  ['early', 110, false],
                  ['bay', 228, false],
                  ['marina', 263, false],
                  ['quay', 254, 'boulevard'],
                  ['roof', 360, 'roof'],
                  ['port', 650, false],
                ]
              : []),
          ]) {
        if (process.env.VIEWS && !process.env.VIEWS.split(',').includes(name)) continue
        await p.evaluate(([d, detail]) => window.photo(d, detail), [d, detail])
        await p.screenshot({ path: output + '/' + name + '.jpg', quality: 97 })
      }
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  await server.close()
}
