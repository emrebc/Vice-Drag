import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const folder = '.local/hood/'
mkdirSync(folder, { recursive: true })
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 190))
})
try {
  await p.goto('http://127.0.0.1:5281/?qa')
  await p.waitForSelector('#home', { timeout: 120000 })
  await p.locator('button[data-action=garage]').click()
  await p.locator('#go:enabled').click({ timeout: 60000 })
  await p.waitForSelector('#hud', { timeout: 50000 })
  await p.waitForTimeout(300)
  const modes = await p.locator('#hud').evaluate(() => [window.vd.view.mode])
  for (let j = 0; j < 3; j++) {
    await p.keyboard.press('c')
    await p.waitForTimeout(95)
    modes.push(await p.evaluate(() => window.vd.view.mode))
  }
  console.log('C', modes)
  assert.deepEqual(modes, [0, 1, 0, 1])
  await p.keyboard.press('Escape')
  await p.locator('#panel [data-action=options]').click()
  assert.deepEqual(await p.locator('#cam option').allTextContents(), ['Dış kamera', 'Kaput kamerası'])
  await p.locator('#panel .primary').click()
  await p.evaluate(async () => {
    const { game, view } = window.vd
    document.querySelector('#overlay').hidden = true
    document.querySelector('#count').textContent = ''
    const { tune } = await import('/src/race.ts')
    const { hud } = await import('/src/hud.ts')
    const data = await fetch('./cars/manifest.json').then((r) => r.json())
    window.preview = async (i) => {
      game.car = tune(data.players[i])
      game.dist = 65
      game.speed = 51
      game.rpm = 5440
      game.gear = 4
      await view.select(game.car)
      view.r.camera.cut()
      hud(game)
      for (let k = 0; k < 14; k++) {
        await new Promise(requestAnimationFrame)
        view.play(game, 0.016)
        view.r.render(0.016)
      }
      return game.car.id
    }
  })
  const tiles = []
  for (let i = 0; i < 12; i++) {
    const id = await p.evaluate((i) => window.preview(i), i)
    console.log(id)
    const pic = await p.screenshot({ path: folder + id + '.jpg', quality: 96 })
    tiles.push({
      input: await sharp(pic).resize(640).toBuffer(),
      left: (i % 3) * 640,
      top: Math.floor(i / 3) * 360,
    })
  }
  await sharp({ create: { width: 1920, height: 1440, channels: 3, background: '#000' } })
    .composite(tiles)
    .jpeg({ quality: 95 })
    .toFile('docs/hoods.jpg')
  await p.reload()
  await p.waitForSelector('#home', { timeout: 120000 })
  await p.waitForFunction(() => window.vd)
  assert.equal(await p.evaluate(() => window.vd.view.mode), 1)
  assert.deepEqual(errors, [])
  console.log('Camera state saved')
} finally {
  console.log(errors)
  await browser.close()
}
