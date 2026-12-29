// Use a fresh browser per policy. Sample the Web Audio output before
// sending any input, including calls to Runtime.evaluate with userGesture.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = '.local/arrival/'
mkdirSync(dir, { recursive: true })
for (const allowed of [true, false]) {
  const policy = allowed ? 'no-user-gesture-required' : 'document-user-activation-required'
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-gpu', '--autoplay-policy=' + policy],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => {
      const connect = AudioNode.prototype.connect
      AudioNode.prototype.connect = function (target, ...rest) {
        if (this instanceof AudioWorkletNode && target === this.context.destination) {
          const tap = this.context.createAnalyser()
          connect.call(this, tap)
          const samples = new Float32Array(tap.fftSize)
          window.sampleFM = () => {
            tap.getFloatTimeDomainData(samples)
            return { state: tap.context.state, time: tap.context.currentTime, peak: Math.max(...samples) }
          }
        }
        return connect.call(this, target, ...rest)
      }
    })
    const session = await page.context().newCDPSession(page)
    const observe = async () =>
      (
        await session.send('Runtime.evaluate', {
          userGesture: false,
          returnByValue: true,
          expression: `({
   ...window.sampleFM?.(), active:navigator.userActivation.hasBeenActive,screen:document.body?.dataset.screen,
   hint:!!document.querySelector('.soundHint')?.offsetHeight,
   title:document.querySelector('#nowPlaying')?.textContent,
   status:window.vd?.sound.bus?.state.status
 })`,
        })
      ).result.value
    await page.goto(process.argv[2] || 'http://127.0.0.1:5281/?qa')
    for (let i = 0; i < 600 && (await observe()).screen !== 'home'; i++) await page.waitForTimeout(200)
    const audible = async () => {
      for (let i = 0; i < 100; i++) {
        const x = await observe()
        if (x.peak > 0.001 && x.time > 0.35 && !x.hint) return x
        await page.waitForTimeout(100)
      }
      throw Error(JSON.stringify(await observe()))
    }
    await page.waitForTimeout(950)
    const first = await observe()
    console.log(policy, first)
    assert.equal(first.active, false)
    writeFileSync(
      dir + policy + '.jpg',
      Buffer.from(
        (await session.send('Page.captureScreenshot', { format: 'jpeg', quality: 94 })).data,
        'base64',
      ),
    )
    if (!allowed) {
      assert.equal(first.hint, true)
      assert.equal(first.peak, 0)
      await page.keyboard.press('Space')
    }
    const heard = await audible()
    console.log('music', heard)
    assert.equal(heard.active, !allowed)
    assert.equal(heard.screen, 'home')
    assert.equal(heard.state, 'running')
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
