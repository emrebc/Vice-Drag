// Run against npm run dev. Exercise the real mixer without loading the WebGPU scene.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--autoplay-policy=no-user-gesture-required'],
})
try {
  const page = await browser.newPage()
  const errors = []
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.log(m.text())
  })
  await page.route('**/src/main.ts*', (route) =>
    route.fulfill({ contentType: 'application/javascript', body: 'export {}' }),
  )
  await page.goto(process.env.URL || 'http://127.0.0.1:5281')
  const result = await page.evaluate(async () => {
    const { Sound } = await import('/src/audio.ts')
    const { Race, tune } = await import('/src/race.ts')
    const { routeAt, bayStart } = await import('/src/route.ts')
    const fleet = await (await fetch('/cars/manifest.json')).json()
    const race = new Race(tune(fleet.players[0]), fleet.traffic, 56)
    const sound = new Sound()
    sound.radio.volume = 0
    await sound.init()
    await sound.prepare(race.car)
    const bus = sound.bus
    const ear = { position: [0, 1, 3], direction: [0, 0, -1], up: [0, 1, 0] }
    const run = async (frames, drive = true) => {
      for (let i = 0; i < frames; i++) {
        if (drive) sound.update(race, ear, routeAt(race.travel))
        sound.frame(1 / 60)
        await new Promise(requestAnimationFrame)
      }
      return bus
        .voices()
        .filter((v) => v.heard)
        .map((v) => v.file)
    }
    race.rivals = [race.rivals[0]]
    Object.assign(race.rivals[0], { x: 3, z: 1, speed: 23 })
    Object.assign(race, { dist: 400, speed: 70, rpm: 5500, gas: 1 })
    await run(30)
    sound.pass(1, 0.32, 47)
    const city = await run(4)
    race.rivals[0].z = -40
    race.boosting = true
    race.dist = bayStart + 130
    const bridge = await run(35)
    sound.transport(true)
    sound.song = 0
    const stopped = await run(25, false)
    return { city, bridge, stopped, issues: bus.problems.map((p) => p.message), status: bus.state.status }
  })
  console.log(result)
  assert.deepEqual(errors, [])
  assert.deepEqual(result.issues, [])
  for (const name of ['airflow', 'mesh', 'city', 'traffic', 'wake'])
    assert.ok(result.city.includes(name), name)
  assert.ok(result.bridge.includes('nitrous'))
  assert.ok(!result.bridge.includes('traffic'))
  assert.deepEqual(result.stopped, [])
} finally {
  await browser.close()
}
