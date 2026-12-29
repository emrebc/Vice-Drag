import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cityEnd, circuit, tile, bendAngle, routeAt, bendAt, block, sector } from '../src/route.ts'

function close(a: number, b: number, tolerance = 1e-6) {
  assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b} within ${tolerance}`)
}
test('existing city, right arc, straight underpass, left arc and the next city', () => {
  assert.equal(cityEnd, 2304)
  assert.equal(circuit, 5376)
  assert.deepEqual(
    Array.from({ length: 12 }, (_, i) => sector(i * tile - 36)),
    [0, 1, 2, 3, 1, 0, 2, 1, 3, 2, 0, 3],
  )
  for (const lap of [0, 1, 530]) {
    const d: number = lap * circuit + cityEnd
    assert.equal(sector(d - 36 - 0.001), 3)
    assert.equal(sector(d - 36), 4)
    assert.equal(sector(d + 5 * tile - 36), 5)
    assert.equal(sector(d + 15 * tile - 36), 6)
    assert.equal(sector(d + 16 * tile - 36), 0)
    const at = routeAt(d)
    let yaw = 0
    for (let i = 0; i < 16; i++) {
      assert.equal(block(d / tile + i), i)
      const end = at((i + 1) * tile)
      close(yaw - end.yaw, Math.asin(bendAt(d / tile + i)))
      yaw = end.yaw
    }
    close(at(2 * tile).yaw, -bendAngle)
    close(at(4 * tile).yaw, -bendAngle)
    close(at(5 * tile).yaw, 0)
    const mid = routeAt(d + 3.5 * tile)
    for (const offset of [-288, 0, 96]) {
      close(mid(offset).x, 0)
      close(mid(offset).z, -offset)
    }
    assert.equal(block(d / tile + 16), -1)
  }
})
test('lane widths and forward velocities are continuous along both arcs, seams and beyond the first lap', () => {
  for (const lap of [0, 1, 1000]) {
    for (let d = cityEnd - 192; d <= circuit + 192; d += 2) {
      const frame = routeAt(lap * circuit + d)
      for (const offset of [-0.01, 0.01]) {
        const center = frame(offset)
        close(center.x, 0, 2e-7)
        close(center.z, -offset, 2e-7)
        close(center.yaw, 0, 2e-5)
      }
      const left = frame(95, -7.6),
        right = frame(95, 7.6)
      close(Math.hypot(left.x - right.x, left.z - right.z), 15.2)
      const v = frame(95.01)
      close((v.x - left.x - 7.6 * Math.cos(left.yaw)) / 0.01, -Math.sin(left.yaw), 2e-5)
      close((v.z - left.z + 7.6 * Math.sin(left.yaw)) / 0.01, -Math.cos(left.yaw), 2e-5)
    }
  }
})

test('the sky stays fixed while world positions, camera, lights and FX turn together', () => {
  for (const d of [2400, 2550, 2650, 2760, 2976, 3170, 3400, 3490]) {
    const r = routeAt(d)
    for (const offset of [-10, 0, 50, 200]) {
      for (const x of [-7.6, 0, 7.6]) {
        const p = r(offset, x)
        const w = r.world(offset, x)
        const [wx, wy, wz] = r.rotate([p.x, 0.83, p.z])
        close(wx, w.x)
        close(wz, w.z)
        close(wy, 0.83)
        close(r.yaw + p.yaw, w.yaw)
      }
    }
  }
})
