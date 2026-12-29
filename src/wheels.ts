import type { SceneObject } from 'raysynapse'
import type { ModelInfo, Race } from './race.ts'
const wheels = ['FrontL', 'FrontR', 'RearL', 'RearR', 'MiddleL', 'MiddleR']
// The RaySynapse importer also creates joints for the mesh and the chassis.
// Address by name so an exporter's node order doesn't change the driven wheels.
function axles(driver: SceneObject, m: ModelInfo) {
  const names = driver.model.joints,
    hubs = m.hubs
  if (!hubs || !names.length) return
  const pose = new Float32Array(names.length * 10)
  const wing = names.indexOf('ActiveSpoiler') * 10
  const offsets = wheels.slice(0, hubs.length).map((j) => names.indexOf(j) * 10)
  for (let i = 0; i < names.length; i++) pose.set([0, 0, 0, 0, 0, 0, 1, 1, 1, 1], 10 * i)
  return (distance: number, steeringHalfAngle: number, pitch = 0, roll = 0, lift = 0) => {
    for (let n = 0; n < offsets.length; n++) {
      const i = offsets[n]
      if (i < 0) continue
      const [x, y, z] = hubs[n]
      const spin = -distance / (2 * y)
      const turn = n < 2 ? steeringHalfAngle : 0
      const s = Math.sin(spin),
        c = Math.cos(spin),
        v = Math.sin(turn),
        w = Math.cos(turn)
      pose[i] = x
      pose[i + 1] = y + z * pitch - x * roll
      pose[i + 2] = z
      pose[i + 3] = w * s
      pose[i + 4] = v * c
      pose[i + 5] = -v * s
      pose[i + 6] = w * c
    }
    if (wing >= 0) {
      const u = lift * lift * (3 - 2 * lift)
      // Same hinge as the inverse bind in tools/cars/spoiler.mjs.
      pose[wing + 1] = 0.9 + 0.127 * u
      pose[wing + 2] = 1.93 + 0.032 * u
      pose[wing + 3] = Math.sin(-0.091 * u)
      pose[wing + 6] = Math.cos(-0.091 * u)
    }
    driver.pose(pose)
  }
}

export function drivetrain(driver: SceneObject, m: ModelInfo) {
  const pose = axles(driver, m)
  if (!pose) return
  return (g?: Race, curve = 0) => {
    if (!g) return pose(0, 0)
    return pose(
      g.travel,
      curve * 0.5 - g.steer * (0.041 + 0.085 * Math.exp(-g.speed / 20)),
      g.pitch,
      g.roll,
      g.wing,
    )
  }
}

export function trafficWheels(driver: SceneObject, m: ModelInfo) {
  const pose = axles(driver, m)
  if (!pose) return
  return (distance: number, yaw: number, curve = 0) => pose(distance, curve * 0.5 + yaw * 0.28)
}
