import { Vector3 } from 'three'
import sharp from 'sharp'
import { extents } from './mesh.mjs'
import { separate } from './commercial.mjs'

// Indexed using the pinned source materials, before any merging or LOD reduction.
export const fleetModels = {
  hellcat: {
    rotation: Math.PI,
    budget: 245000,
    slots:
      'dark calipers dark rotor trim trim head metal head dark paint glass trim dark tail lens alloy metal red metal trim metal dark rubber',
  },
  golf: {
    rotation: 0,
    budget: 110000,
    slots:
      'trim glass paint trim dark trim red metal head red backup tail rotor dark rubber rubber alloy calipers skip skip skip skip skip skip dark metal dark lens metal backup red',
  },
  ranger: {
    rotation: Math.PI / 2,
    budget: 128000,
    slots:
      'paint trim grey dark glass trim red metal dark trim head alloy dark trim metal dark dark rubber alloy',
  },
  cx5: { rotation: Math.PI, budget: 104000, slots: 'tail trim head paint alloy dark glass rubber' },
  q7: {
    rotation: Math.PI,
    slots:
      'orange backup tail trim glass orange head metal paint rubber calipers alloy dark trim trim paint metal metal',
  },
  taxi: { rotation: Math.PI, slots: 'paint dark skip head glass trim rubber taxiSign' },
}

export async function fitFleet(id, parts, add, maps, length) {
  // The four source hub emblems are detached from the wheels.
  if (id === 'golf')
    parts = parts.filter((_, i) => ![2, 3, 4, 20, 21, 22, 27, 28, 29, 85, 86, 87].includes(i))
  const b = extents(parts.map((p) => p.g)),
    mid = b.getCenter(new Vector3())
  const scale = length / (b.max.z - b.min.z)
  const slots = fleetModels[id].slots.split(' ')
  for (const { key, g, texture, ancestor } of parts) {
    g.translate(-mid.x, -b.min.y, -mid.z).scale(scale, scale, scale)
    const mat = slots[key]
    if (!mat) throw Error('Unmapped material ' + id + ' ' + key)
    if (id === 'taxi') {
      if (key === 3) {
        separate(g, (_x, _y, z) => (z > 0 ? 'tail' : 'head'), add)
        continue
      }
      if (key === 6) {
        separate(
          g,
          (x, y, z) => {
            const d = Math.hypot(y - 0.344, z - (z > 0 ? 1.35 : -1.585))
            if (Math.abs(x) < 0.58 || d > 0.37) return 'trim'
            return d > 0.215 ? 'rubber' : 'alloy'
          },
          add,
        )
        continue
      }
      if (key === 0 || key === 7)
        maps[mat] = await sharp(texture)
          .resize(key === 7 ? 512 : 1536)
          .removeAlpha()
          .png()
          .toBuffer()
    }
    if (id === 'hellcat' && key === 6 && ancestor.startsWith('Base')) {
      add('backup', g)
      continue
    }
    if (id === 'ranger' && key === 10) {
      separate(g, (_x, _y, z) => (z > 0 ? 'tail' : 'head'), add)
      continue
    }
    if (id === 'q7' && key === 4 && ancestor.startsWith('q7-15_backli')) {
      add('tail', g)
      continue
    }
    if (id === 'q7' && key === 4 && ancestor.startsWith('q7-15_frontl')) {
      add('head', g)
      continue
    }
    if (id === 'golf' && key === 8 && extents([g]).max.z > -1) {
      add('metal', g)
      continue
    }
    if (id === 'q7' && key === 2) {
      separate(g, (_x, y) => (y > 1.4 ? 'red' : 'tail'), add)
      continue
    }
    add(mat, g)
  }
}
