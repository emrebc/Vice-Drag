import { spreadTraffic } from './flow.ts'
import { paints, taxiLivery, choosePaint, type Paint } from './trafficPaint.ts'
export interface ModelInfo {
  id: string
  name: string
  width: number
  length: number
  height: number
  file: string
  paint: string
  triangles: number
  hubs?: [number, number, number][]
  lamps?: { front: [number, number, number]; rear: [number, number, number] }
}
export interface Catalog {
  players: ModelInfo[]
  traffic: ModelInfo[]
}
// Game tuning, not factory claims. top km/h, launch target 0-100 s, grip, ratios,
// limiter, cylinders, harmonics, intake resonance, induction whistle.
export const setups: Record<
  string,
  [string, number, number, number, number, number, number, number, number, number]
> = {
  r34: ['RB26 • 2.6 I6 TT', 304, 4.3, 1.03, 6, 8250, 6, 0.32, 1020, 0.17],
  r35: ['VR38 • 3.8 V6 TT', 330, 2.85, 1.08, 6, 7150, 6, 0.66, 860, 0.21],
  supra: ['2JZ • 3.0 I6 TT', 311, 4.5, 0.99, 6, 7400, 6, 0.25, 710, 0.24],
  m3gtr: ['P60 • 4.0 V8', 315, 3.7, 1.1, 6, 8500, 8, 0.81, 1380, 0.02],
  '350z': ['VQ35 • 3.5 V6', 264, 5.35, 1.02, 6, 7500, 6, 0.73, 635, 0],
  mercedes: ['M177 • 4.0 V8 TT', 290, 3.95, 0.97, 7, 7000, 8, 0.87, 480, 0.12],
  bmw: ['S55 • 3.0 I6 TT', 282, 4.1, 1.06, 7, 7600, 6, 0.51, 1250, 0.13],
  scirocco: ['TSI • 2.0 I4 T', 255, 5.6, 1.09, 6, 6850, 4, 0.48, 980, 0.19],
  ferrari: ['F140 • 6.3 V12 HYBRID', 355, 2.72, 1.12, 7, 9250, 12, 0.24, 1820, 0.05],
  aventador: ['L539 • 6.5 V12', 350, 2.96, 1, 7, 8700, 12, 0.58, 1320, 0.03],
  porsche: ['9A2 • 3.0 F6 TT', 308, 3.47, 1.13, 8, 7700, 6, 0.89, 780, 0.15],
  hellcat: ['HEMI • 6.2 V8 SUPERCHARGED', 320, 3.63, 0.982, 8, 6200, 8, 0.96, 680, 0.28],
  cheetah: ['F12 • 4.9 FLAT-12', 321, 3.92, 1.045, 5, 7500, 12, 0.54, 1410, 0.06],
  sultan: ['2.0 I4 TURBO • AWD', 276, 4.65, 1.055, 6, 7700, 4, 0.46, 1130, 0.22],
  juniper: ['DUAL MOTOR • AWD', 217, 4.79, 0.95, 1, 16400, 0, 0.12, 1990, 0.38],
}
export function tune(m: ModelInfo) {
  const [engine, top, launch, grip, gears, limit, cylinders, rumble, formant, turbo] = setups[m.id]
  return { ...m, engine, top, launch, grip, gears, limit, cylinders, rumble, formant, turbo }
}
export type Car = ReturnType<typeof tune>
export const step = 1 / 120
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const damp = (a: number, b: number, hz: number, dt: number) => b + (a - b) * Math.exp(-hz * dt)
export type Input = { turn: number; gas: number; brake: number; boost: boolean }
export type EventKind =
  'pass' | 'close' | 'weave' | 'impact' | 'wall' | 'shift' | 'rush' | 'pop' | 'nos' | 'release' | 'lift'
export interface Rival {
  model: number
  lane: number
  from: number
  change: number
  yaw: number
  x: number
  z: number
  speed: number
  braking: number
  spacing: number
  desired: number
  minGap: number
  side: number
  scored: boolean
  phase: number
  paint: Paint
}
// Project the rotated car onto the road's X axis. Crossing a lane marking
// reserves both lanes until the whole body has cleared the line.
export function occupiedLanes(x: number, yaw: number, width: number, length: number) {
  const reach = (width * Math.abs(Math.cos(yaw)) + length * Math.abs(Math.sin(yaw))) * 0.5
  let mask = 0
  for (let i = 0; i < 5; i++) if (Math.abs((i - 2) * 3.8 - x) <= 1.9 + reach + 0.002) mask |= 1 << i
  return mask
}
// Stable allocation across retries keeps the preloaded near and far models
// paired. Stage the largest vehicles apart, in the slower lanes.
const lanes = [
  ['civic', 'golf', 'octavia', 'tucson', 'astra', 'civic', 'golf', 'cx5'],
  ['octavia', 'taxi', 'astra', 'civic', 'q7', 'tucson', 'q7', 'golf'],
  ['octavia', 'q7', 'sprinter', 'golf', 'taxi', 'astra', 'tucson', 'civic'],
  ['astra', 'ranger', 'cx5', 'tucson', 'civic', 'golf', 'octavia', 'taxi'],
  ['cx5', 'tucson', 'scania', 'astra', 'sprinter', 'q7', 'ranger', 'taxi'],
]
export class Race {
  car: Car
  cars: ModelInfo[]
  rivals: Rival[] = []
  t = 0
  dist = 0
  private approach = 0
  private warmTime = 0
  get travel() {
    return this.approach + this.dist
  }
  private gearTop(gear: number) {
    const n = this.car.gears
    return (this.car.top / 3.6) * (n === 1 ? 1 : 0.074 + 0.945 * Math.pow(gear / n, 0.97))
  }
  // Settle into the stream before the first frame. The lead-in advances
  // the scene and tyres but does not add to the player's time or distance.
  rollingStart() {
    const traffic = this.rivals.map((a) => a.speed).sort((a, b) => a - b)
    this.speed = traffic[Math.floor(traffic.length / 2)] ?? 30
    const lead = this.rivals.find((a) => a.lane === 2 && a.z > 0)
    if (lead) {
      lead.speed = lead.desired = this.speed
      lead.z = Math.max(lead.z, 48)
    }
    this.gear = 1
    while (this.gear < this.car.gears && this.speed > this.gearTop(this.gear) * 0.94) this.gear++
    this.rpm = (this.car.limit * this.speed) / this.gearTop(this.gear)
    this.maxSpeed = this.speed * 3.6
    this.gas = 0.12
  }
  pace(dt = step) {
    this.warmTime += dt
    this.approach += this.speed * dt
    this.moveTraffic(dt, true)
  }
  speed = 0
  wing = 0
  private wingRaised = false
  vx = 0
  tyreSlip = 0
  // Integrated slip seconds per rear tyre, sampled by the renderer.
  readonly rearScrub = [0, 0]
  steer = 0
  yaw = 0
  roll = 0
  pitch = 0
  gas = 0
  brake = 0
  x = 0
  gear = 1
  rpm = 880
  shift = 0
  private shiftDuration = 0
  get shiftPhase() {
    return this.shift > 0 ? 1 - this.shift / this.shiftDuration : 0
  }
  score = 0
  cuts = 0
  combo = 0
  peak = 0
  maxSpeed = 0
  remaining = 0
  hp = 3
  shield = 0
  shake = 0
  boost = 65
  boosting = false
  boostLock = false
  boostTime = 0
  private loaded = 0
  private pops = 0
  private popAt = 0
  private popEnergy = 0
  private afterfire(load: number, dt: number) {
    if (!this.car.cylinders) return
    // Overrun only follows sustained throttle. Holding the brake at rest,
    // tapping the pedal or changing the camera cannot trigger fresh pops.
    if (load > 0.36) {
      this.loaded += dt
      this.pops = 0
    } else {
      if (this.loaded > 0.28 && this.rpm > this.car.limit * 0.4 && this.speed > 10) {
        this.popEnergy = Math.min(1, this.rpm / this.car.limit + 0.08)
        this.pops = this.popEnergy > 0.69 ? 3 : 2
        this.popAt = this.t + 0.063
        if (this.car.turbo > 0.08) this.onEvent('lift', this.car.turbo, 0)
      }
      this.loaded = 0
      if (this.pops && this.t >= this.popAt) {
        this.onEvent('pop', this.popEnergy, this.pops % 2 ? -1 : 1)
        this.popEnergy *= 0.84
        this.pops--
        this.popAt = this.t + (this.pops === 1 ? 0.209 : 0.157) + 0.012 * Math.sin(this.t * 16)
      }
    }
  }
  private seed: number
  private wallTimer = 0
  private lastSide = 0
  private lastMove = 0
  private previousX = 0
  private steerAnchor = 0
  private manoeuvre = 0
  contact?: (a: Rival) => boolean
  onEvent: (kind: EventKind, amount: number, pan: number, passed?: Rival) => void = () => {}
  constructor(car: Car, cars: ModelInfo[], seed = 78631) {
    this.car = car
    this.cars = cars
    this.seed = seed
    // Lane speeds and spacing vary, with offset waves rather than solid rows.
    for (let lane = 0; lane < 5; lane++) {
      let z = [-116, -36, 31, -78, -104][lane]
      for (let j = 0; j < 8; j++) {
        const slot = cars.findIndex((c) => c.id === lanes[lane][j])
        const model = slot < 0 ? (j + lane * 3) % Math.min(4, cars.length) : slot
        const a = {
          model,
          lane,
          from: lane,
          change: 0,
          yaw: 0,
          z,
          x: (lane - 2) * 3.8,
          speed: 0,
          braking: 0,
          spacing: 0,
          desired: 0,
          minGap: 99,
          side: 1,
          scored: false,
          phase: 0,
          paint: paints[0],
        }
        this.resetCar(a)
        a.speed = a.desired
        if (lane === 2 && j === 0) a.speed = a.desired = 24
        this.rivals.push(a)
        z += 55 + this.random() * 22
      }
    }
  }
  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  private cruise(a: Rival) {
    const id = this.cars[a.model].id
    if (id === 'scania') return 22.4 + this.random() * 3.5
    if (id === 'sprinter') return 25.5 + this.random() * 4.3
    return 24 + (4 - a.lane) * 2.45 + this.random() * 5.6
  }
  private resetCar(r: Rival) {
    r.desired = this.cruise(r)
    r.spacing = 0
    r.braking = 0
    r.from = r.lane
    r.change = 0
    r.yaw = 0
    r.minGap = 99
    r.phase = this.random() * 6.28
    r.scored = false
    const id = this.cars[r.model].id
    const roll = this.random()
    r.paint =
      id === 'taxi' ? taxiLivery : choosePaint(r, this.rivals, roll, id === 'scania' || id === 'sprinter')
  }
  private nextSpacing = 0
  private nextChange = 1.3
  private route() {
    // Reserve both lanes during a merge. Only consider gaps that stay open for
    // the whole manoeuvre, with at least three seconds before the player arrives.
    this.nextChange = this.t + 1.2 + this.random() * 1.6
    const start = Math.floor(this.random() * this.rivals.length)
    for (let j = 0; j < this.rivals.length; j++) {
      const a = this.rivals[(start + j) % this.rivals.length]
      if (a.z < Math.max(108, (this.speed - a.speed) * 3.1) || a.z > 252 || a.change > 0) continue
      const next = a.lane + (this.random() < 0.5 ? -1 : 1)
      if (next < 0 || next > 4) continue
      const id = this.cars[a.model].id
      if ((id === 'scania' && next < 3) || (id === 'sprinter' && next < 2)) continue
      let count = 0,
        old = 0,
        safe = true
      for (const b of this.rivals) {
        if (b.lane === a.lane) old++
        if (b.lane === next) count++
        if (b === a || (b.lane !== next && b.from !== next)) continue
        const distance = b.z - a.z,
          projected = distance + (b.speed - a.speed) * 2.4
        if (distance * projected < 0 || Math.min(Math.abs(distance), Math.abs(projected)) < 26) safe = false
      }
      if (safe && count < 9 && old > 7) {
        a.from = a.lane
        a.lane = next
        a.change = 1
        a.desired = this.cruise(a)
        return
      }
    }
  }
  private drop() {
    this.combo = 0
    this.remaining = 0
    this.lastSide = 0
  }
  // A car may occupy both lanes while merging. If a jam blocks the normal
  // end-of-line spawn, find an unseen slot in the same lane instead of
  // allowing the traffic pool to escape hundreds of metres from the player.
  private reserve(a: Rival, ahead: boolean) {
    let best = 0,
      space = -1
    for (const direction of [ahead, !ahead]) {
      const sign = direction ? 1 : -1
      const start = direction ? 330 : 30
      const stop = direction ? 540 : 154
      for (let offset = start; offset <= stop; offset += 6) {
        const z = offset * sign
        let gap = 1e6
        for (const b of this.rivals) {
          if (b === a || (b.lane !== a.lane && b.from !== a.lane)) continue
          gap = Math.min(gap, Math.abs(b.z - z))
        }
        if (gap > space) {
          best = z
          space = gap
        }
      }
      if (space >= 28) break
    }
    return best
  }
  private pass(a: Rival) {
    const cut =
      a.minGap < 1.26 || (a.minGap < 2.19 && (this.lastMove > 0 || Math.abs(this.x - this.previousX) > 2.1))
    const swap = this.lastSide !== 0 && a.side !== this.lastSide && this.remaining > 0
    a.scored = true
    if (!cut || this.shield > 0 || this.manoeuvre <= 0 || Math.abs(this.x) > 9.5) {
      if (a.minGap < 3.2) this.onEvent('rush', 0, a.side, a)
      return
    }
    this.combo = Math.min(8, this.combo + 1)
    this.remaining = 4
    this.peak = Math.max(this.combo, this.peak)
    const bonus = a.minGap < 0.5 ? 100 : 0
    const amount = Math.round(((70 + this.speed * 1.8 + bonus + (swap ? 90 : 0)) * this.combo) / 5) * 5
    this.score += amount
    this.cuts++
    this.lastSide = a.side
    this.boost = Math.min(100, this.boost + (swap ? 19 : 12))
    this.onEvent(swap ? 'weave' : bonus ? 'close' : 'pass', amount, a.side, a)
    this.previousX = this.x
  }
  tick(u: Input, dt = step) {
    if (!this.hp) return
    this.t += dt
    this.remaining = Math.max(0, this.remaining - dt)
    if (!this.remaining) this.drop()
    this.shield = Math.max(0, this.shield - dt)
    this.shake *= Math.exp(-6 * dt)
    this.wallTimer -= dt
    this.lastMove -= dt
    const car = this.car,
      cap = car.top / 3.6,
      v = this.speed
    this.shift = Math.max(0, this.shift - dt)
    this.gas = damp(this.gas, u.gas * (1 - u.brake), u.gas ? 12 : 17, dt)
    this.brake = damp(this.brake, u.brake, 17, dt)
    if (!u.boost || this.boost > 18) this.boostLock = false
    const wasBoosting = this.boosting
    this.boosting = u.boost && u.brake < 0.05 && v > 8 && this.gas > 0.35 && this.boost > 0 && !this.boostLock
    this.boostTime = this.boosting ? this.boostTime + dt : 0
    if (this.boosting !== wasBoosting) this.onEvent(this.boosting ? 'nos' : 'release', 0, 0)
    this.afterfire(u.gas * (1 - u.brake), dt)
    this.boost = clamp(this.boost + dt * (this.boosting ? -29 : 1.6), 0, 100)
    if (this.boost === 0) this.boostLock = true
    const drive =
      (28.6 / (car.launch - (car.gears > 1 ? 0.11 : 0))) * (1 - 0.54 * clamp((v - 22) / (cap - 22), 0, 1))
    const drag = 0.28 + 0.00027 * v * v
    const accel =
      drive * this.gas * (this.shift > 0 ? 0.13 : 1) * clamp((cap - v) / 5, 0, 1) +
      (this.boosting ? 7.8 : 0) -
      this.brake * 14.8 -
      drag * (1 - this.gas) -
      Math.max(0, v - cap) * 1.2
    this.speed = clamp(v + dt * accel, 0, cap * 1.11)
    this.maxSpeed = Math.max(this.maxSpeed, this.speed * 3.6)
    if (car.gears > 1 && this.shift <= 0) {
      if (v > this.gearTop(this.gear) * 0.965 && this.gear < car.gears) {
        this.gear++
        this.shift = this.shiftDuration = 0.103
        this.onEvent('shift', this.gear, 0)
      } else if (this.gear > 1 && v < this.gearTop(this.gear - 1) * 0.755) {
        this.gear--
        this.shift = this.shiftDuration = 0.06
      }
    }
    this.rpm = damp(
      this.rpm,
      Math.min(
        car.limit,
        Math.max((v / this.gearTop(this.gear)) * car.limit, car.cylinders ? 875 + this.gas * 2020 : 0),
      ),
      18,
      dt,
    )
    // Smooth steering rack, finite tyre force and speed-dependent steering assist.
    this.steer = damp(this.steer, u.turn, u.turn ? 13 : 19, dt)
    const desired = this.steer * Math.min(v * 0.55, 7.75 + v * 0.029) * car.grip
    const lat = clamp((desired - this.vx) * (u.turn ? 6.8 : 10.6), -31 * car.grip, 31 * car.grip)
    this.vx += lat * dt
    this.x += this.vx * dt
    if (Math.abs(this.vx) > 2.3) this.lastMove = 1.12
    // Count both vehicles in a single split, but require fresh lateral travel
    // to keep scoring. Repeated button taps alone cannot renew this window.
    this.manoeuvre = Math.max(0, this.manoeuvre - dt)
    if (Math.abs(this.x - this.steerAnchor) >= 1.25) {
      this.steerAnchor = this.x
      this.manoeuvre = 2.2
    }
    if (Math.abs(this.x) > 11.36 - car.width * 0.5) {
      this.x = Math.sign(this.x) * (11.36 - car.width * 0.5)
      this.vx *= -0.2
      if (this.wallTimer <= 0) {
        this.shake = 0.32
        this.speed *= 0.79
        this.wallTimer = 0.83
        this.manoeuvre = 0
        this.drop()
        this.onEvent('wall', 0, Math.sign(this.x))
      }
    }
    const previousYaw = this.yaw
    this.yaw = damp(this.yaw, -Math.atan2(this.vx, Math.max(26, v)) * 0.87, 14, dt)
    // Velocity perpendicular to the rear wheels at the contact patch.
    // Use the same 120 Hz sampling as steering, independent of render rate.
    // The arcade drivetrain has no independent wheel lock or wheelspin.
    const rear = car.hubs?.[2]?.[2] ?? car.length * 0.29
    const scrub = Math.abs(
      this.vx * Math.cos(this.yaw) +
        v * Math.sin(this.yaw) +
        (rear * (this.yaw - previousYaw)) / Math.max(dt, 1e-5),
    )
    const demand = Math.hypot(lat / (31 * car.grip), this.brake * 0.94)
    const slide = clamp((scrub - 0.86) / 0.86, 0, 1) * clamp((demand - 1) * 4.6, 0, 1)
    const heat = slide * clamp((v - 11) / 12, 0, 1)
    this.tyreSlip = damp(this.tyreSlip, heat, heat > this.tyreSlip ? 16 : 24, dt)
    this.roll = damp(this.roll, -lat * 0.00135, 8, dt)
    if (this.tyreSlip >= 0.045 && this.speed >= 10) {
      const transfer = clamp(this.roll * 8, -0.32, 0.32)
      this.rearScrub[0] += dt * this.tyreSlip * (1 - transfer)
      this.rearScrub[1] += dt * this.tyreSlip * (1 + transfer)
    }
    this.pitch = damp(this.pitch, accel * 0.0018, 8, dt)
    this.dist += this.speed * dt
    if (this.t >= this.nextChange) this.route()
    if (this.t >= this.nextSpacing) {
      this.nextSpacing = this.t + 0.1
      spreadTraffic(this.rivals)
    }
    this.moveTraffic(dt, false)
    // One 992 performance position. Different thresholds keep the actuator
    // still when speed hovers around the deployment point.
    if (car.id === 'porsche') {
      if (this.speed >= 150 / 3.6) this.wingRaised = true
      else if (this.speed <= 130 / 3.6) this.wingRaised = false
      this.wing = clamp(this.wing + dt * (this.wingRaised ? 1 / 0.82 : -1 / 1.04), 0, 1)
    }
  }
  private moveTraffic(dt: number, pacing: boolean) {
    const car = this.car
    const locked = occupiedLanes(this.x, this.yaw, car.width, car.length)
    for (const a of this.rivals) {
      const cruising = Math.min(40, a.desired + clamp(a.spacing, -6.4, 5.8))
      let stopGap = 6
      let nearest = 130,
        lead = cruising
      for (const b of this.rivals) {
        const delta = b.z - a.z
        if (
          delta > 0 &&
          delta < nearest &&
          (b.lane === a.lane || b.from === a.lane || b.lane === a.from || b.from === a.from)
        ) {
          nearest = delta
          stopGap = Math.max(6, (this.cars[a.model].length + this.cars[b.model].length) * 0.5 + 0.7)
          lead = b.speed
        }
      }
      // Source and destination are both occupied throughout a merge. A
      // rear car must brake even when the player is straddling the stripe.
      const rear = a.z < 0 && (locked & ((1 << a.lane) | (1 << a.from))) !== 0
      const closing = a.speed >= this.speed
      const following = rear && -a.z < nearest
      if (following) {
        nearest = -a.z
        stopGap = Math.max(6, (this.cars[a.model].length + car.length) * 0.5 + 0.7)
        lead = this.speed
      }
      const safety = following ? 11.5 + a.speed * 0.47 : 19 + a.speed * 0.45
      const target = Math.min(cruising, lead + (nearest - safety) * 0.56)
      const deceleration = a.speed - target
      const braking = deceleration > 1.35 || (deceleration > 0.46 && a.braking > 0.2)
      a.braking = damp(a.braking, braking ? 1 : 0, braking ? 28 : 17, dt)
      if (a.braking < 0.005) a.braking = 0
      a.speed = Math.max(0, a.speed + clamp(target - a.speed, -9, 2.9) * dt)
      a.speed = Math.min(a.speed, lead + Math.max(0, nearest - stopGap) * 2.5)
      if (rear) {
        // A crash can change the player's speed in one physics tick.
        // Respect a hard stop even inside the damage cooldown. When the
        // player overtakes normally the gap opens without intervention.
        const clearance = (car.length + this.cars[a.model].length) * 0.5 + 0.42
        if (a.z > -clearance && (closing || this.shield > 0)) {
          a.z = -clearance
          a.scored = true
          a.minGap = 99
        }
        a.speed = Math.min(a.speed, this.speed + Math.max(0, -a.z - 9.5) * 1.1)
      }
      a.z += (a.speed - this.speed) * dt
      a.change = Math.max(0, a.change - dt / 1.84)
      const k = a.change,
        smooth = k * k * (3 - 2 * k)
      const offset = (a.from - a.lane) * 3.8
      a.x = (a.lane - 2) * 3.8 + offset * smooth + 0.135 * Math.sin(a.phase + (this.t + this.warmTime) * 0.55)
      a.yaw = Math.atan2(offset * 6 * k * (1 - k), 1.84 * Math.max(10, a.speed))
      if (!k) a.from = a.lane
      const outside = a.z < -160 || a.z > 540
      if (outside || (a.z < -65 && a.speed < this.speed) || (a.z > 490 && a.speed >= this.speed)) {
        const ahead = a.z < 0
        let edge = ahead ? 270 : -12
        for (const b of this.rivals)
          if (b !== a && (b.lane === a.lane || b.from === a.lane))
            edge = ahead ? Math.max(edge, b.z) : Math.min(edge, b.z)
        const candidate = edge + (ahead ? 1 : -1) * (47 + this.random() * 29)
        if (candidate > 540 || candidate < -160) {
          if (!outside) continue
          a.z = this.reserve(a, ahead)
        } else a.z = candidate
        this.resetCar(a)
        a.speed = a.desired
        continue
      }
      // Each opponent can pay out once before recycling. Being overtaken
      // again never turns its physical body intangible.
      if (pacing) continue
      if (a.z > 9) a.minGap = 99
      if (Math.abs(a.z) > 8) continue
      const body = this.cars[a.model]
      const half = (body.length + car.length) / 2 - 0.26
      const lateral = Math.abs(a.x - this.x) - (body.width + car.width) / 2 + 0.11
      if (Math.abs(a.z) < half) {
        const gap = lateral - Math.abs(this.yaw) * 0.61
        if (this.shield > 0 && a.z >= 0 && gap < 0) {
          a.z = half + 0.3
          this.speed = Math.min(this.speed, a.speed)
          continue
        }
        if (gap < a.minGap) {
          a.minGap = gap
          a.side = a.x > this.x ? 1 : -1
        }
        if (
          gap < 0.7 &&
          this.shield <= 0 &&
          a.z > -half + 0.05 &&
          (this.contact ? this.contact(a) : gap < 0)
        ) {
          if (a.speed >= this.speed && a.z <= 0) continue
          a.scored = true
          this.hp--
          this.drop()
          this.shield = 2.1
          this.manoeuvre = 0
          this.shake = 1
          if (this.boosting) this.onEvent('release', 0, 0)
          this.boosting = false
          this.boostTime = this.loaded = this.pops = 0
          this.speed = Math.max(0, Math.min(this.speed * 0.53, a.speed * 0.83))
          if (a.z >= 0) a.z = Math.max(a.z, half + 0.3)
          else a.z = Math.min(a.z, -half - 0.45)
          this.vx = -a.side * 3.6
          this.onEvent('impact', this.hp, a.side)
          if (!this.hp) return
        }
      } else if (!a.scored && a.z <= -half && this.speed - a.speed > 1.4 && a.minGap < 99) this.pass(a)
    }
  }
}
