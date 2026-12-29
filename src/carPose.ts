import type { Vector3Tuple } from 'raysynapse'
import type { Race } from './race.ts'

// Same local-to-world rotation as the car's RaySynapse setEuler(pitch, yaw, roll).
export function carPoint(g: Race, x: number, y: number, z: number): Vector3Tuple {
  const rx = x * Math.cos(g.roll) - y * Math.sin(g.roll)
  const ry = x * Math.sin(g.roll) + y * Math.cos(g.roll)
  const rz = z * Math.cos(g.yaw) - rx * Math.sin(g.yaw)
  return [
    g.x + rx * Math.cos(g.yaw) + z * Math.sin(g.yaw),
    ry * Math.cos(g.pitch) - rz * Math.sin(g.pitch),
    ry * Math.sin(g.pitch) + rz * Math.cos(g.pitch),
  ]
}
