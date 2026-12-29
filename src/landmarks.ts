import type { routeAt } from './route.ts'
import type { Renderer } from 'raysynapse'

// Soft strip inspired by the installed RaySynapse "Show the beam of a lamp"
// recipe. Local +Z is the optical axis. Roll it around Z instead of uploading
// fresh vertex data as the car passes through the light's azimuth.
function beaconBeam(r: Renderer) {
  const steps = 16,
    columns = 10
  const positions: number[] = [],
    colours: number[] = [],
    indices: number[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    for (let k = 0; k <= columns; k++) {
      const s = (2 * k) / columns - 1,
        n = i * (columns + 1) + k
      positions.push(s * (1.37 + t * 7), 0, 1.69 + t * 82)
      colours.push(1, 0.79, 0.47, 0.39 * (1 - s * s) ** 2 * (1 - t) ** 1.9)
      if (i < steps && k < columns)
        indices.push(n, n + columns + 1, n + 1, n + 1, n + columns + 1, n + columns + 2)
    }
  }
  const mesh = r.createMesh({
    name: 'Port Azure · sea haze',
    positions,
    colours,
    indices,
    material: { unlit: true, blend: true, doubleSided: true },
  })
  return r.spawn(mesh, { visible: false, pickable: false })
}

// RaySynapse SceneObject.pose takes local TRS values in the imported joint order.
// Passengers remain upright as the suspension points follow the moving wheel.
function wheelMotion(object: ReturnType<Renderer['spawn']>) {
  const names = object.model.joints,
    pose = new Float32Array(names.length * 10)
  const indices = names.map((name, i) => {
    const offset = i * 10
    pose.set([0, 0, 0, 0, 0, 0, 1, 1, 1, 1], offset)
    if (name === 'Cycle' || name === 'Rim') return { offset, kind: name, id: 0 }
    const match = /^(Carriage|Sail)(\d+)$/.exec(name)
    return { offset, kind: match?.[1], id: Number(match?.[2]) }
  })
  if (names.filter((name) => name.startsWith('Carriage')).length !== 36) throw Error('Eksik marina kabini')
  const berths = [
    [-40, -25],
    [-40, -93],
    [-40, -172],
    [40, -144],
  ].map(([x, z]) => (x - 52) * Math.cos(0.38) + (z + 86) * Math.sin(0.38))
  return (time: number) => {
    const phase = time * 0.039
    for (const { offset: i, kind, id } of indices) {
      if (kind === 'Cycle' || kind === 'Rim') {
        const angle = kind === 'Cycle' ? time * 0.35 : phase
        pose[i + 5] = Math.sin(angle * 0.5)
        pose[i + 6] = Math.cos(angle * 0.5)
      } else if (kind === 'Carriage') {
        const start = (id * Math.PI) / 18
        const a = start + phase
        pose[i] = 24 * (Math.cos(a) - Math.cos(start))
        pose[i + 1] = 24 * (Math.sin(a) - Math.sin(start))
      } else if (kind === 'Sail') {
        const swell = time * (1.2 + 0.08 * id) + id * 1.95
        const heel = 0.015 * Math.sin(swell * 0.78 + 0.32 * id)
        const x = berths[id],
          y = -28.2,
          c = 1 - Math.cos(heel),
          s = Math.sin(heel)
        pose[i] = x * c + y * s
        pose[i + 1] = y * c - x * s + 0.095 * Math.sin(swell)
        pose[i + 5] = Math.sin(0.5 * heel)
        pose[i + 6] = Math.cos(0.5 * heel)
      }
    }
    object.pose(pose)
  }
}

export async function landmarks(
  r: Renderer,
): Promise<(tiles: number[], time: number, route: ReturnType<typeof routeAt>['world']) => void> {
  const [strips, glass] = await Promise.all([r.load('./world/spokes.glb'), r.load('./world/lens.glb')])
  strips.material('costa.surface').unlit = true
  const copies = [0, 1].map(() => {
    const wheel = r.spawn(strips, { visible: false, pickable: false })
    const motion = wheelMotion(wheel)
    const lens = r.spawn(glass, { visible: false, pickable: false })
    const beam = beaconBeam(r)
    wheel.rotation.setEuler(0, -0.38, 0)
    return { wheel, motion, lens, beam }
  })
  return (tiles, time, route) => {
    for (let i = 0; i < copies.length; i++) {
      const { wheel, motion, lens, beam } = copies[i]
      const marina = tiles[2 * i],
        port = tiles[2 * i + 1]
      const lit = Number.isFinite(marina),
        active = Number.isFinite(port)
      if (wheel.visible !== lit) wheel.visible = lit
      if (lens.visible !== active) lens.visible = beam.visible = active
      if (lit) {
        const p = route(86 - marina, 52)
        wheel.position.set(p.x, 24.7, p.z)
        wheel.rotation.setEuler(0, p.yaw - 0.38, 0)
        motion(time)
      }
      if (active) {
        const p = route(89 - port, -29),
          yaw = time * 0.68 + 0.36 + p.yaw,
          z = p.z
        lens.position.set(p.x, 28.55, z)
        lens.rotation.setEuler(0, yaw, 0)
        const eye = r.camera.position
        const across = (eye.x - p.x) * Math.cos(yaw) - (eye.z - z) * Math.sin(yaw)
        const roll = Math.atan2(across, 28.55 - eye.y)
        beam.position.set(p.x, 28.55, z)
        beam.rotation.setEuler(0, yaw, roll)
      }
    }
  }
}
