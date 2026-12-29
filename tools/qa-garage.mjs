import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const before = process.env.BEFORE === '1'
const folder = '.local/rolling/' + (before ? 'old' : process.env.TURN || 'new')
mkdirSync(folder, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 810 } })
  const issues = [],
    assets = [],
    times = []
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.type(), m.text().slice(0, 154))
    if (m.type() === 'error') issues.push(m.text())
  })
  p.on('pageerror', (e) => {
    console.log(e.message)
    issues.push(e.message)
  })
  p.on('requestfailed', (r) => console.log(r.url(), r.failure()))
  p.on('request', (req) => {
    if (/cars\/.+\.glb|fleet\/.+\.rsbin/.test(req.url())) assets.push(req.url().split('/').at(-1))
  })
  const start = Date.now()
  await p.goto(process.env.URL || (before ? 'http://127.0.0.1:4281/' : 'http://127.0.0.1:5281/?qa'))
  await p.waitForTimeout(850)
  const shot = async (n) => p.screenshot({ path: folder + '/' + n + '.jpg', quality: 93 })
  await shot('launch')
  await p.waitForFunction(
    () => document.body.dataset.screen === 'home' || !!document.querySelector('#reason'),
    null,
    { timeout: 120000 },
  )
  if (await p.locator('#reason').isVisible()) throw new Error(await p.locator('#reason').innerText())
  const boot = Date.now() - start,
    requests = assets.length
  console.log({ boot, requests })
  const [cars, packed] = await p.evaluate(async () => {
    const data = await fetch('cars/manifest.json').then((r) => r.json())
    return [data.players.length, data.players.length + 2 * data.traffic.length]
  })
  for (let i = 0; i < cars; i++) {
    const t = Date.now()
    await p.locator(i ? '#change [data-action=next]' : '#home [data-action=garage]').click()
    await p.waitForSelector('#go:enabled', { timeout: 60000 })
    const state = await p.evaluate(async () => {
      await new Promise(requestAnimationFrame)
      const v = window.vd?.view
      return [
        document.querySelector('#name').innerText,
        v?.carFile,
        v?.r.stats.memory,
        v?.r.stats.textures.gpuBytes,
      ]
    })
    times.push(Date.now() - t)
    console.log(i, times.at(-1), state[0], state[1], assets.length, state.slice(2))
    await shot('select-' + i)
  }
  writeFileSync(folder + '/boot.json', JSON.stringify({ boot, requests, times, assets }, null, 2))
  if (!before) {
    assert.equal(requests, packed)
    assert.equal(new Set(assets).size, packed)
    assert.equal(assets.length, packed)
    await p.locator('#go').click()
    await p.waitForSelector('#hud', { timeout: 60000 })
    await shot('countdown')
    await p.waitForTimeout(1200)
    await shot('rolling')
    await p.waitForFunction(() => window.vd.game.t > 0.15)
    await shot('run')
    console.log(
      'start',
      await p.evaluate(() => [
        document.querySelector('#speed').innerText,
        window.vd?.game.dist,
        window.vd?.game.gear,
        window.vd?.game.rpm,
        window.vd?.game.hp,
      ]),
    )
    assert.equal(assets.length, packed)
  }
  assert.deepEqual(issues, [])
} finally {
  await b.close()
}
