// Atlas samples and local modelling frames shared by the tower and its lobby.
import { quad, tri } from './mesh.mjs'

const patch = (x, y, dx, dy) => [x / 720, y / 720, (x + dx) / 720, (y + dy) / 720]
const midnight = patch(125, 27, 6, 26)
const bronze = patch(319, 31, 10, 24)
const sand = patch(590, 122, 10, 17)
const steel = patch(660, 38, 10, 17)
const shade = patch(180, 196, 14, 27)
const brass = patch(325, 39, 9, 19)
const back = patch(241, 61, 23, 17)

function face(color, a, b, c, d) {
  quad('resort', a, b, c, d, color)
}
function wedge([u, v, s, t], a, b, c) {
  tri('resort', a, b, c, [u, t, s, t, s, v])
}

// The two local frames point out of the building. U is right, V is up
// and positive W points towards the viewer on that side of the corner.
function block(p, color, u, v, w, width, height, depth) {
  const l = u - width / 2,
    r = u + width / 2,
    lo = v - height / 2,
    hi = v + height / 2
  const corners = [
    [l, lo],
    [r, lo],
    [r, hi],
    [l, hi],
  ]
  const at = (z) => corners.map(([x, y]) => p(x, y, z))
  const a = at(w - depth / 2),
    b = at(w + depth / 2)
  face(color, ...b)
  face(shade, a[3], a[2], a[1], a[0])
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    face([midnight, back, steel, shade][i], a[i], a[j], b[j], b[i])
  }
}

export { midnight, bronze, sand, steel, shade, brass, back, face, wedge, block }
