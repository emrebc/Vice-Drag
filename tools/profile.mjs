// RaySynapse profiler and independent requestAnimationFrame wall-clock sample.
// Run after other GPU tests finish. Chromium throttles inactive tabs.
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
const width = Number(process.env.WIDTH || 1440),
  height = Number(process.env.HEIGHT || 810)
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const p = await browser.newPage({
  viewport: { width, height },
  deviceScaleFactor: Number(process.env.DPR || 1),
})
mkdirSync('.local/profile', { recursive: true })
p.on('pageerror', (e) => console.log('error', e.message))
p.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 185))
})
try {
  await p.goto('http://127.0.0.1:5281/?qa')
  await p.waitForSelector('#home', { timeout: 120000 })
  await p.locator('[data-action=garage]').click()
  await p.locator('#go:enabled').click({ timeout: 60000 })
  await p.waitForSelector('#hud', { timeout: 60000 })
  await p.waitForFunction(() => window.vd.game.t > 0.1)
  console.log('Road budget', await p.evaluate(() => window.vd.view.pixels))
  await p.keyboard.press('Escape')
  await p.evaluate(async () => {
    document.querySelector('#overlay').hidden = true
    document.querySelector('#count').textContent = ''
    const { view, game } = window.vd
    const { Race } = await import('/src/race.ts')
    const { hud } = await import('/src/hud.ts')
    const { collisionWorld } = await import('/src/runtime.ts')
    window.measure = async (quality, frames) => {
      view.quality = quality
      view.r.setQuality(quality)
      view.resize()
      const g = new Race(game.car, game.cars, 56)
      await Promise.all([collisionWorld(g), view.road(g, () => {})])
      const profile = view.r.profiler
      const dt = []
      for (let j = 0; j < 590; j++) g.tick({ turn: 0, gas: 1, brake: 0, boost: false })
      let last = 0
      for (let i = -32; i < frames; i++) {
        const now = await new Promise(requestAnimationFrame)
        if (!i) profile.start()
        if (i >= 0) dt.push(now - last)
        last = now
        profile.measure('traffic', () => {
          for (let k = 0; k < 2; k++) {
            const target = g.t < 6.8 ? -2 : g.t < 9.1 ? 2 : 5.75
            g.tick({
              turn: Math.max(-1, Math.min(1, 0.89 * (target - g.x) - 0.161 * g.vx)),
              gas: 1,
              brake: 0,
              boost: false,
            })
          }
        })
        profile.measure('view', () => view.play(g, 1 / 60))
        profile.measure('hud', () => hud(g))
        view.r.render(1 / 60)
      }
      profile.stop()
      const data = profile.report(),
        stats = view.r.stats
      dt.sort((a, b) => a - b)
      return {
        quality,
        width: stats.temporal.width,
        height: stats.temporal.height,
        fps: (1000 * frames) / dt.reduce((a, b) => a + b),
        p95: dt[Math.floor(0.95 * dt.length)],
        profile: data,
        scene: stats.scene,
        lights: stats.lights,
      }
    }
  })
  const levels = (process.env.Q || 'high,medium,low').split(',')
  if (process.env.COMPARE_BLUR) {
    for (const level of levels) {
      for (const enabled of [false, true]) {
        const result = await p.evaluate(
          async ([q, active]) => {
            window.vd.view.speedBlur = active
            const report = await window.measure(q, 180)
            return {
              ...report,
              speedBlur: active,
              shutter: window.vd.view.r.effects.finish.shutter,
              history: window.vd.view.r.stats.temporal.historyFrames,
            }
          },
          [level, enabled],
        )
        const name = level + '-' + (enabled ? 'on' : 'off')
        writeFileSync('.local/profile/' + name + '.json', JSON.stringify(result, null, 2))
        console.log(
          name,
          result.fps.toFixed(1),
          result.p95.toFixed(1),
          result.profile.gpuMs,
          result.shutter,
          result.history,
        )
      }
    }
  } else
    for (const q of levels) {
      const result = await p.evaluate((q) => window.measure(q, 180), q)
      writeFileSync('.local/profile/' + q + '-' + result.width + '.json', JSON.stringify(result, null, 2))
      console.log(
        q,
        result.width,
        result.height,
        result.fps.toFixed(1),
        result.p95.toFixed(1),
        result.scene,
        result.lights,
        result.profile?.gpuMs,
        result.profile?.counters,
      )
      await p.screenshot({ path: '.local/profile/' + q + '-' + result.width + '.jpg', quality: 95 })
    }
} finally {
  await browser.close()
}
