import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Particles } from 'raysynapse/particles'
import type { Vector3Tuple } from 'raysynapse'
import { carPoint } from '../src/carPose.ts'
import { contours } from '../src/tailContours.ts'
import { tailStreaks } from '../src/tailStreaks.ts'
import { Race, tune, type Catalog } from '../src/race.ts'
import { routeAt, bayStart, cityEnd } from '../src/route.ts'

const fleet: Catalog = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
class Batch {
  capacity: number
  paths: Vector3Tuple[][] = []
  alpha: number[][] = []
  visible = false
  drawn = 0
  constructor(size: number) {
    this.capacity = size
  }
  clear() {
    this.paths = []
    this.alpha = []
    this.drawn = 0
  }
  push(p: Vector3Tuple, { cut, width, color }: { cut: boolean; width: number; color: number[] }) {
    if (cut) {
      this.paths.push([])
      this.alpha.push([])
    }
    this.alpha.at(-1)!.push(color[3])
    assert.ok(p.every(Number.isFinite) && width > 0 && color[3] >= 0 && color[3] <= 1)
    this.paths.at(-1)!.push(p)
    assert.ok(++this.drawn <= this.capacity)
  }
}
async function rig() {
  const batches: Batch[] = []
  const fx = await tailStreaks({
    trail: async ({ capacity }: { capacity: number }) => {
      const batch = new Batch(capacity)
      batches.push(batch)
      return batch
    },
  } as unknown as Particles)
  return { fx, batches }
}
test('Six separate Cheetah circles, paired GT-R rings and continuous light bars', () => {
  assert.deepEqual(Object.keys(contours).sort(), fleet.players.map((c) => c.id).sort())
  for (const [id, count] of Object.entries({ r34: 4, r35: 4, ferrari: 2, supra: 4, cheetah: 6 })) {
    assert.equal(contours[id].length, count)
    for (const line of contours[id]) assert.deepEqual(line.at(-1), line[0])
  }
  for (const [i, x] of [493, 629.5, 766].entries()) {
    for (const side of [-1, 1]) {
      const circle = contours.cheetah[i + (side === 1 ? 3 : 0)]
      for (const [px, py] of circle) assert.ok(Math.abs(Math.hypot(px - x * side, py - 626) - 36) < 1)
    }
  }
  for (const id of ['porsche', 'juniper']) {
    const [line] = contours[id]
    assert.equal(contours[id].length, 1)
    assert.equal(line.filter((p) => p[0] === 0).length, 1)
    assert.ok(line[0][0] < -750 && line.at(-1)![0] > 750)
  }
})
test('Each lit contour starts on the moving vehicle, on bends and grades, with no cross-lamp joins', async () => {
  const { fx, batches } = await rig()
  for (const car of fleet.players) {
    const g = new Race(tune(car), fleet.traffic, 23)
    g.boosting = true
    g.speed = 68
    g.pitch = 0.023
    g.roll = -0.034
    g.yaw = 0.084
    for (const d of [cityEnd + 290, bayStart + 250]) {
      const { tangent } = routeAt(d)
      for (let frame = 0; frame < 18; frame++) {
        g.dist = d + frame * 1.36
        g.x = 1.8 - 0.09 * frame
        fx.frame(g, 1 / 50, true, tangent)
      }
      const lines = contours[car.id]
      const [edges, glow] = batches
      assert.equal(edges.paths.length, lines.length, car.id)
      assert.ok(glow.paths.length > 0)
      for (const [i, line] of lines.entries()) {
        const expected = line.map(([x, y, z]) => tangent(carPoint(g, x * 0.001, y * 0.001, z * 0.001)))
        assert.deepEqual(edges.paths[i], expected, car.id)
      }
      assert.ok(fx.segments > 0)
      fx.frame(g, 1 / 50, false, tangent)
      assert.equal(fx.segments, 0)
    }
  }
})
test('Each lens has one outline and every distinct guide point has a continuous fading trail', async () => {
  const {
    fx,
    batches: [edges, glow],
  } = await rig()
  for (const car of fleet.players) {
    const g = new Race(tune(car), fleet.traffic, 41)
    g.boosting = true
    g.speed = 60
    for (let j = 0; j < 24; j++) {
      g.dist++
      fx.frame(g, 1 / 60, true)
    }
    const lines = contours[car.id]
    assert.equal(edges.paths.length, lines.length, car.id)
    const sources = edges.paths.flatMap((line) =>
      line[0].every((v, axis) => v === line.at(-1)![axis]) ? line.slice(0, -1) : line,
    )
    assert.deepEqual(
      glow.paths.map((p) => p[0]),
      sources,
    )
    for (const [i, path] of glow.paths.entries()) {
      const [x, y, z] = sources[i]
      const alpha = glow.alpha[i]
      assert.ok(path.at(-1)![2] > z + 2)
      assert.equal(alpha.at(-1), 0)
      for (let j = 1; j < path.length; j++) {
        assert.equal(path[j][0], x)
        assert.equal(path[j][1], y)
        assert.ok(path[j][2] > path[j - 1][2])
        assert.ok(alpha[j] < alpha[j - 1])
      }
    }
    g.boosting = false
    fx.frame(g, 1 / 60, true)
    assert.equal(fx.segments, 0)
  }
})
test('Travel distance governs length regardless of FPS, frame stalls and hard impacts clear the wake', async () => {
  const { fx, batches } = await rig()
  const g = new Race(tune(fleet.players.find((c) => c.id === 'cheetah')!), fleet.traffic, 10)
  g.boosting = true
  g.speed = 76
  const lengths = []
  for (const fps of [15, 30, 60, 120]) {
    fx.clear()
    for (let step = 0; step < fps; step++) {
      g.dist = (g.speed * step) / fps
      fx.frame(g, 1 / fps, true)
    }
    const path = batches[1].paths[0]
    lengths.push(path.at(-1)![2] - path[0][2])
  }
  assert.ok(Math.max(...lengths) - Math.min(...lengths) < 0.001)
  fx.frame(g, 0.2, true)
  assert.equal(fx.segments, 0)
  fx.frame(g, 1 / 60, true)
  g.shake = 0.58
  fx.frame(g, 1 / 60, true)
  assert.equal(fx.segments, 0)
})
