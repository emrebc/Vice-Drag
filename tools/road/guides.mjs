// Outside of each bend. Same shader, tangent and tile origin as the asphalt.
import sharp from 'sharp'
import { Model } from './mesh.mjs'
import { signCase } from './signs.mjs'

for (const [i, side] of [
  [1, -1],
  [4, 1],
]) {
  const g = new Model('Parkway • chevrons')
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="320">
  <rect width="256" height="320" fill="#e8ab1e"/>
  <rect x="6" y="6" width="244" height="308" rx="12" fill="none" stroke="#16191b" stroke-width="6"/>
  <path transform="translate(128 160) scale(${-side},1)" d="M-102 -134 H-10 L106 0 -10 134 H-102 L13 0Z" fill="#101320"/></svg>`)
  g.define('Through', { albedo: await sharp(svg).webp({ lossless: true }).toBuffer(), unlit: true })
  const x = side * 12.62
  for (const distance of [22, 59, 96, 133, 170]) {
    const z = -distance
    g.box('Steel', 0x969591, x, 0.75, z - 0.126, 0.09, 3.2, 0.076)
    g.box('Steel', 0x736e62, x, -0.37, z - 0.126, 0.42, 1.04, 0.42)
    signCase(g, 'Through', 0x74716d, x, 2.2, z, 1, 1.25, z - 0.054, [0.016, 0.016, 0.016, 0.016])
  }
  await g.export('public/road/guide-' + i + '.glb')
}
