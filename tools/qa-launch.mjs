import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = '.local/crossing/' + (process.env.TURN || 'launch') + '/'
mkdirSync(dir, { recursive: true })
const server = await createServer({
  configFile: false,
  cacheDir: dir + 'cache',
  server: { host: '127.0.0.1', port: 5372, watch: null },
  optimizeDeps: { exclude: ['raysynapse'] },
})
await server.listen()
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await b.newPage({
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: +(process.env.DPR || 2),
  })
  p.on('pageerror', (e) => console.log(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 160))
  })
  await p.goto(server.resolvedUrls.local[0] + '?qa')
  await p.waitForSelector('#home', { timeout: 90000 })
  await p.keyboard.press('Enter')
  await p.waitForSelector('#go:enabled')
  await p.keyboard.press('ArrowLeft')
  await p.waitForSelector('#go:enabled')
  await p.locator('#neonOptions button').nth(4).click()
  const shot = async (name) => {
    await p.waitForTimeout(380)
    await p.screenshot({ path: dir + name + '.jpg', quality: 95, scale: 'css' })
  }
  await p.evaluate(() => {
    window.vd.view.angle = 0
  })
  await shot('garage')
  await p.evaluate(() => {
    const v = window.vd.view
    let last = 0
    window.framesVD = []
    function sample(now) {
      const g = window.vd.game
      if (window.vd.playing) {
        const dt = now - last
        window.framesVD.push({
          s: +(g.warmTime + g.t).toFixed(3),
          dt: +dt.toFixed(2),
          pix: v.pixels,
          draws: v.r.stats.scene.draws,
        })
      }
      last = now
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await p.locator('#go').click()
  await p.waitForSelector('#hud', { timeout: 60000 })
  await p.waitForFunction(() => window.vd.game.t > 1.25)
  const result = await p.evaluate(() => window.framesVD)
  writeFileSync(dir + 'frames.json', JSON.stringify(result))
  for (const [from, to] of [
    [0, 4.8],
    [0, 1.25],
    [1.25, 3],
    [3, 4.8],
    [4.8, 6],
  ]) {
    const f = result.filter((v) => v.s >= from && v.s < to)
    const sorted = f.map((x) => x.dt).sort((a, b) => a - b)
    console.log(
      from,
      to,
      f.length,
      Math.round((f.length * 10000) / sorted.reduce((a, b) => a + b, 0)) / 10,
      'fps p95',
      sorted[Math.floor(f.length * 0.95)],
      'max',
      sorted.at(-1),
      'pixels',
      ...new Set(f.map((x) => x.pix)),
    )
  }
  console.log('slow', result.filter((x) => x.dt >= 70).slice(0, 7))
  await shot('rear')
  await p.keyboard.press('Escape')
  await p.evaluate(() => {
    document.querySelector('#overlay').hidden = true
    document.querySelector('#hud').style.setProperty('display', 'none', 'important')
    for (const r of window.vd.game.rivals) r.z = 550
  })
  for (const [n, d, m] of [
    ['joint', 83, 1],
    ['asphalt', 81, 0],
    ['water', 3650, 0],
    ['bay', 4080, 0],
    ['span', 4250, 1],
    ['sea', 4490, 0],
    ['land', 4980, 0],
    ['end', 5270, 0],
  ]) {
    await p.evaluate(
      async ([d, m]) => {
        const { view: v, game: g } = window.vd
        g.dist = d - 36 - g.approach
        v.mode = m
        v.r.camera.cut()
        for (let k = 0; k < 10; k++) {
          v.play(g, 1 / 60)
          v.r.render(1 / 60)
          await new Promise(requestAnimationFrame)
        }
      },
      [d, m],
    )
    await shot(n)
  }
} finally {
  await b.close()
  await server.close()
}
