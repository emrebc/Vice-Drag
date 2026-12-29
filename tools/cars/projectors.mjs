// Machine real apertures out of the original lamp covers, then seat projector
// assemblies in them. Work in vehicle space (+Y up, -Z forward). All new
// surfaces share the original headlamp material, optical maps and draw call.
// Usage from the repo root: node tools/cars/projectors.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { io } from './mesh.mjs'
import { signatures } from './signatures.mjs'
import { anchorRubber } from './rig.mjs'
import { barrel, contour, fitGuard } from './barrels.mjs'

const source = process.env.RAW_CARS || '.local/xenon/original-cars/'
const target = '.local/finish/optics/'
const round = (v) => +v.toFixed(6)
const tau = Math.PI * 2
const smooth = (t) => t * t * (3 - 2 * t)
const lerp = (a, b, t) => a + (b - a) * t
const EPS = 1e-8

// From the front, find the outermost surface, including any double skins.
// Interpolate both depth and UV before clipping any triangles.
function sampler(p) {
  const xyz = p.getAttribute('POSITION').getArray()
  const uv = p.getAttribute('TEXCOORD_0').getArray()
  const ix = p.getIndices().getArray()
  const triangles = []
  for (let i = 0; i < ix.length; i += 3) {
    const a = 3 * ix[i],
      b = 3 * ix[i + 1],
      c = 3 * ix[i + 2]
    if (Math.min(xyz[a + 2], xyz[b + 2], xyz[c + 2]) > 0) continue
    const x = xyz[a],
      y = xyz[a + 1],
      bx = xyz[b] - x,
      by = xyz[b + 1] - y,
      cx = xyz[c] - x,
      cy = xyz[c + 1] - y
    const det = bx * cy - cx * by
    if (Math.abs(det) < 1e-13) continue
    triangles.push({
      a,
      b,
      c,
      x,
      y,
      bx,
      by,
      cx,
      cy,
      det,
      low: Math.min(x, xyz[b], xyz[c]) - EPS,
      high: Math.max(x, xyz[b], xyz[c]) + EPS,
      floor: Math.min(y, xyz[b + 1], xyz[c + 1]) - EPS,
      ceil: Math.max(y, xyz[b + 1], xyz[c + 1]) + EPS,
    })
  }
  return (x, y) => {
    let best = null
    for (const t of triangles) {
      if (x < t.low || x > t.high || y < t.floor || y > t.ceil) continue
      const u = ((x - t.x) * t.cy - (y - t.y) * t.cx) / t.det
      const v = ((y - t.y) * t.bx - (x - t.x) * t.by) / t.det
      if (u < -EPS || v < -EPS || u + v > 1 + EPS) continue
      const { a, b, c } = t
      const z = (1 - u - v) * xyz[a + 2] + u * xyz[b + 2] + v * xyz[c + 2]
      if (!best || z < best.z) {
        const interp = (k) =>
          (1 - u - v) * uv[(a / 3) * 2 + k] + u * uv[(b / 3) * 2 + k] + v * uv[(c / 3) * 2 + k]
        best = { z, u: interp(0), v: interp(1) }
      }
    }
    return best
  }
}

// Keep the white guide on the cover, not down the wall of a cut. The
// paths live in the same 1 mm coordinates as the emitter atlas. Test their
// full width, even between dashes, and also reserve the BMW's halo.
async function clearances(id) {
  const { bulbs, drl } = signatures[id]
  const tracks = drl.map(([w, d]) => '<path stroke-width="' + w + '" d="' + d + '"/>').join('')
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1160" height="1200"><g fill="none" stroke="white">' +
    tracks +
    '</g></svg>'
  const pixels = await sharp(Buffer.from(svg)).extractChannel('alpha').raw().toBuffer()
  return bulbs.map(([x, y, r, _, halo]) => {
    if (id === 'porsche') return r > 50 ? r * 0.56 : r * 0.92
    if (id === 'hellcat') return r * 0.89
    let limit = r
    for (let u = -r; u <= r; u++)
      for (let v = -r; v <= r; v++) {
        if (pixels[(y + v) * 1160 + x + u] > 16) limit = Math.min(limit, Math.hypot(u, v))
      }
    return Math.max(r * 0.54, Math.min((halo ? 0.69 : 0.938) * r, limit - 1.25))
  })
}

async function fit(id, head, traffic) {
  const sample = sampler(head)
  const bulbs = signatures[id].bulbs
  const limits = await clearances(id)
  const holes = []
  const [width, height] = head.getMaterial().getEmissiveTexture().getSize()
  const span = id === 'scania' ? 2.32 : ['sprinter', 'ranger'].includes(id) ? 2.06 : 1.92
  const dy = width / (span * height)
  for (const side of [-1, 1])
    for (const [j, [cx, cy]] of bulbs.entries()) {
      const x = side * cx * 0.001,
        y = cy * 0.001
      // On the 911 the four satellites surround a larger central reflector.
      // Keep the independent bezels clear of each other and the outer seal.
      let r = limits[j] * 0.001
      for (const [k, b] of bulbs.entries())
        if (j !== k && id !== 'porsche') {
          r = Math.min(r, 0.00047 * Math.hypot(b[0] - cx, b[1] - cy))
        }
      const style = barrel(id, j)
      const count = style.samples
      const angles = Array.from({ length: count }, (_, k) => [
        Math.cos((k * tau) / count),
        Math.sin((k * tau) / count),
      ])
      let center = sample(x, y)
      // The Challenger's factory annular openings have no central faces.
      // Read their reference plane from the surrounding ring itself.
      if (id === 'hellcat') {
        const ring = angles
          .map(([a, b]) => sample(x + a * r, y + b * r))
          .filter(Boolean)
          .sort((a, b) => a.z - b.z)
        assert.ok(ring.length >= count / 2)
        const tang = ring[Math.floor(ring.length / 2)]
        center = { z: tang.z, u: 0.5 + x / span, v: (0.86 - y) * dy }
      }
      assert.ok(center, id + ' projector center ' + cx)
      if (id !== 'hellcat') {
        // Make the aperture smaller on narrow swept-back covers, never move
        // the optical axis or let a rim overlap a painted edge.
        for (let pass = 0; pass < 12; pass++) {
          const clear = angles.every(([a, b]) => sample(x + a * r * 1.02, y + b * r * 1.02))
          if (clear) break
          r *= 0.95
        }
      }
      const { z } = center
      const edge = angles.map(([a, b]) => sample(x + r * a, y + r * b)?.z ?? z)
      // Central angle is that of the lens, not the surrounding bodywork.
      // Ease the slope only towards the centre so the outer bezel follows
      // even a strongly raked lamp glass without a visible gap.
      const gradient = (dir) => (angles.reduce((v, a, i) => v + (edge[i] - z) * a[dir], 0) * 2) / (count * r)
      const sx = gradient(0),
        sy = gradient(1)
      const poly = angles.map(([a, b], i) => {
        const [c, d] = angles[(i + 1) % count]
        const nx = a + c,
          ny = b + d
        return [nx, ny, 0, r * (a * nx + b * ny)]
      })
      const low = Math.min(z, ...edge) - 0.003,
        high = Math.max(z, ...edge) + r * 1.05
      poly.push([0, 0, -1, -low], [0, 0, 1, high])
      holes.push({ x, y, r, angles, z, poly, low, high, edge, sx, sy, center, span, dy, traffic, style })
    }
  return holes
}

// Convex half-space subtraction. A triangle meeting the cut is split into
// convex outside pieces, so its UVs, vertex normals and original surface
// stay continuous right up to the socket. Only chassis faces may be cut.
function subtract(vertices, hole) {
  let inner = vertices
  const kept = []
  const { x, y } = hole
  for (const [nx, ny, nz, d] of hole.poly) {
    const distance = (v) => nx * (v[0] - x) + ny * (v[1] - y) + nz * v[2] - d
    const next = [],
      outside = []
    let before = inner.at(-1)
    let prev = distance(before)
    for (const point of inner) {
      const cur = distance(point)
      if ((cur > EPS && prev < -EPS) || (cur < -EPS && prev > EPS)) {
        const t = prev / (prev - cur)
        const inter = point.map((q, k) => lerp(before[k], q, t))
        next.push(inter)
        outside.push(inter)
      }
      if (cur <= EPS) next.push(point)
      if (cur >= -EPS) outside.push(point)
      before = point
      prev = cur
    }
    if (next.length < 3) return [vertices]
    if (outside.length >= 3) kept.push(outside)
    inner = next
  }
  return kept
}

// Author a fluted concave reflector and convex glass crown, with two steps
// in the retaining collar. Cross-sections give radius and inward setback in
// units of the aperture radius, progressing from the outer seal to the axis.
const profile = [
  [1.035, -0.011],
  [0.992, -0.046],
  [0.953, -0.041],
  [0.922, 0.038],
  [0.904, 0.37],
  [0.873, 0.48],
  [0.816, 0.637],
  [0.73, 0.801],
  [0.64, 0.921],
  [0.595, 0.875],
  [0.588, 0.65],
  [0.553, 0.57],
  [0.514, 0.6],
  [0.449, 0.51],
  [0.355, 0.435],
  [0.237, 0.38],
  [0.124, 0.347],
]
const distant = profile.filter((_, i) => ![1, 4, 7, 14, 16].includes(i))

function projector(hole, vertex, index) {
  const { x, y, r, angles, z, edge, sx, sy, center, span, dy, traffic, style } = hole
  const count = angles.length
  const surface = traffic ? distant : profile
  const slope = Math.hypot(sx, sy)
  const lensTilt = slope > 0 ? Math.min(0.68, 0.58 / slope) : 1
  const depthScale = style.depth * (1 + Math.max(0, slope - 1.15) * 0.34)
  const pts = []
  const faces = []
  for (const [rho, depth] of surface) {
    for (const [i, [a, b]] of angles.entries()) {
      const { radius, texRadius, relief } = contour(style, rho, a * Math.sign(x), b, r)
      const mx = r * radius * a,
        my = r * radius * b
      const localSlope = mx * sx + my * sy
      const curvedZ = (edge[i] - z) * radius
      const blend = smooth(Math.min(1, Math.max(0, (rho - 0.53) / 0.44)))
      const offset = lerp(localSlope * lensTilt, curvedZ, blend) + (depth * depthScale + relief) * r
      pts.push([
        x + mx,
        y + my,
        z + offset,
        0,
        0,
        0,
        center.u + (texRadius * a) / span,
        center.v - texRadius * b * dy,
      ])
    }
  }
  const tip = pts.length
  pts.push([x, y, z + 0.335 * r * depthScale, 0, 0, 0, center.u, center.v])
  for (let k = 0; k < surface.length; k++)
    for (let i = 0; i < count; i++) {
      const a = k * count + i,
        b = k * count + ((i + 1) % count)
      if (k === surface.length - 1) faces.push([a, tip, b])
      else faces.push([a, a + count, b], [b, a + count, b + count])
    }
  for (const face of faces) {
    const [a, b, c] = face.map((i) => pts[i])
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    const ex = c[0] - a[0],
      ey = c[1] - a[1],
      ez = c[2] - a[2]
    for (const v of [a, b, c]) {
      v[3] += dy * ez - dz * ey
      v[4] += dz * ex - dx * ez
      v[5] += dx * ey - dy * ex
    }
  }
  const mapped = pts.map((v) => vertex(v))
  for (const face of faces) index.push(...face.map((i) => mapped[i]))
  hole.apex = pts.at(-1)[2]
}

function machine(p, holes) {
  const head = p.getMaterial().getName() === 'head'
  const pos = p.getAttribute('POSITION')
  const xyz = pos.getArray()
  const ix = p.getIndices().getArray()
  const norm = p.getAttribute('NORMAL').getArray()
  const skin = p.getAttribute('JOINTS_0').getArray()
  const uv = p.getAttribute('TEXCOORD_0')?.getArray()
  const min = pos.getMin([]),
    max = pos.getMax([])
  const tools = holes.filter(
    (h) =>
      min[0] < h.x + h.r &&
      max[0] > h.x - h.r &&
      min[1] < h.y + h.r &&
      max[1] > h.y - h.r &&
      min[2] < h.high &&
      max[2] > h.low,
  )
  if (!tools.length) return 0

  const old = new Map(),
    split = new Map(),
    index = []
  const coords = [],
    normals = [],
    texcoords = [],
    joints = []
  function vertex(v, normalize = true) {
    const n = coords.length / 3
    coords.push(v[0], v[1], v[2])
    const len = normalize ? Math.hypot(v[3], v[4], v[5]) || 1 : 1
    normals.push(v[3] / len, v[4] / len, v[5] / len)
    if (uv) texcoords.push(v[6], v[7])
    joints.push(0, 0, 0, 0)
    return n
  }
  function read(a) {
    const i = a * 3
    return [
      xyz[i],
      xyz[i + 1],
      xyz[i + 2],
      norm[i],
      norm[i + 1],
      norm[i + 2],
      uv?.[a * 2] || 0,
      uv?.[a * 2 + 1] || 0,
    ]
  }
  function cutVertex(v) {
    const key = v.map((x) => Math.round(x * 1e7)).join(',')
    if (!split.has(key)) split.set(key, vertex(v))
    return split.get(key)
  }
  // Preserve the original vertices and skin indices outside a cut, even
  // across primitives where wheel and trim components share a material.
  function retain(a) {
    if (!old.has(a)) {
      const v = vertex(read(a), false)
      old.set(a, v)
      joints[v * 4] = skin[a * 4]
    }
    index.push(old.get(a))
  }
  let cuts = 0
  for (let i = 0; i < ix.length; i += 3) {
    const a = 3 * ix[i],
      b = 3 * ix[i + 1],
      c = 3 * ix[i + 2]
    const loZ = Math.min(xyz[a + 2], xyz[b + 2], xyz[c + 2]),
      hiZ = Math.max(xyz[a + 2], xyz[b + 2], xyz[c + 2])
    const lowX = Math.min(xyz[a], xyz[b], xyz[c]),
      highX = Math.max(xyz[a], xyz[b], xyz[c])
    const lowY = Math.min(xyz[a + 1], xyz[b + 1], xyz[c + 1]),
      highY = Math.max(xyz[a + 1], xyz[b + 1], xyz[c + 1])
    let pieces
    let changed = false
    for (const h of tools) {
      if (
        hiZ < h.low ||
        loZ > h.high ||
        highX < h.x - h.r ||
        lowX > h.x + h.r ||
        highY < h.y - h.r ||
        lowY > h.y + h.r
      )
        continue
      if (skin[4 * ix[i]] || skin[4 * ix[i + 1]] || skin[4 * ix[i + 2]]) continue
      pieces ??= [[read(ix[i]), read(ix[i + 1]), read(ix[i + 2])]]
      const next = []
      for (const polygon of pieces) {
        const parts = subtract(polygon, h)
        if (parts[0] !== polygon) changed = true
        next.push(...parts)
      }
      pieces = next
    }
    if (!changed) {
      retain(ix[i])
      retain(ix[i + 1])
      retain(ix[i + 2])
      continue
    }
    cuts++
    for (const part of pieces) {
      const verts = part.map(cutVertex)
      for (let k = 1; k + 1 < verts.length; k++) {
        const [u, v, w] = [verts[0], verts[k], verts[k + 1]]
        // A narrow cut can quantise to a single point on the GPU. Check
        // the cross product using the actual exported Float32 positions.
        const delta = (a, b, i) => Math.fround(coords[3 * a + i]) - Math.fround(coords[3 * b + i])
        const [x, y, z] = [0, 1, 2].map((i) => delta(v, u, i))
        const [a, b, c] = [0, 1, 2].map((i) => delta(w, u, i))
        if (y * c !== z * b || z * a !== x * c || x * b !== y * a) index.push(u, v, w)
      }
    }
  }
  if (!cuts && !head) return 0
  if (head) for (const h of holes) projector(h, vertex, index)
  assert.ok(index.length, 'empty part ' + p.getMaterial().getName())
  // Each input node in this fleet is rigidly bound to a single joint.
  // Refuse to discard secondary weights if a future vehicle uses blending.
  assert.ok(skin.every((v, i) => !(i % 4) || v === 0))
  assert.ok(
    p
      .getAttribute('WEIGHTS_0')
      .getArray()
      .every((v, i) => v === (i % 4 ? 0 : 255)),
  )
  const weights = new Uint8Array(joints.length)
  for (let j = 0; j < joints.length; j += 4) weights[j] = 255
  p.getAttribute('POSITION').setArray(Float32Array.from(coords))
  p.getAttribute('NORMAL').setArray(Float32Array.from(normals))
  if (uv) p.getAttribute('TEXCOORD_0').setArray(Float32Array.from(texcoords))
  p.getAttribute('JOINTS_0').setArray(Uint8Array.from(joints))
  p.getAttribute('WEIGHTS_0').setArray(weights)
  const IndexType = coords.length / 3 > 65535 ? Uint32Array : Uint16Array
  p.getIndices().setArray(IndexType.from(index))
  return cuts
}

const data = JSON.parse(readFileSync(source + 'manifest.json'))
const all = [...data.players, ...data.traffic]
mkdirSync(target, { recursive: true })
const report = []
for (const car of all) {
  const doc = await io.read(source + car.file)
  const root = doc.getRoot(),
    mesh = root.listMeshes()[0]
  const pieces = mesh.listPrimitives()
  const anchored = anchorRubber(doc, car)
  const head = pieces.find((p) => p.getMaterial().getName() === 'head')
  const before = car.triangles,
    bytes = car.bytes
  const triangles = () => pieces.reduce((total, p) => total + p.getIndices().getCount() / 3, 0)
  assert.equal(triangles(), before, car.id + ' catalog out of date')
  const extras = head.getExtras()
  if (extras.recessedProjectors) {
    report.push({ id: car.id, seats: extras.recessedProjectors, before, after: before, bytesAdded: 0 })
    writeFileSync(target + car.file, readFileSync(source + car.file))
    console.log(car.id, 'projectors already installed')
    continue
  }
  const holes = await fit(car.id, head, data.traffic.includes(car))
  if (car.id === 'scania') fitGuard(pieces)
  const counts = {}
  for (const p of pieces) {
    const count = machine(p, holes)
    if (count) counts[p.getMaterial().getName()] = count
  }
  // Check the frontmost surface at each emitter, in model space. A
  // retained outer cover would give a false flat light at this point.
  const probe = sampler(head)
  for (const h of holes) {
    const hit = probe(h.x, h.y)
    assert.ok(
      hit && Math.abs(hit.z - h.apex) < 0.0001 && hit.z - h.z > 0.003,
      car.id + ' blocked or shallow projector at ' + h.x,
    )
  }
  const seats = holes.map((h) => ({
    x: round(h.x),
    y: round(h.y),
    coverZ: round(h.z),
    lensZ: round(h.apex),
    radius: round(h.r),
    samples: h.angles.length,
  }))
  head.setExtras({ ...extras, recessedProjectors: seats })
  car.triangles = triangles()
  const result = await io.writeBinary(doc)
  car.bytes = result.length
  writeFileSync(target + car.file, result)
  report.push({
    id: car.id,
    seats,
    carved: counts,
    anchored,
    before,
    after: car.triangles,
    bytesAdded: car.bytes - bytes,
  })
  console.log(
    car.id,
    holes.length,
    car.triangles - before,
    car.bytes - bytes,
    JSON.stringify(counts),
    seats
      .filter((s) => s.x > 0)
      .map((s) => (s.radius * 1e3).toFixed(1))
      .join(' '),
  )
}
writeFileSync(target + 'manifest.json', JSON.stringify(data, null, 2) + '\n')
writeFileSync(target + 'report.json', JSON.stringify(report, null, 2) + '\n')
