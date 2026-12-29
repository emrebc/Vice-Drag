// Right-handed local frames. U follows the sign, Y is height, W faces the street.
import { c, s, T, quad, tri, rod } from './mesh.mjs'
export const world = (x, y, z) => [x, y, z]
export function frame(x, y, z, angle = 0, base = world) {
  return (u, v, w) => base(x + c(angle) * u + s(angle) * w, y + v, z - s(angle) * u + c(angle) * w)
}
export const tilt = (base, x, y, z, a) => (u, v, w) =>
  base(x + c(a) * u - s(a) * v, y + s(a) * u + c(a) * v, z + w)
export const uv = (x, y, w, h) => [(x + 3) / 2048, (y + 3) / 1792, (x + w - 3) / 2048, (y + h - 3) / 1792]
export const windowUV = (i) => uv(256 * i, 1024, 256, 256)
export const labelUV = (i) => uv((i % 4) * 256, 1280 + Math.floor(i / 4) * 128, 256, 128)
export function plate(p, tex, u, v, w, width, height) {
  const l = u - width * 0.5,
    r = l + width,
    b = v - height * 0.5,
    t = b + height
  quad('strip', p(l, b, w), p(r, b, w), p(r, t, w), p(l, t, w), tex)
}
export function block(p, m, x, y, z, w, h, d) {
  const a = x - w / 2,
    b = x + w / 2,
    f = y - h / 2,
    g = y + h / 2,
    l = z - d / 2,
    r = z + d / 2
  const bot = [p(a, f, r), p(b, f, r), p(b, f, l), p(a, f, l)]
  const top = [p(a, g, r), p(b, g, r), p(b, g, l), p(a, g, l)]
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    quad(m, bot[i], bot[j], top[j], top[i])
  }
  quad(m, ...top)
  quad(m, ...bot.reverse())
}
export function tube(p, m, path, r, n = 6) {
  for (let i = 1; i < path.length; i++) rod(m, p(...path[i - 1]), p(...path[i]), r, n)
}
export function arc(p, m, x, y, z, rx, ry, r, from = 0, to = T, steps = 24, sides = 6) {
  const points = []
  for (let j = 0; j <= steps; j++) {
    const t = from + ((to - from) * j) / steps
    points.push([x + rx * c(t), y + ry * s(t), z])
  }
  tube(p, m, points, r, sides)
}
// The third field is the finish going INTO that ring. A UV rectangle
// denotes a wrap. Keep the seam on the back, out of the driver's view.
export function turn(p, x, y, z, rings, n = 24, stretch = 1) {
  const at = (r, v, j) =>
    p(x + r * s((j * T) / n - Math.PI), y + v, z + r * c((j * T) / n - Math.PI) * stretch)
  for (let i = 1; i < rings.length; i++) {
    const [r0, v0] = rings[i - 1],
      [r1, v1, m] = rings[i]
    for (let j = 0; j < n; j++) {
      const a = at(r0, v0, j),
        b = at(r0, v0, j + 1),
        d = at(r1, v1, j + 1),
        e = at(r1, v1, j)
      if (r0 === 0) tri(m, a, d, e)
      else if (r1 === 0) tri(m, a, b, d)
      else if (Array.isArray(m)) {
        const [x1, y1, x2, y2] = m
        quad('strip', a, b, d, e, [x1 + ((x2 - x1) * j) / n, y1, x1 + ((x2 - x1) * (j + 1)) / n, y2])
      } else quad(m, a, b, d, e)
    }
  }
}
export function orb(p, m, x, y, z, rx, ry, rz, steps = 8, n = 16) {
  const rings = Array.from({ length: steps + 1 }, (_, j) => {
    const a = (Math.PI * j) / steps
    return [j === 0 || j === steps ? 0 : rx * s(a), -ry * c(a), m]
  })
  turn(p, x, y, z, rings, n, rz / rx)
}
export function trim(p, m, x, y, z, w, h, t, d) {
  for (const k of [-1, 1]) {
    block(p, m, x, y + k * (h - t) * 0.5, z, w, t, d)
    block(p, m, x + k * (w - t) * 0.5, y, z, t, h - t * 2, d)
  }
}
export function signboard(p, tex, x, y, z, w, h, glow) {
  block(p, 32, x, y, z - 0.24, w + 0.36, h + 0.36, 0.46)
  plate(p, tex, x, y, z, w, h)
  trim(p, 33, x, y, z, w + 0.3, h + 0.3, 0.155, 0.2)
  trim(p, glow, x, y, z + 0.084, w + 0.19, h + 0.19, 0.064, 0.058)
}

// User-supplied artwork stays intact inside GLB. Keep its native ratio
// and sample the full face, with the frame completely outside the print.
const ratios = { pisswasser: 622 / 321, sprunk: 1, burgershot: 738 / 264 }
export function brand(p, name, x, y, z, width, border) {
  const height = width / ratios[name],
    w = width / 2,
    h = height / 2
  block(p, border, x, y, z - 0.14, width + 0.28, height + 0.28, 0.26)
  trim(p, 32, x, y, z - 0.17, width + 0.39, height + 0.39, 0.084, 0.14)
  quad(name, p(x - w, y - h, z), p(x + w, y - h, z), p(x + w, y + h, z), p(x - w, y + h, z))
}
export function wrap(p, name, r, cy, angle) {
  const h = (r * angle) / ratios[name]
  const pt = (i, y) => p(r * s((i / 12 - 1) * angle), cy + y, r * c((i / 12 - 1) * angle))
  for (let i = 0; i < 24; i++)
    quad(name, pt(i, -h), pt(i + 1, -h), pt(i + 1, h), pt(i, h), [i / 24, 0, (i + 1) / 24, 1])
}
