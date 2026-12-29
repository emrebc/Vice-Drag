// Convert the source parts before the shared paint, plate, optics and wheel passes.
import * as T from 'three'
import sharp from 'sharp'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { extents } from './mesh.mjs'

// Keep a compact, independent index per material. Simply changing the index
// leaves stray vertices in the tyre bounds and breaks the axle pivot.
export function separate(g, assign, add) {
  const groups = new Map(),
    ix = g.index.array,
    xyz = g.attributes.position.array
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i],
      b = ix[i + 1],
      c = ix[i + 2]
    const mid = (k) => (xyz[3 * a + k] + xyz[3 * b + k] + xyz[3 * c + k]) / 3
    const name = assign(mid(0), mid(1), mid(2), a, b, c)
    if (!name) continue
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(a, b, c)
  }
  for (const [name, indices] of groups) {
    const out = new T.BufferGeometry(),
      ix = Uint32Array.from(indices)
    const [remap, n] = MeshoptSimplifier.compactMesh(ix)
    for (const [key, attr] of Object.entries(g.attributes)) {
      const k = attr.itemSize,
        data = new Float32Array(n * k)
      for (let j = 0; j < remap.length; j++) {
        if (remap[j] === 0xffffffff) continue
        for (let t = 0; t < k; t++) data[remap[j] * k + t] = attr.array[j * k + t]
      }
      out.setAttribute(key, new T.BufferAttribute(data, k))
    }
    out.setIndex(new T.BufferAttribute(ix, 1))
    add(name, out)
  }
}

// The source uses a flat photograph for each wheel face. Replace it with
// a turned tyre profile, rim, five pairs of spokes, hub, brake disc and studs.
export function wheelSet(add, halfTrack, radius, axles, tread = 0.222) {
  for (const side of [-1, 1])
    for (const z of axles) {
      const x = side * halfTrack,
        r = radius,
        half = tread / 2
      const lathe = (material, profile) => {
        const g = new T.LatheGeometry(
          profile.map(([u, v]) => new T.Vector2(u * r, v * half)),
          64,
        )
        add(material, g.rotateZ((-Math.PI / 2) * side).translate(x, r, z))
      }
      lathe('rubber', [
        [0.57, -0.86],
        [0.72, -1],
        [0.88, -0.985],
        [0.97, -0.89],
        [1, -0.73],
        [1, -0.4],
        [0.978, -0.36],
        [1, -0.32],
        [1, 0.32],
        [0.978, 0.36],
        [1, 0.4],
        [1, 0.73],
        [0.97, 0.89],
        [0.88, 1],
        [0.76, 1.03],
        [0.754, 1.05],
        [0.73, 1.05],
        [0.72, 1],
        [0.57, 0.88],
      ])
      lathe('alloy', [
        [0.59, -0.93],
        [0.628, -0.93],
        [0.628, 0.91],
        [0.6, 1.02],
        [0.55, 1.02],
        [0.55, 0.84],
        [0.57, 0.78],
        [0.57, -0.93],
      ])
      lathe('rotor', [
        [0, 0.3],
        [0.48, 0.3],
        [0.48, 0.45],
        [0, 0.45],
      ])
      lathe('alloy', [
        [0, 0.35],
        [0.19, 0.65],
        [0.17, 0.93],
        [0.11, 1.03],
        [0, 1.03],
      ])
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 0.4
        for (const split of [-1, 1]) {
          const spoke = new T.BoxGeometry(0.042, 0.46 * r, 0.046).rotateX(split * 0.19)
          add(
            'alloy',
            spoke
              .translate(0, 0.345 * r, split * 0.046)
              .rotateX(a)
              .translate(x + side * half * 0.8, r, z),
          )
        }
        add(
          'metal',
          new T.CylinderGeometry(0.013, 0.013, 0.022, 12)
            .rotateZ(Math.PI / 2)
            .translate(x + side * half * 0.965, r + 0.13 * r * Math.cos(a), z + 0.13 * r * Math.sin(a)),
        )
      }
    }
}
export async function commercialParts(id, parts, add, maps) {
  const bounds = extents(parts.map((p) => p.g)),
    mid = bounds.getCenter(new T.Vector3())
  const scale = (id === 'scania' ? 6.05 : 6.65) / (bounds.max.z - bounds.min.z)
  for (const { g } of parts) g.translate(-mid.x, -bounds.min.y, -mid.z).scale(scale, scale, scale)
  if (id === 'sprinter') {
    const slots = [
      'trim',
      null,
      'paint',
      'red',
      'metal',
      null,
      'metal',
      'backup',
      'trim',
      'dark',
      'glass',
      'trim',
      'red',
      'dark',
      'trim',
    ]
    for (const { g, key } of parts) {
      if (key === 1) continue
      if (key === 5) separate(g, (_x, _y, z) => (z > 0 ? 'tail' : 'head'), add)
      else if (key === 0)
        separate(
          g,
          (x, y, z) => {
            const dz = Math.min(Math.abs(z + 2.324), Math.abs(z - 1.771))
            if (Math.abs(x) > 0.6 && Math.hypot(dz, y - 0.401) < 0.414) return
            return 'trim'
          },
          add,
        )
      else if (key === 12) separate(g, (x, y) => (y > 2 ? 'red' : 'tail'), add)
      else add(slots[key], g)
    }
    return
  }

  // Retain the original markings, grille, suspension, tanks and hazard
  // stripes from the two UV atlases. Isolate the blue metal for traffic paint.
  const samples = []
  for (const [key, slot] of ['cabTrim', 'chassisTrim'].entries()) {
    const tex = parts.find((p) => p.key === key).texture
    maps[slot] = await sharp(tex).resize(1280).removeAlpha().png().toBuffer()
    samples[key] = await sharp(tex).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  }
  for (const [i, { g, key }] of parts.entries()) {
    // Preserve UV borders in the fine cab and frame panels.
    const uv = g.attributes.uv.array
    const [ix] = MeshoptSimplifier.simplifyWithAttributes(
      g.index.array,
      g.attributes.position.array,
      3,
      uv,
      2,
      [0.3, 0.3],
      null,
      Math.ceil((g.index.count * 0.31) / 3) * 3,
      0.008,
      ['Prune'],
    )
    g.setIndex(new T.BufferAttribute(ix, 1))
    const { info, data } = samples[key]
    separate(
      g,
      (x, y, z, a, b, c) => {
        if (i >= 71 && i <= 80) return 'rubber'
        if ((i >= 81 && i <= 84) || (i >= 86 && i <= 91)) return 'alloy'
        const u = (uv[a * 2] + uv[b * 2] + uv[c * 2]) / 3,
          v = (uv[a * 2 + 1] + uv[b * 2 + 1] + uv[c * 2 + 1]) / 3
        const off =
          3 *
          (Math.floor((((u % 1) + 1) % 1) * info.width) +
            Math.floor((((v % 1) + 1) % 1) * info.height) * info.width)
        const [r, g, b1] = [data[off], data[off + 1], data[off + 2]]
        if (b1 > 1.37 * r && b1 > 1.15 * g && b1 > 52) return 'paint'
        if (
          !key &&
          y > 1.99 &&
          y < 2.86 &&
          (z < -2.55 || (Math.abs(x) > 1.06 && z < -1.59)) &&
          Math.max(r, g, b1) < 70
        )
          return 'glass'
        return key ? 'chassisTrim' : 'cabTrim'
      },
      add,
    )
  }
}
export function commercialDetail(id, add) {
  if (id === 'sprinter') {
    wheelSet(add, 0.851, 0.4, [-2.324, 1.771])
    return
  }
  for (const side of [-1, 1]) {
    // Place new glass just above the baked circular rear lamp housings.
    for (const x of [0.591, 0.721]) {
      add(
        'tail',
        new T.CylinderGeometry(0.059, 0.059, 0.014, 40).rotateX(Math.PI / 2).translate(side * x, 0.93, 2.976),
      )
    }
    const aim = new T.BoxGeometry(0.276, 0.192, 0.018).rotateY(-side * 0.145)
    add('head', aim.translate(0.93 * side, 0.75, -2.766))
    // Amber clearance markers on the cab and on the mudguard.
    for (const [x, y, z] of [
      [1.066, 3.545, -0.844],
      [1.201, 1.012, 2.87],
      [1.201, 1.012, 0.435],
    ]) {
      add('marker', new T.BoxGeometry(0.058, 0.037, 0.085).translate(side * x, y, z))
    }
  }
  add('trim', new T.BoxGeometry(0.415, 0.22, 0.222).translate(0, 0.949, 2.876))
}
