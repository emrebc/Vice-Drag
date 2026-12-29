import type { Renderer } from 'raysynapse'

// A continuous falloff from the two sills and valances. The local lamps add
// reflections from the actual asphalt on top of this diffuse pool.
export async function underglow(r: Renderer) {
  const glow = r.createMesh({
    positions: [-2.1, 0.023, -3.5, 2.1, 0.023, -3.5, 2.1, 0.023, 3.5, -2.1, 0.023, 3.5],
    uvs: [0, 0, 1, 0, 1, 1, 0, 1],
    indices: [0, 2, 1, 0, 3, 2],
    material: { base: [1, 1, 1, 1], unlit: true, blend: true, doubleSided: true },
  })
  const field = document.createElement('canvas')
  const w = (field.width = 192),
    h = (field.height = 320)
  const ctx = field.getContext('2d')!
  const img = ctx.createImageData(w, h)
  for (let i = 0; i < w * h; i++) {
    const x = Math.abs((((i % w) + 0.5) / w - 0.5) * 4.2)
    const z = Math.abs(((Math.floor(i / w) + 0.5) / h - 0.5) * 7)
    // Rounded footprint in metres. Fade over the wheel wells, preserving tyre contact.
    const d = Math.hypot(Math.max(0, x - 0.57), Math.max(0, z - 1.84)) - 0.27
    const wheel = Math.exp(-(((z - 1.34) / 0.42) ** 2 + ((x - 0.88) / 0.32) ** 2))
    const light = 0.35 * Math.exp(-((d / 0.21) ** 2)) + 0.15 * Math.exp(-((d / 0.57) ** 2))
    img.data.set([255, 255, 255, 255 * light * (1 - 0.9 * wheel)], i * 4)
  }
  ctx.putImageData(img, 0, 0)
  await glow.setTexture(glow.materials[0], field)
  return r.spawn(glow, { visible: false })
}
