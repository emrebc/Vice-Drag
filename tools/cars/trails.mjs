// Sample the actual LED artwork (millimetres) then cast it against the
// finished GLBs. Neither Three.js nor SVG parsing ships in the game.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import * as T from 'three'
import { load } from './mesh.mjs'
import { signatures } from './signatures.mjs'

const cars = JSON.parse(readFileSync('public/cars/manifest.json')).players
// Radius of the lit track, inside the glass. See lights.mjs and cheetah.mjs.
function circles(id) {
  if (id === 'cheetah') return [493, 629.5, 766].map((x) => [x, 626, 51.5 * 0.698])
  return signatures[id].bowls?.flatMap(([x, y, r, t]) => {
    const orbit = { pipe: id === 'r35' ? 0.817 : 0.77, diode: 0.746, ruby: 0.676 }[t]
    return orbit ? [[x, y, r * orbit]] : []
  })
}
const glass = new T.MeshBasicMaterial({ side: T.DoubleSide })
const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1), 0, 1.7)
function project(meshes, x, y) {
  ray.ray.origin.set(x * 0.001, y * 0.001, 3)
  const hit = ray.intersectObjects(meshes, false)[0]
  if (!hit) return
  return [Math.round(x), Math.round(y), Math.round(hit.point.z * 1000) + 3]
}
const result = {}
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  for (const { id, file } of cars) {
    const meshes = (await load('public/cars/' + file))
      .filter((p) => ['lens', 'tail'].includes(p.material))
      .map(({ g }) => new T.Mesh(g, glass))
    const loops = circles(id)
    const paths = loops
      ? loops.map(([x, y, r]) => {
          const n = r > 60 ? 20 : 16
          return Array.from({ length: n + 1 }, (_, i) => [
            x + r * Math.cos((2 * Math.PI * i) / n),
            y + r * Math.sin((2 * Math.PI * i) / n),
          ])
        })
      : await page.evaluate(
          (lines) =>
            lines.flatMap(([, d]) => {
              const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
              path.setAttribute('d', d)
              const length = path.getTotalLength(),
                steps = Math.ceil(length / 21)
              const contours = [[]]
              for (let i = 0; i <= steps; i++) {
                const { x, y } = path.getPointAtLength((i * length) / steps)
                const prev = contours.at(-1).at(-1)
                if (prev && Math.hypot(x - prev[0], y - prev[1]) > 25) contours.push([])
                contours.at(-1).push([x, y])
              }
              return contours
            }),
          id === 'juniper' ? signatures[id].run.slice(0, 1) : signatures[id].run,
        )
    // Sample the two halves independently. Wraparound lenses can be
    // hundreds of millimetres deeper on the inside than on the outside.
    const lines = []
    let missed = 0
    for (const side of [-1, 1])
      for (const path of paths) {
        let line = []
        function flush() {
          if (line.length > 1) lines.push(line)
          line = []
        }
        for (const [x, y] of path) {
          const point = project(meshes, side * x, y)
          if (!point) {
            missed++
            flush()
            continue
          }
          if (line.length && Math.abs(line.at(-1)[2] - point[2]) > 105) flush()
          line.push(point)
        }
        flush()
      }
    // Both full-width strips share one centre diode. Retain the break
    // at the inner edge of the Hellcat where the badge blocks the artwork.
    if (id === 'porsche' || id === 'juniper') {
      const [left, right] = lines
      lines.splice(0, 2, left.reverse().concat(right.slice(1)))
    }
    if (!lines.length) throw new Error(id + ' has no illuminated contour')
    console.log(id, lines.map((l) => l.length).join(' '), 'missed', missed)
    result[id] = lines
  }
} finally {
  await browser.close()
}
writeFileSync(
  'src/tailContours.ts',
  `// Generated with node tools/cars/trails.mjs. Each line traces one LED guide in local millimetres.
export const contours: Record<string, [number, number, number][][]> = {
${Object.entries(result)
  .map(
    ([id, lines]) =>
      "  '" + id + "': [\n" + lines.map((l) => '    ' + JSON.stringify(l) + ',').join('\n') + '\n  ],',
  )
  .join('\n')}
}
`,
)
