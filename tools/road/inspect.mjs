// Contract between the road geometry, collision strip and fixed lamp positions.
import assert from 'node:assert/strict'
import sharp from 'sharp'

export function inspectPrimitive(name, p) {
  const xyz = p.getAttribute('POSITION').getArray(),
    indices = p.getIndices().getArray()
  const normal = p.getAttribute('NORMAL').getArray()
  assert(xyz.every(Number.isFinite) && normal.every(Number.isFinite))
  assert.equal(xyz.length, normal.length)
  assert.equal(indices.length % 3, 0)
  assert(indices.every((i) => i >= 0 && i * 3 < xyz.length))
  // Clip the triangle edges to the vertical driving envelope. A triangle that bridges
  // the complete width between pillars can obstruct the road even with all vertices outside.
  for (let i = 0; i < indices.length; i += 3) {
    let min = Infinity,
      max = -Infinity
    for (let j = 0; j < 3; j++) {
      const a = indices[i + j] * 3,
        b = indices[i + ((j + 1) % 3)] * 3
      const y0 = xyz[a + 1],
        y1 = xyz[b + 1]
      const accept = (x) => {
        min = Math.min(min, x)
        max = Math.max(max, x)
      }
      if (y0 >= 0.09 && y0 <= 2.8) accept(xyz[a])
      for (const y of [0.09, 2.8]) {
        if ((y0 - y) * (y1 - y) < 0) accept(xyz[a] + ((xyz[b] - xyz[a]) * (y - y0)) / (y1 - y0))
      }
    }
    const clear = name === 1 || name === 2 || name === 4 || name === 5 ? 11.98 : 11.399
    assert(
      min >= clear || max <= -clear,
      name + ' blocks driving corridor at ' + p.getMaterial().getName() + ' x ' + min + '..' + max,
    )
  }
}

// A second solid surface just under the sign can win the depth test in
// horizontal bands. Guard the full printed rectangle, excluding the rim.
export function inspectSigns(id, root) {
  const count = { 0: 3, 2: 1, 3: 3, 5: 3 }[id]
  if (!count) return
  const faces = []
  const solid = []
  for (const p of root.listMeshes().flatMap((m) => m.listPrimitives())) {
    const name = p.getMaterial().getName()
    const xyz = p.getAttribute('POSITION').getArray()
    const indices = p.getIndices().getArray()
    const artwork = /^(Through|Connector|Tab|Fascia)$/.test(name)
    const stride = artwork ? 6 : 3
    for (let i = 0; i < indices.length; i += stride) {
      const axes = [[], [], []]
      for (let j = i; j < i + stride; j++) for (let c = 0; c < 3; c++) axes[c].push(xyz[3 * indices[j] + c])
      const bounds = axes.flatMap((a) => [Math.min(...a), Math.max(...a)])
      if (artwork) faces.push(bounds)
      else solid.push({ bounds, name })
    }
  }
  assert.equal(faces.length, count)
  for (const [l, r, b, t, z, z1] of faces) {
    assert.equal(z, z1)
    for (const {
      bounds: [a, c, e, f, p, q],
      name,
    } of solid) {
      if (c <= l + 0.04 || a >= r - 0.04 || f <= b + 0.04 || e >= t - 0.04) continue
      assert(q <= z - 0.25 || p >= z + 0.25, 'Overlapping sign surface in model ' + id + ': ' + name)
    }
  }
}

export async function inspectDeck(root, walls) {
  const primitives = [...root.listMeshes(), ...walls.listMeshes()].flatMap((m) => m.listPrimitives())
  const byName = (n) => primitives.find((p) => p.getMaterial().getName() === n)
  // Keep the low barrier markers. Reject lenses, painted housings and rubber
  // bases in the 9 cm below the normal clearance test, including the shoulders.
  for (const [name, side] of [
    ['Gold markers', -1],
    ['Pearl markers', 1],
  ]) {
    const p = byName(name)
    assert.equal(p.getIndices().getCount(), 64 * 12 * 3)
    const xyz = p.getAttribute('POSITION').getArray()
    const locations = new Set()
    for (let i = 0; i < xyz.length; i += 3) {
      assert(Math.abs(xyz[i] * side - 11.62) < 0.052)
      assert(Math.abs(xyz[i + 1] - 0.776) < 0.045)
      locations.add(Math.round(-xyz[i + 2]))
    }
    assert.equal(locations.size, 64)
  }
  for (const p of primitives) {
    const xyz = p.getAttribute('POSITION').getArray()
    for (let i = 0; i < xyz.length; i += 3) {
      if (Math.abs(xyz[i]) > 9.7 || xyz[i + 1] <= 0 || xyz[i + 1] >= 0.09) continue
      assert.fail('Unexpected low road geometry at ' + xyz.slice(i, i + 3))
    }
  }
  for (const type of ['Sodium', 'Mercury']) {
    const xyz = byName(type).getAttribute('POSITION').getArray()
    const left = type === 'Sodium'
    const stops = new Map()
    for (let i = 0; i < xyz.length; i += 3) {
      const d = Math.round(-xyz[i + 2])
      if (!stops.has(d)) stops.set(d, [[], [], []])
      const set = stops.get(d)
      for (let k = 0; k < 3; k++) set[k].push(xyz[i + k])
    }
    assert.deepEqual(
      [...stops.keys()].sort((a, b) => a - b),
      left ? [12, 108] : [60, 156],
    )
    for (const [d, bounds] of stops) {
      const center = bounds.map((axis) => (Math.min(...axis) + Math.max(...axis)) / 2)
      assert(Math.abs(center[0] - (left ? -8.727 : 8.727)) < 0.00001)
      assert(Math.abs(center[1] - 8.941) < 0.00001)
      assert(Math.abs(Math.min(...bounds[1]) - 8.904) < 0.00001)
      assert(Math.abs(center[2] + d) < 0.00001)
      console.log(
        type,
        'diode',
        center.map((n) => +n.toFixed(3)),
      )
    }
  }
  const pavement = byName('Macadam')
  const positions = pavement.getAttribute('POSITION').getArray(),
    uvs = pavement.getAttribute('TEXCOORD_0').getArray()
  const colors = pavement.getAttribute('COLOR_0').getArray()
  const row = 37,
    intervals = 32,
    tileSize = row * (intervals + 1)
  assert.equal(pavement.getIndices().getCount() / 3, 8 * (row - 1) * intervals * 2)
  assert.equal(positions.length, 8 * tileSize * 3)
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[i * 3],
      z = positions[i * 3 + 2]
    assert(Math.abs(x - 22.8 * ((i % row) / (row - 1) - 0.5)) < 1e-5)
    assert.equal(positions[i * 3 + 1], 0)
    const line = Math.floor(i / row) % (intervals + 1)
    assert.equal(z, -24 * (Math.floor(i / tileSize) + line / intervals))
    if (Math.abs(x / 3.8 - Math.round(x / 3.8)) > 0.39 || line === intervals || line === 0) {
      assert(Math.abs(uvs[i * 2] - (x / 22.8 + 0.5)) < 1e-5)
      assert(Math.abs(uvs[i * 2 + 1] - (1 - line / intervals)) < 1e-5)
    }
    if (line === intervals) {
      const next = (i + row) % (8 * tileSize)
      for (let k = 0; k < 4; k++) assert.equal(colors[4 * i + k], colors[4 * next + k])
    }
  }
  const {
    data,
    info: { width, height, channels },
  } = await sharp(pavement.getMaterial().getBaseColorTexture().getImage())
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.equal(width, 4096)
  assert.equal(height, 4096)
  const patch = (x, z) => {
    const px = Math.floor((x / 22.8 + 0.5) * width),
      py = Math.floor((1 - z / 24) * height)
    const t = [0, 0, 0]
    for (let dx = -2; dx <= 2; dx++)
      for (let dy = -4; dy <= 4; dy++)
        for (let c = 0; c < 3; c++) t[c] += data[((py + dy) * width + px + dx) * channels + c] / 45
    return t
  }
  for (let d = 7; d < 24; d += 12) {
    for (const x of [-5.7, -1.9, 1.9, 5.7])
      assert(
        patch(x, d)[1] > patch(x, d + 3)[1] + 62,
        'lane paint should be bright in the middle of a stripe',
      )
    const left = patch(-9.5, d),
      right = patch(9.5, d)
    assert(left[0] > left[2] + 58 && right[2] > 154, 'left yellow and right white shoulder markings')
  }
  // The old centres and forward-facing lenses fall at 11 and 10.942 m
  // in each 12 m marking interval. Inspect the complete repeating tile.
  const mask = await sharp(pavement.getMaterial().getEmissiveTexture().getImage())
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const emission = (x, d) => {
    const { width: w, height: h } = mask.info
    const px = Math.floor((x / 22.8 + 0.5) * w),
      py = Math.floor((1 - d / 24) * h)
    let sum = 0
    for (let j = -1; j <= 1; j++) for (let i = -3; i <= 3; i++) sum += mask.data[(py + j) * w + px + i]
    return sum / 21
  }
  for (const d of [10.942, 11, 22.942, 23]) {
    for (const x of [-5.7, -1.9, 1.9, 5.7]) {
      assert(patch(x, d)[1] < 130 && emission(x, d) < 80, 'Bright spot between lane stripes')
    }
    for (const x of [-9.5, 9.5]) {
      // Continuous edge paint is bright. Reject a separate peak in it.
      const nearby = (emission(x, d - 0.5) + emission(x, d + 0.5)) / 2
      assert(emission(x, d) < nearby + 45, 'Isolated shoulder marker')
    }
  }
}
