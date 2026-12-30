import type { Model } from 'raysynapse'
import { bayStart, circuit, sector, tile } from './route.ts'

export const coatingTypes = ['Parlak', 'Metalik', 'Sedefli', 'Mat', 'Krom'] as const
export const validCoating = (n: unknown) =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < coatingTypes.length ? n : 0

// Keep colour and underglow separate from the surface finish.
export function carMaterials(model: Model, id: string) {
  const paint = model.material('paint')
  paint.shader = 'lacquer'
  if (model.materials.includes('carbon')) {
    const carbon = model.material('carbon')
    carbon.shader = 'composite'
    carbon.coat = 0.72
    carbon.lobes.coatRoughness = 0.125
  }
  const metalFinish = { alloy: [0.235, 0.89, 0.46], rotor: [0.39, 0.72, 0.64], metal: [0.175, 0.94, 0.24] }
  for (const [tag, [roughness, metallic, anisotropy]] of Object.entries(metalFinish)) {
    if (!model.materials.includes(tag)) continue
    const m = model.material(tag)
    m.roughness = roughness
    m.metallic = metallic
    m.lobes.anisotropy = anisotropy
  }
  const gloss = id === 'porsche' ? 0.064 : id === 'cheetah' ? 0.083 : 0.072
  // Base roughness, metallic, normal scale, coat weight, coat roughness.
  const profiles = [
    [0.31, 0.39, 0.19, 1, gloss],
    [0.32, 0.74, 0.32, 1, 0.083],
    [0.295, 0.44, 0.23, 0.98, 0.089],
    [0.67, 0.21, 0.16, 0.17, 0.41],
    [0.155, 1, 0.045, 0.84, 0.068],
  ]
  return (kind: number) => {
    const [rough, metal, normal, strength, coatRoughness] = profiles[validCoating(kind)]
    paint.roughness = rough
    paint.metallic = metal
    paint.normalScale = normal
    paint.coat = strength
    paint.lobes.coatRoughness = coatRoughness
  }
}

// Each pair is tied to the actual sign/structure positions, not the vehicle.
// The nearer sources stand in for light bouncing off the roadside at night.
// Keep both ends dark before reusing a light across 192 m block boundaries.
type Pool = readonly [number, number, number, number]
const frontage: readonly (readonly [Pool, Pool])[] = [
  [
    [43, 158, 24, 76],
    [92, 18, 92, 160],
  ],
  [
    [72, 33, 71, 112],
    [35, 11, 94, 53],
  ],
  [
    [72, 140, 36, 10],
    [120, 109, 69, 24],
  ],
  [
    [23, 107, 36, 89],
    [59, 146, 13, 174],
  ],
  [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  [
    [96, 26, 73, 109],
    [96, 26, 73, 109],
  ],
  [
    [38, 118, 21, 74],
    [76, 9, 65, 89],
  ],
]
export function reflectedPool(d: number, index: 0 | 1) {
  const at = d - Math.floor(d / circuit) * circuit
  const block = Math.floor(at / tile)
  const zone = sector(at - 36)
  const [center, r, g, b] = frontage[zone][index]
  const delta = block * tile + center - at
  const x = index === 0 ? -1 : 1
  const gain = Math.max(0, 1 - (delta / 22) ** 2) ** 2
  // The towers stand halfway along spans 2, 4 and 7.
  const span = block - bayStart / tile
  const warm = zone === 5 && span === 4
  const active = zone !== 5 || span === 2 || span === 4 || span === 7
  return {
    delta,
    side: x,
    intensity: (active && gain > 0
      ? warm
        ? [102 * gain, 61 * gain, 22 * gain]
        : [r * gain, g * gain, b * gain]
      : [0, 0, 0]) as [number, number, number],
  }
}
