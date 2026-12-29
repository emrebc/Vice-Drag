import { hotelDetails, venue } from './streets.mjs'
import { emblem } from './emblem.mjs'
import {
  T,
  pi,
  c,
  s,
  pick,
  rand,
  range,
  rod,
  box,
  quad,
  tri,
  slab,
  lid,
  wall,
  outline,
  add,
  mul,
  mix,
  sign,
} from './mesh.mjs'

// Follow the same perimeter distance as wall() so each extruded mullion
// lines up with the pane texture, including the two curved corners.
// Only build the two sides of each façade that can face a driver.
function windowProfiles(profile, y, height, pitch, side, projection, edge) {
  let travelled = 0,
    pane = 1
  for (let i = 0; i < profile.length; i++) {
    const a = profile[i],
      b = profile[(i + 1) % profile.length]
    const len = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (!len) continue
    const tx = (b[0] - a[0]) / len,
      tz = (b[1] - a[1]) / len
    const nx = -tz,
      nz = tx
    const visible = -side * nx > 0.12 || nz > 0.12
    while (pane * pitch < travelled + len) {
      const u = pane * pitch - travelled
      pane++
      if (!visible) continue
      const p = (l, h, d) => [a[0] + (u + l) * tx + d * nx, y + h, a[1] + (u + l) * tz + d * nz]
      const trim = (m, l1, d1, l2, d2) =>
        quad(m, p(l1, 0, d1), p(l2, 0, d2), p(l2, height, d2), p(l1, height, d1))
      const w = projection * 0.47
      trim(1, -w, -0.01, -w, projection)
      trim(edge, -w, projection, w, projection)
      trim(5, w, projection, w, -0.01)
      if (projection > 0.2) trim(4, -w * 0.33, projection + 0.012, w * 0.33, projection + 0.012)
    }
    travelled += len
  }
}

// Terrace towers have a glazed curtain wall behind floor plates and recessed penthouses.
export function tower(x, z, w, d, floors, style = 0, near = true, facade) {
  const y = -2.4,
    step = range(3.05, 3.65),
    height = step * floors
  const mat = pick([0, 1, 3, 5, 8, 25, 26, 30])
  const neon = pick([16, 17, 18, 19, 21, 23]),
    rim = neon === 16 ? 10 : neon === 18 ? 11 : neon === 19 ? 12 : 9
  const r =
    style === 0
      ? 0.0
      : style === 1
        ? Math.min(w, d) * 0.22
        : style === 2
          ? Math.min(w, d) * 0.47
          : Math.min(w, d) * 0.07
  const angle = style === 3 ? 0.18 : 0
  const profile = (pad = 0) =>
    outline(x, z, w + 2 * pad, d + 2 * pad, r > 0 ? Math.max(0.1, r + 0.45 * pad) : 0, near ? 5 : 3, angle)
  const origin = profile()
  const offset = Math.floor(rand() * 12) / 16
  wall('glass', origin, y, height, offset, Math.floor(rand() * 15) / 16, 1 / 43, floors / 16)
  lid(1, origin, y + height)
  const roof = y + height
  wall(mat, profile(0.18), roof - 0.6, 0.95)
  wall(neon, profile(0.23), roof + 0.34, 0.19)
  if (near) {
    windowProfiles(origin, y, height, 43 / 16, Math.sign(x), style === 1 ? 0.17 : 0.12, style === 3 ? 30 : 8)
    const overhang = style === 1 ? 1.21 : style === 2 ? 0.8 : 0.28
    const edge = profile(overhang)
    for (let i = 1; i < floors; i++) {
      const line = y + i * step
      if (i > 14 && i % 2) continue
      if (style === 1 || style === 2) {
        wall(i % 3 ? mat : 8, edge, line - 0.19, 0.24)
        lid(0, edge, line - 0.19, true)
        wall(1, edge, line + 0.86, 0.067)
        if (i <= 9) {
          for (let j = 0; j < edge.length; j += 2) {
            let [a, b] = edge[j]
            box(5, a, line + 0.4, b, 0.05, 0.88, 0.05, false)
          }
        }
      } else wall(mat, edge, line - 0.27, 0.32)
      if (i % 7 === 0 && style !== 0) wall(rim, edge, line + 0.1, 0.083)
    }
  }
  // Vertical fins, emergency stairs and structural edge lighting.
  if (r > 0 || near) {
    const edges = profile(0.3)
    for (let k = 0; k < edges.length; k += 1 + ((edges.length / 4 - 1) | 0)) {
      const [a, b] = edges[k]
      if (style === 2 && k % 2) continue
      const shaft = style === 2 ? 0.58 : 0.94
      box(mat, a, y + height / 2, b, shaft, height, shaft, false)
      if (style === 3 || style === 0) {
        const edge = k / edges.length < 0.5 ? 1 : -1
        box(neon, a, y + height * 0.58, b + edge * (shaft * 0.5 + 0.025), 0.17, height * 0.8, 0.1, false)
      }
    }
  }
  const penthouse = outline(x, z, w * 0.62, d * 0.64, r * 0.6, 3, angle)
  slab(1, penthouse, roof, 2.65)
  wall(rim, penthouse, roof + 2.65, 0.32)
  if (near) {
    for (let j = -1; j <= 1; j++) box(8, x + j * w * 0.148, roof + 3.6, z, w * 0.13, 1.85, d * 0.32)
  }
  if (style === 1 || style === 2) {
    const p = outline(x, z, w * 0.38, d * 0.42, r * 0.4, 4, angle)
    slab(26, p, roof + 2.72, 4.2)
    for (let i = 0; i < 3; i++) wall(neon, p, roof + 7 + i * 0.46, 0.21)
  }
  facade?.({ x, z, w, d, y, step })
  if (floors > 17) {
    const top = roof + range(11, 19)
    rod(8, [x, roof + 1, z], [x, top, z], 0.22, 5, 0.043)
    for (let i = 0; i < 3; i++) box(20, x, top - i * 2.6, z, 0.24, 0.32, 0.24)
  }
}
function porthole(x, y, z, r, side) {
  const ring = []
  for (let j = 0; j <= 16; j++) {
    const p = [x, y + r * s((T * j) / 16), z + r * c((T * j) / 16)]
    if (j) {
      const prev = ring[j - 1]
      rod(15, prev, p, 0.066, 4)
      if (side === 1) tri(7, [x, y, z], prev, p)
      else tri(7, [x, y, z], p, prev)
    }
    ring.push(p)
  }
}
function canopy(x, z, side, y, accent) {
  const a = outline(x - side * 2, z, 6.1, 11.48, 1.85, 6)
  slab(4, a, y, 0.54, true)
  wall(accent, outline(x - side * 2, z, 6.14, 11.54, 1.85, 6), y + 0.12, 0.14)
  for (const dir of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      const a = [x - side * (2.68 + j * 0.59), -2.4, z + dir * 4.78]
      rod(4, a, [a[0], y, a[2]], 0.21, 9)
      rod(15, a, [a[0], -1.8, a[2]], 0.24, 9)
    }
  }
  for (let j = -5; j <= 5; j++) {
    box(22, x - 3.6 * side, y - 0.035, z + j * 0.68, 0.58, 0.057, 0.086)
  }
}
export function hotel(side, front, z, w, d, stories, id) {
  const x = (front + d * 0.5) * side,
    edge = front * side
  const y = -2.4,
    podium = 4.25,
    course = 3.18
  const cornice = y + podium + course * stories
  const radius = pick([2.7, 3.3, 4.45])
  const accent = [16, 17, 18, 21, 23, 19, 17, 18, 16, 19, 17, 23, 16, 21, 17, 18][id]
  const tint = [10, 9, 11, 12, 10, 13][accent % 6]
  const o = (pad) => outline(x, z, d + 2 * pad, w + 2 * pad, radius + pad, 6)
  wall('glass', o(-0.36), y, podium, 0, 0, 1 / 49, 1 / 16)
  // A rolled local corner radius unifies both wings. Mouldings project above the glazing.
  const p = o(0)
  wall('resort', p, y + podium, course * stories, 0.0, Math.floor(rand() * 8) / 8, 1 / (8 * 3.22), stories / 8)
  windowProfiles(p, y + podium, course * stories, 3.22, side, 0.27, tint)
  const eyebrow = o(0.74),
    lip = o(0.77)
  for (let j = 0; j <= stories; j++) {
    const base = y + podium + j * course
    slab(j % 2 === 0 ? 4 : 2, eyebrow, base - 0.12, 0.26, true)
    wall(j === stories || j === 0 ? accent : tint, lip, base - 0.102, 0.099)
    // Bands of awning lights continuing around both curved ends.
    if (j === 0 || j === stories) wall(accent, lip, base + 0.21, 0.134)
    if (j > 0 && id % 3 === 0) wall(1, eyebrow, base + 0.7, 0.058)
  }
  for (const dir of [-1, 1]) {
    for (let ix = 1; ix <= 5; ix++) {
      const e = side * (front + (d * ix) / 6)
      box(tint, e, y + podium * 0.5, z + dir * (w / 2 - 0.25), 0.42, podium, 0.46, false)
    }
    for (let j = 0; j < 4; j++) {
      const b = z + dir * (5 + (j * (w * 0.5 - 8)) / 3)
      box(tint, edge, y + podium * 0.5, b, 0.37, podium, 0.35, false)
    }
  }
  slab(tint, outline(x, z, d - 0.8, w - 0.8, radius - 0.4, 5), cornice, 0.95)
  wall(accent, o(-0.4), cornice + 0.95, 0.2)
  // Stepped parapets with different center treatments, brass portholes and central spines.
  const top = cornice + 2.72
  box(tint, edge, top * 0.5, z, 2.3, top, 5.8)
  for (const dir of [-1, 1]) {
    box(4, edge - 0.61 * side, (top - 1.1) * 0.5, z + dir * 2.72, 1.98, top - 1.1, 1.12)
    box(accent, edge - 1.69 * side, (top + 1) * 0.5, z + dir * 2.8, 0.14, top - 2.7, 0.18)
  }
  if (id % 2 === 0) {
    for (let k = 0; k < stories; k++) porthole(edge - 1.23 * side, y + podium + 1.57 + k * course, z, 0.78, side)
  } else {
    for (let j = -1; j <= 1; j++) {
      box(1, edge - 1.27 * side, top * 0.5, z + 0.85 * j, 0.28, top - 1.4, 0.58)
      box(accent, edge - 1.428 * side, top * 0.5, z + 0.85 * j, 0.081, top - 2, 0.19)
    }
  }
  for (let j = 0; j < 3; j++) box(2, edge, top + 0.175 + j * 0.54, z, 2.48 - 0.32 * j, 0.49, 4.6 - j)
  canopy(edge, z, side, 1.24, accent)
  const ac = outline(x, z, d * 0.42, w * 0.62, 1.5, 3)
  slab(2, ac, cornice, 2.56)
  for (let i = -1; i <= 1; i++) {
    box(0, x, cornice + 3, z + i * w * 0.15, 3.8, 1.24, 2.87)
    for (let k = 0; k < 3; k++)
      box(8, x - side * 1.93, cornice + 2.74 + k * 0.26, z + i * w * 0.15, 0.07, 0.09, 2.4)
  }
  // Broad face visible as the driver approaches. The far side faces the next cross street.
  hotelDetails(side, front, z, w, cornice, id, accent, tint)
  const label = Math.min(10.4, d * 0.64)
  const west = x - side * (d - label) * 0.22
  sign(id, west, Math.min(cornice - 2.7, 8.2), z + w * 0.5 + 1.21, label, -side * 0.067)
  if (id % 3 === 0) sign(id, edge - side * 2, top + 0.14, z, 8.3, -side * pi * 0.5)
}
export function club(side, front, z, w, id) {
  const x = (front + 10) * side
  const p = outline(x, z, 20, w, 3.65, 6)
  wall('glass', p, -2.4, 7.3, 0, 0, 1 / 48, 2 / 16)
  windowProfiles(p, -2.4, 7.3, 48 / 16, side, 0.17, 30)
  slab(2, p, 4.9, 0.64, true)
  const tint = pick([16, 17, 21, 23])
  for (let i = 0; i < 4; i++) {
    const ring = outline(x, z, 20.42 + i * 0.27, w + 0.42 + i * 0.27, 3.71 + i * 0.16, 6)
    wall(i === 0 || i === 3 ? tint : 2, ring, 5.5 + i * 0.46, 0.27)
  }
  for (let sideZ of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const a = x + side * (j - 2) * 2.91,
        b = z + sideZ * (w / 2 + 0.5)
      rod(5, [a, -2.4, b], [a, 5.6, b], 0.21, 7)
      rod(tint, [a, -0.75, b + sideZ * 0.21], [a, 4.6, b + sideZ * 0.21], 0.046, 4)
    }
  }
  venue(side, front, z, id)
  const sh = 13
  sign(id, x - 1 * side, 10.94, z + w * 0.5 - 1.7, sh, -side * 0.11)
  for (let k of [-1, 1]) box(1, x + side * k * 3.6, 7.7, z + w * 0.5 - 2.29, 0.18, 6, 0.22)
  canopy(side * front, z, side, 1.42, tint)
}
export function billboard(side, x, z, id, width = 12) {
  sign(id, side * x, 9.1, z, width, -side * 0.39, true)
}

// Bent neon tubing and a steel medallion on a freestanding sign by the club.
export function flamingo(x, y, z) {
  const p = (u, v) => [x + u * 0.839, y + v * 0.839, z - u * 0.29]
  function stroke(m, path, girth = 0.14) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      rod(m, p(...a), p(...b), girth, 6)
    }
  }
  const plate = (t, depth) => add(p(7.69 * c(t), 6.12 + 7.69 * s(t)), [0, 0, depth])
  const origin = add(p(0, 6.12), [0, 0, -0.4])
  for (let i = 0; i < 48; i++) {
    const a = (T * i) / 48,
      b = (T * (i + 1)) / 48

    // Front panel shares the swatch atlas. Use the four unused emitter slots.
    const uv = (t) => [0.25 + 0.238 * c(t), 0.625 - 0.119 * s(t)]
    tri('surface', origin, plate(a, -0.4), plate(b, -0.4), [0.25, 0.625, ...uv(a), ...uv(b)])
    tri(1, add(origin, [0, 0, -0.24]), plate(b, -0.64), plate(a, -0.64))
    quad(8, plate(a, -0.4), plate(a, -0.64), plate(b, -0.64), plate(b, -0.4))
    rod(i % 12 === 0 ? 22 : 19, plate(a, -0.19), plate(b, -0.19), 0.065, 4)
  }
  for (const spec of emblem) stroke(...spec)
  for (let k = 0; k < 3; k++) {
    const X = x - 2 + k * 2
    box(1, X, (y - 2.4) * 0.5, z + 0.28 * (x - X) - 0.41, 0.19, y + 2.4, 0.19)
  }
}
