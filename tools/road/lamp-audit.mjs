// Sample each longitudinal row before tone mapping. Exclude paint stripes
// and the shoulder from the outer wheel-track measurement.
import sharp from 'sharp'
import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP, KHRMaterialsEmissiveStrength, KHRMaterialsUnlit } from '@gltf-transform/extensions'
import { inspectDeck } from './inspect.mjs'
import assert from 'node:assert/strict'
import { roadLights } from './test-lights.mjs'
const io = new NodeIO().registerExtensions([KHRMaterialsEmissiveStrength, EXTTextureWebP, KHRMaterialsUnlit])
const inputs = process.argv.slice(2)
if (!inputs.length) inputs.push('public/road/deck.glb')
for (const [index, name] of inputs.entries()) {
  const doc = await io.read(name)
  const material = doc
    .getRoot()
    .listMaterials()
    .find((x) => x.getName() === 'Macadam')
  const mask = material.getEmissiveTexture().getImage()
  const {
    data,
    info: { width: w, height: h },
  } = await sharp(mask).greyscale().raw().toBuffer({ resolveWithObject: true })
  const rows = []
  for (let j = 0; j < h; j++) {
    let total = 0,
      samples = 0
    for (let i = 0; i < w; i++) {
      const x = Math.abs(((i + 0.5) / w - 0.5) * 22.8)
      if (x < 6.4 || x > 8.8) continue
      total += data[j * w + i]
      samples++
    }
    rows.push(total / samples)
  }
  const average = (t) => t.reduce((sum, n) => sum + n, 0) / t.length
  const harmonic = (k) =>
    2 *
    Math.hypot(
      average(rows.map((v, i) => v * Math.cos((k * 2 * Math.PI * i) / h))),
      average(rows.map((v, i) => v * Math.sin((k * 2 * Math.PI * i) / h))),
    )
  console.log(name, { w, h, mean: average(rows), amplitude24m: harmonic(1), amplitude12m: harmonic(2) })
  // The final argument is always the candidate, preceding arguments are reference decks.
  if (index === inputs.length - 1) {
    assert(harmonic(1) < 3, '24 m lighting pulse present on the outer lanes')
    assert(harmonic(2) < 1.5, '12 m lighting pulse present on the outer lanes')
    await inspectDeck(doc.getRoot())
    for (const offset of [0, 192, 384]) {
      for (const d of [12, 60, 108, 156]) {
        const sources = roadLights(offset + d, 5).filter((l) => Math.abs(l.position[2] + offset + d) < 0.001)
        assert.equal(sources.length, 1)
        const [lamp] = sources
        assert.equal(lamp.position[0], d === 12 || d === 108 ? -8.727 : 8.727)
        assert(lamp.position[1] < 8.904 && lamp.position[1] > 8.7, 'Light should sit just below the diffuser')
        assert(lamp.intensity.every((v) => v > 0))
        assert(lamp.direction[0] * lamp.position[0] < 0 && lamp.direction[1] < 0)
      }
    }
  }
}
