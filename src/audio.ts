import type { Sounds, Voice, Ear, Loop, Input, groups } from 'raysynapse/sound'
import type { Race, Car, EventKind, Rival } from './race.ts'
import type { routeAt } from './route.ts'
import { Radio } from './radio'
import { runtime } from './runtime'

// Generate short PCM sources once. RaySynapse owns every voice, including
// interpolation between engine loads, distance attenuation and Doppler.
const hz = 48000,
  tau = 2 * Math.PI
function pcm(duration: number, sample: (t: number) => number) {
  const n = Math.round(hz * duration),
    data = new ArrayBuffer(44 + n * 2),
    v = new DataView(data)
  const ascii = (offset: number, s: string) =>
    [...s].forEach((x, k) => v.setUint8(offset + k, x.charCodeAt(0)))
  const int = (i: number, x: number) => v.setUint32(i, x, true),
    short = (i: number, x: number) => v.setInt16(i, x, true)
  ascii(0, 'RIFF')
  int(4, 36 + n * 2)
  ascii(8, 'WAVEfmt ')
  int(16, 16)
  short(20, 1)
  short(22, 1)
  int(24, hz)
  int(28, hz * 2)
  short(32, 2)
  short(34, 16)
  ascii(36, 'data')
  int(40, n * 2)
  for (let i = 0; i < n; i++) short(44 + i * 2, Math.tanh(sample(i / hz)) * 31500)
  return data
}
// Mid and high reference points are matched to the pitches of the source
// sweeps. Rates are ratios to each car's limiter, independent of road speed.
const keys: Record<string, [number, number]> = {
  r34: [0.355, 0.644],
  r35: [0.34, 0.86],
  supra: [0.285, 0.79],
  m3gtr: [0.4015, 0.7104],
  '350z': [0.31, 0.76],
  mercedes: [0.4, 0.79],
  bmw: [0.3, 0.76],
  scirocco: [0.36, 0.8],
  ferrari: [0.34, 0.86],
  aventador: [0.38, 0.84],
  porsche: [0.347, 0.685],
  hellcat: [0.416, 0.712],
  cheetah: [0.375, 0.806],
  sultan: [0.4, 0.75],
  juniper: [0.41, 0.85],
}
export class Sound {
  readonly radio = new Radio()
  private bus?: Sounds
  private groups!: typeof groups
  private motor: Voice | null = null
  private wind: Voice | null = null
  private jet: Voice | null = null
  private pop = 0
  private streams = new Map<Rival, Voice>()
  private ready = false
  private current = ''
  volume = 1
  song = 1
  private finishVoice: Voice | null = null
  private finishing = false
  private hiddenFinish = false
  private retrying = false
  private releasing = false
  muted = false
  menu = false
  get menuBlocked() {
    return this.menu && !this.muted && this.song > 0 && this.bus?.state.status === 'blocked'
  }
  async init() {
    const api = await runtime('sound')
    this.groups = api.groups
    const bus = (this.bus = await api.createSounds())
    let white = 0
    const noise = () => (white = white * 0.83 + (Math.random() - 0.5) * 0.46)
    await Promise.all([
      bus.load('wasted', './sfx/wasted-sound.mp3'),
      ...['gear', 'pop0', 'pop1', 'pop2', 'inject', 'nitrous', 'vent'].map((k) =>
        bus.load(k, './sfx/' + k + '.wav'),
      ),
      // A short mechanical coupling sound for the naturally aspirated P60.
      bus.load(
        'p60Shift',
        pcm(0.15, (t) => {
          const impact = Math.max(0, t - 0.047)
          const click = noise() * Math.exp(-t * 150) * (1 - Math.exp(-t * 1400))
          const thud = Math.sin(tau * impact * (122 - 365 * impact)) * Math.exp(-impact * 43)
          return 0.45 * click + 0.68 * thud * (1 - Math.exp(-impact * 500))
        }),
      ),
      bus.load(
        'tone',
        pcm(0.19, (t) => Math.sin(520 * tau * t) * Math.exp(-t * 26)),
      ),
      bus.load(
        'ping',
        pcm(0.26, (t) => Math.sin(tau * t * (765 + 850 * t)) * Math.exp(-t * 16)),
      ),
      bus.load(
        'air',
        pcm(1.5, () => noise()),
      ),
      bus.load(
        'tyres',
        pcm(1, (t) => 0.75 * noise()),
      ),
      bus.load(
        'hit',
        pcm(0.72, (t) => (noise() * 3 + Math.sin(tau * t * (116 - 140 * t))) * Math.exp(-8 * t)),
      ),
    ])
    void this.radio.init(bus, this.groups.all)
    this.ready = true
    this.apply()
  }
  async prepare(car: Car) {
    if (!this.bus || this.current === car.id) return
    await Promise.all([0, 1, 2].map((i) => this.bus!.load('bank' + i, './sfx/' + car.id + '-' + i + '.wav')))
    this.current = car.id
  }
  unlock() {
    this.apply()
  }
  apply() {
    const bus = this.bus
    if (!bus || !this.ready) return
    bus.volume(this.groups.all, this.muted ? 0 : 1)
    bus.volume(this.groups.effects, this.volume)
    const music = this.menu && !document.hidden && this.song > 0
    document.body.classList.toggle('silent', this.muted || !music)
  }
  transport(menu: boolean, retry = false) {
    this.stopFinish()
    this.retrying = retry
    this.menu = menu
    // The same Vice FM voice runs across menus, loading and driving.
    this.silence(false)
    this.apply()
  }
  finish() {
    this.silence(true, 0)
    this.finishing = true
    this.finishVoice =
      this.bus?.play('wasted', { group: this.groups.effects, priority: 'high', volume: 0.91 }) ?? null
  }
  stopFinish() {
    this.stopSting()
    this.finishing = false
  }
  stopSting() {
    if (this.finishVoice && this.bus) {
      this.bus.volume(this.finishVoice, 0, 0)
      this.bus.stop(this.finishVoice, 0)
      this.releasing = true
    }
    this.finishVoice = null
    this.hiddenFinish = false
  }
  visibility() {
    if (document.hidden) {
      this.radio.pause()
      if (this.finishVoice) {
        this.bus?.pause(this.finishVoice)
        this.hiddenFinish = true
      }
    } else if (this.hiddenFinish && this.finishVoice) {
      this.bus?.resume(this.finishVoice)
      this.hiddenFinish = false
    }
    this.apply()
  }
  silence(pauseRadio = true, fade = 0.05) {
    if (pauseRadio) this.radio.pause()
    if (!this.bus) return
    this.bus.stop(this.groups.effects, fade)
    this.motor = this.wind = this.jet = null
    this.streams.clear()
  }
  start(car: Car) {
    const b = this.bus
    if (!b || this.motor) return
    const [mid, power] = keys[car.id]
    const base = car.cylinders ? 950 : 1850
    const loops: Input<Loop>[] = [base, mid * car.limit, power * car.limit].map((rpm, i) => ({
      file: 'bank' + i,
      volume: {
        points:
          i === 0
            ? [
                [0, 1],
                [0.15, 1],
                [0.235, 0.68],
                [0.32, 0],
              ]
            : i === 1
              ? [
                  [0.15, 0],
                  [0.235, 0.72],
                  [0.32, 1],
                  [0.455, 1],
                  [0.55, 0.7],
                  [0.67, 0],
                ]
              : [
                  [0.455, 0],
                  [0.55, 0.7],
                  [0.67, 1],
                ],
      },
      pitch: {
        points: [
          [0, 0.19],
          [(rpm / car.limit) * 0.19, 0.19],
          [(rpm / car.limit) * 2.25, 2.25],
        ],
      },
    }))
    if (car.cylinders && car.id !== 'porsche' && car.id !== 'm3gtr') {
      // Lower-pitched induction under the bright exhaust. The slower playback
      // and shorter filter keep mechanical texture audible during a gear lift.
      loops.push({
        file: 'bank2',
        volume: {
          points: [
            [0, 0],
            [0.19, 0],
            [0.46, 0.29],
            [0.74, 0.4 + car.rumble * 0.22],
            [1, 0.39],
          ],
        },
        pitch: {
          points: [
            [0, 0.18],
            [0.25, (0.25 / power) * 0.5],
            [1, 0.5 / power],
          ],
        },
        treble: {
          points: [
            [0, 390],
            [1, 1200],
          ],
        },
      })
    }
    if (car.id === 'porsche' || car.id === 'm3gtr') {
      // Keep the dry intake layer in tune with the high exhaust bank.
      // Let it recede at the top instead of doubling the exhaust an octave down.
      loops.push({
        file: 'bank1',
        volume: {
          points: [
            [0, 0],
            [0.55, 0],
            [0.75, 0.27],
            [1, 0.15],
          ],
        },
        pitch: {
          points: [
            [0, 0.5],
            [0.5, 0.5 / mid],
            [1, 1 / mid],
          ],
        },
        treble: {
          points: [
            [0, 390],
            [1, 1550],
          ],
        },
      })
    }
    this.motor = b.drive(loops, base / car.limit, { volume: 0.26, fade: 0.06 })
    this.wind = b.play('air', { volume: 0, loop: true, treble: 1440 })
  }
  frame(dt: number) {
    // The worklet acknowledges stop on a later audio quantum. Wait for
    // that acknowledgement before resuming the station.
    if (this.releasing) this.releasing = !!this.bus?.voices().some((v) => v.file === 'wasted' && v.heard)
    if (this.ready && !document.hidden && !this.releasing) {
      if (this.menu) this.radio.cruise(this.song)
      else if (this.finishing || this.retrying) {
        if (!this.finishVoice || !this.bus?.playing(this.finishVoice)) {
          this.finishVoice = null
          this.radio.cruise()
        }
      }
    }
    this.bus?.update(dt)
  }
  update(r: Race, ear: Ear, route?: ReturnType<typeof routeAt>) {
    const b = this.bus
    if (!b) return
    if (!this.motor) this.start(r.car)
    this.radio.update(r)
    b.listen(ear, route ? route.tangent([r.x, 1, 0]) : [r.x, 1, 0])
    const v = r.speed / 100
    const p60 = r.car.id === 'm3gtr'
    // Preserve intake sound through the torque cut. Ease back onto load
    // before clutch engagement, without opening the throttle on downshifts.
    const g = p60 ? r.gas * (1 - 0.55 * Math.sin(Math.PI * r.shiftPhase) ** 2) : r.shift > 0 ? 0.1 : r.gas
    const rev = r.rpm / r.car.limit
    b.drive(this.motor, rev, p60 ? 0.055 : 0.034)
    const load = r.car.cylinders
      ? 0.184 + 0.494 * g + 0.071 * rev + (r.boosting ? 0.065 : 0)
      : Math.min(0.33, v * 0.83) * (0.63 + 0.37 * g)
    const boxer = r.car.id === 'porsche'
    b.volume(this.motor, boxer ? load * (0.82 + 0.25 * g) : load, 0.034)
    b.treble(
      this.motor,
      boxer ? 950 + g * 6350 + rev * 2750 : 1450 + r.car.formant + g * 5100 + rev * 2400,
      0.065,
    )
    b.volume(this.wind, 0.012 + 0.31 * v * v + Math.abs(r.roll) * 2.3, 0.075)
    if (r.boosting && !this.jet)
      this.jet = b.play('nitrous', { loop: true, fade: 0.11, volume: 0.27, pitch: 0.85 })
    if (this.jet) {
      if (r.boosting) b.pitch(this.jet, 0.85 + v * 0.32, 0.05)
      else {
        b.stop(this.jet, 0.14)
        this.jet = null
      }
    }
    for (const a of r.rivals) {
      const old = this.streams.get(a)
      if (a.z > 34 || a.z < -14) {
        if (old) {
          b.stop(old, 0.12)
          this.streams.delete(a)
        }
        continue
      }
      const p = route?.world(a.z, a.x)
      const at: [number, number, number] = [p?.x ?? a.x, 0.64, p?.z ?? -a.z]
      if (old) b.move(old, at)
      else {
        const voice = b.play('tyres', {
          at,
          loop: true,
          fade: 0.1,
          volume: 0.34,
          pitch: 0.8 + a.model * 0.111,
          space: { doppler: 1, reach: 34, close: 3.1 },
        })
        if (voice) this.streams.set(a, voice)
      }
    }
  }
  tone(freq = 490, _end = 825, _seconds = 0.13, volume = 0.108) {
    if (this.ready) this.bus?.play('tone', { pitch: freq / 520, volume })
  }
  effect(ev: EventKind, n: number, side: number) {
    if (!this.bus) return
    if (ev === 'pop') {
      const take = this.pop++ % 3
      this.bus.play('pop' + take, {
        volume: 1.16 * n,
        pan: side * 0.11,
        pitch: 0.79 + take * 0.09,
        treble: 2420 + n * 4250,
      })
    } else if (ev === 'nos') this.bus.play('inject', { volume: 0.83, pitch: 1.32 })
    else if (ev === 'release') this.bus.play('vent', { volume: 0.44, pitch: 1.19 })
    else if (ev === 'lift') this.bus.play('vent', { volume: n * 0.58, pitch: 1.42 })
    else if (ev === 'impact' || ev === 'wall')
      this.bus.play('hit', { pan: side * 0.61, volume: ev === 'wall' ? 0.57 : 0.86 })
    else if (ev === 'shift' && this.current === 'm3gtr')
      this.bus.play('p60Shift', { volume: 0.29, pitch: 0.95 + n * 0.014 })
    else if (ev === 'shift') this.bus.play('gear', { volume: 0.33, pitch: 1.41 + n * 0.04 })
    else if (ev !== 'rush')
      this.bus.play('ping', { pan: side * 0.26, pitch: 0.92 + Math.min(n, 1300) / 3400, volume: 0.19 })
  }
}
