import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const round = process.env.TURN || 'after'
const dir = '.local/flat/' + round
mkdirSync(dir, { recursive: true })
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5297, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 810 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('http://127.0.0.1:5297/cars/manifest.json')
  await p.setContent(
    '<!doctype html><base href="/"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )
  await p.evaluate(async (packed) => {
    const { View } = await import('/src/view.ts'),
      { Race, tune } = await import('/src/race.ts')
    const f = await fetch('/cars/manifest.json').then((r) => r.json())
    const g = new Race(tune(f.players.find((c) => c.id === 'porsche')), f.traffic, 17),
      v = new View()
    await v.init(document.querySelector('canvas'), (e) => {
      throw e
    })
    await v.stage()
    if (packed) await v.preloadFleet(f, () => {})
    await v.select(g.car)
    await v.road(g, () => {})
    v.speedBlur = false
    window.capture = async (kind) => {
      const boost = kind === 'nitro',
        close = kind.startsWith('close'),
        side = kind.startsWith('side')
      const deployed = kind.endsWith('up') || ['nitro', 'gas', 'release'].includes(kind)
      for (let k = 0; k < 15; k++) {
        Object.assign(g, {
          dist: 190 + k,
          t: 4 + k / 60,
          speed: deployed ? 60 : 32,
          brake: +(kind === 'brake' || kind === 'close-brake'),
          gas: kind.includes('brake') ? 0 : 1,
          boosting: boost,
          boostTime: boost ? (k + 1) / 60 : 0,
        })
        if ('wing' in g) g.wing = deployed ? 1 : 0
        for (const [i, a] of g.rivals.entries()) a.z = 75 + i * 7
        v.play(g, 1 / 60)
        if (kind === 'release' && k === 0) window.releaseSegments = v.fx.ribbons.segments
        const c = v.r.camera
        if (close || side) {
          c.position = side ? [2.22, 1.27, 3.8] : [0.09, 1.33, 4.76]
          c.target = [0, 0.83, 1.99]
          c.fov = side ? 0.535 : 0.46
        }
        await new Promise(requestAnimationFrame)
        v.r.render(1 / 60)
      }
      return {
        kind,
        segments: v.fx.ribbons.segments,
        draws: v.r.stats.scene.draws,
        joints: v.driver.model.joints.length,
        release: window.releaseSegments,
      }
    }
  }, process.env.PACKED === '1')
  const rows = []
  for (const kind of [
    'close',
    'close-brake',
    'close-up',
    'side',
    'side-up',
    'gas',
    'nitro',
    'release',
    'brake',
  ]) {
    const row = await p.evaluate((kind) => window.capture(kind), kind)
    rows.push(row)
    console.log(row)
    await p.screenshot({ path: dir + '/' + kind + '.png' })
  }
  writeFileSync(dir + '/shots.json', JSON.stringify(rows, null, 2))
  if (round !== 'before') {
    for (const row of rows) assert.equal(row.segments > 0, row.kind === 'nitro')
    assert.equal(rows.at(-1).release, 0)
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  await server.close()
}
