import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Renderer, Vector3Tuple } from 'raysynapse'
import type { Particles } from 'raysynapse/particles'
import { Race, tune, type Catalog } from '../src/race.ts'
import { exhaust } from '../src/exhaust.ts'

const fleet: Catalog = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
class Ribbon {
  visible = true
  paths: Vector3Tuple[][] = []
  push(point: Vector3Tuple, { cut }: { cut: boolean }) {
    if (cut) this.paths.push([])
    this.paths.at(-1)!.push(point)
  }
  clear() {
    this.paths.length = 0
  }
}

async function rig() {
  const ribbons: Ribbon[] = [],
    pops: Vector3Tuple[] = []
  const flash = { intensity: [0, 0, 0] }
  const pipes = await exhaust(
    { addLight: () => flash } as unknown as Renderer,
    {
      effect: async () => ({ burst: (p: Vector3Tuple) => pops.push(p) }),
      trail: async () => {
        const r = new Ribbon()
        ribbons.push(r)
        return r
      },
    } as unknown as Particles,
  )
  return { pipes, ribbons, pops, flash }
}

test('nitrous jets stay level on the current heading at every outlet, with no previous-frame particles', async () => {
  const { pipes, ribbons, pops, flash } = await rig()
  const count: Record<string, number> = {
    r34: 2,
    supra: 1,
    scirocco: 2,
    porsche: 2,
    hellcat: 2,
    cheetah: 4,
    sultan: 2,
    aventador: 2,
    juniper: 0,
  }
  for (const car of fleet.players) {
    const g = new Race(tune(car), fleet.traffic, 17)
    const outlets = count[car.id] ?? 4
    g.boosting = true
    for (const side of [1, -1, 0]) {
      Object.assign(g, { x: 2 * side, pitch: 0.018, yaw: side * 0.087, roll: -side * 0.021 })
      pipes.frame(g, side === 1 ? 1 / 30 : 1 / 120)
      assert.equal(flash.intensity[2] > 0, !!outlets, car.id)
      for (const ribbon of ribbons) {
        assert.equal(ribbon.visible, !!outlets, car.id)
        assert.equal(ribbon.paths.length, outlets, car.id)
        for (const path of ribbon.paths) {
          const [x, y, z] = path[0]
          assert.ok(Math.abs(x - g.x) < g.car.width / 2 && y > 0 && z > 1.8)
          assert.ok(path.at(-1)![2] > z + 0.8)
          for (const [px, py, pz] of path) {
            assert.equal(py, y)
            assert.ok(Math.abs(px - x - (pz - z) * Math.tan(g.yaw)) < 1e-6)
          }
        }
      }
    }
    g.boosting = false
    pipes.frame(g, 1 / 60)
    assert.ok(ribbons.every((r) => !r.visible && !r.paths.length))
  }
  assert.equal(pops.length, 0)
})

test('350Z jets begin at all four pipe tips, vanish on release and leave afterfire available', async () => {
  const { pipes, ribbons, pops, flash } = await rig()
  const g = new Race(tune(fleet.players.find((c) => c.id === '350z')!), fleet.traffic, 17)
  Object.assign(g, { x: 0, boosting: true, gas: 1 })
  pipes.frame(g, 1 / 60)
  const starts = ribbons[0].paths.map((p) => p[0])
  assert.deepEqual(
    starts,
    [-0.259, 0.259, -0.385, 0.385].map((x) => [x, 0.247, 2.105]),
  )
  g.boosting = false
  pipes.ignite(0.86)
  pipes.frame(g, 1 / 60)
  assert.deepEqual(pops, starts)
  assert.ok(ribbons.every((r) => !r.visible && !r.paths.length))
  g.boosting = true
  pipes.frame(g, 1 / 60)
  pipes.clear(false)
  assert.deepEqual(flash.intensity, [0, 0, 0])
  assert.ok(ribbons.every((r) => !r.visible && !r.paths.length))
})
