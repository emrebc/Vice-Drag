import { carMaterials, reflectedPool, validCoating } from './lacquer.ts'
import { fixture } from './underglow.ts'
import { linearRgb } from './finish.ts'
import { trackingShot } from './opening.ts'
import { beamAim, beamGain, roadBeam, shoulderBeam, trafficBeam } from './headlights.ts'
import { vehicleParameters } from './trafficPaint.ts'
import { shutterForSpeed, streakLimit } from './speedBlur.ts'
import type { Renderer, Model, SceneObject, Light, Level } from 'raysynapse'
import { streetlight, lightCount, streetlightShape, shoreLampOffset } from './streetlights.ts'
import { midnight } from './sky'
import { damp, type Catalog, type Race, type ModelInfo } from './race.ts'
import { runtime } from './runtime'
import { drivetrain, trafficWheels } from './wheels'
import { effects } from './fx'
import { landmarks } from './landmarks'
import {
  tile as T,
  bayStart,
  bayLength,
  cityEnd,
  block,
  circuit,
  sector,
  bendAt,
  routeAt,
  type RoadFrame,
} from './route.ts'
// Height and distance forward of the chassis origin, in metres. Keep the
// camera just clear of the windscreen with real bonnet geometry in frame.
const bonnet: Record<string, [number, number]> = {
  r34: [1.24, 0.72],
  r35: [1.37, 0.76],
  supra: [1.16, 0.6],
  m3gtr: [1.28, 0.8],
  '350z': [1.18, 0.59],
  mercedes: [1.32, 0.78],
  bmw: [1.31, 0.78],
  scirocco: [1.24, 0.79],
  ferrari: [1.015, 0.85],
  aventador: [1.067, 0.93],
  porsche: [1.18, 0.62],
  hellcat: [1.235, 0.79],
  cheetah: [1.055, 0.73],
  sultan: [1.245, 0.76],
  juniper: [1.37, 0.9],
}
export { areas, sector } from './route.ts'
const roads = [0, 1, 2, 3, 4, 5, 0, 3, 1, 0, 5, 2, 4, 0, 1, 3, 5, 0, 4]
export type Progress = (p: number, s: string) => void
export class View {
  r!: Renderer
  driver?: SceneObject
  private contact!: SceneObject
  private shadows: SceneObject[] = []
  private terrain: SceneObject[][] = []
  private horizon: SceneObject[] = []
  private country: SceneObject[][] = []
  private underpass: Light[] = []
  private pylons: Light[] = []
  route = routeAt(0)
  // Skinning allocates a complete dynamic vertex buffer for each spawned
  // object. Reserve these for nearby traffic and share the static distant LOD.
  private nearPool: { object: SceneObject; turn: ReturnType<typeof trafficWheels> }[][] = []
  private used: number[] = []
  private distant: SceneObject[] = []
  private lights: Light[] = []
  private chase: Light[] = []
  private stripes: Light[] = []
  private head: Light[] = []
  private tail: Light[] = []
  private pools: Light[] = []
  private roadsideOn = false
  // Replace the moving studio fill on the player layer only.
  private roadsideLighting(enabled: boolean) {
    if (enabled === this.roadsideOn) return
    this.roadsideOn = enabled
    for (const light of this.stripes) light.layers = enabled ? 5 : 7
    if (!enabled) for (const light of this.pools) light.intensity = [0, 0, 0]
  }
  private surface!: ReturnType<typeof carMaterials>
  private coatCode = 0
  coating(kind: number) {
    this.coatCode = validCoating(kind)
    this.surface(this.coatCode)
    this.r.resetHistory()
  }
  private preset = 0
  private walls: SceneObject[] = []
  private rails: SceneObject[] = []
  private factory: [number, number, number, number] = [1, 1, 1, 1]
  appearance(paint: string, neon: string) {
    if (!this.driver) return
    this.driver.model.material('paint').base = paint ? [...linearRgb(paint), this.factory[3]] : this.factory
    this.preset = fixture(this.selected!, neon)
    this.r.resetHistory()
  }
  private spill: Light[] = []
  private self: Light[] = []
  private selected?: ModelInfo
  private garageLights: Light[] = []
  private traffic: Model[] = []
  private carFile = ''
  private stamp = 0
  fx?: Awaited<ReturnType<typeof effects>>
  private details?: Awaited<ReturnType<typeof landmarks>>
  private locations = [NaN, NaN, NaN, NaN]
  private animate?: ReturnType<typeof drivetrain>
  private braking = 0
  private emit = new Map<string, [number, number, number]>()
  private brakeLights(pedal: number) {
    if (!this.driver) return
    // The pedal already has attack/release in Race.tick. The lights come on
    // early in its travel and return to a clean zero when the pedal releases.
    const x = Math.max(0, Math.min(1, (pedal - 0.14) / 0.36))
    const power = x * x * (3 - 2 * x)
    if (power === this.braking) return
    this.braking = power
    const gain = this.selected?.id === 'cheetah' ? 0.77 : 1.23
    for (const [key, [r, g, b]] of this.emit) {
      this.driver.model.material(key).emissive = [r * (1 + gain * power), g, b]
    }
  }
  private ready = false
  private eyeX = 0
  private look = 0
  private fov = 0.9
  private offset = 0
  angle = 0
  mode = 0
  motion = true
  speedBlur = true
  private lastMode = -1
  private streakPixels = 6
  quality: Level = 'high'
  async init(canvas: HTMLCanvasElement, onError: (e: Error) => void) {
    const api = await runtime('index')
    const support = await api.checkSupport()
    if (!support.ok)
      throw new Error(
        'WebGPU bulunamadı. Donanım hızlandırmasını açıp WebGPU destekli güncel bir tarayıcıyla tekrar dene.',
      )
    this.r = await api.createRenderer({
      canvas,
      quality: this.quality,
      budget: { textureBytes: 640 * 1024 * 1024 },
      shaders: new URL('./shaders.json', document.baseURI),
      resize: 'manual',
      sky: midnight(),
      skyOptions: { rotation: -Math.PI / 2 },
      lighting: { layers: 7, direction: [-0.4, 0.64, 0.45], radiance: [0.32, 0.38, 0.68], exposure: 1.07 },
      effects: {
        // All moving lamps are updated every frame. Without this, continuous
        // changes reset history, including the motion vectors used by shutter.
        continuousLighting: true,
        exposure: { mode: 'manual' },
        finish: { sharpen: 0.36, bloom: 0.089, bloomFilter: 'pyramid', contrast: 1.13, saturation: 1.14 },
        fog: { extinction: 0.0027, albedo: [0.42, 0.36, 0.85], ambientScale: 0.32, distance: 320 },
      },
      pipeline: {
        diffuseGrid: false,
        outputPass: true,
        bloomPyramid: true,
        fogTile: 20,
        fogSlices: 40,
        fixedMaterials: true,
      },
      onError,
    })
    this.resize()
    await this.r.ready
    this.r.camera.far = 560
    this.r.camera.near = 0.13
    const r = this.r
    const shadow = r.createMesh({
      positions: [-1.5, 0.018, -3.12, 1.5, 0.018, -3.12, 1.5, 0.018, 3.12, -1.5, 0.018, 3.12],
      uvs: [0, 0, 1, 0, 1, 1, 0, 1],
      indices: [0, 2, 1, 0, 3, 2],
      material: { base: [0.001, 0.001, 0.002, 1], unlit: true, blend: true, doubleSided: true },
    })
    const surf = document.createElement('canvas')
    surf.width = 128
    surf.height = 256
    const ctx = surf.getContext('2d')!
    ctx.filter = 'blur(8px)'
    ctx.fillStyle = '#000e'
    ctx.fillRect(21, 33, 86, 190)
    ctx.filter = 'blur(3px)'
    ctx.fillStyle = '#000'
    ctx.fillRect(23, 48, 82, 163)
    await shadow.setTexture(shadow.materials[0], surf)
    this.contact = r.spawn(shadow)
    this.garageLights = [
      r.addLight({ position: [-3, 3, 3], intensity: [34, 46, 66], radius: 1.1, range: 10 }),
      r.addLight({ position: [3.4, 2.4, -2], intensity: [3, 36, 62], radius: 1, range: 9 }),
      r.addLight({ position: [-3.1, 2, -3], intensity: [48, 3, 13], radius: 1.3, range: 8 }),
    ]
    this.head = [-1, 1].map((x) =>
      r.addLight({
        position: [x * 0.69, 0.7, -2.2],
        intensity: [0, 0, 0],
        direction: [0, -0.105, -1],
        ...roadBeam,
      }),
    )
    this.tail = [-1, 1].map((x) =>
      r.addLight({
        position: [x * 0.7, 0.48, 2.6],
        direction: [0, -0.8, 1],
        inner: 0.57,
        outer: 1.32,
        intensity: [0, 0, 0],
        range: 4.8,
        radius: 0.51,
      }),
    )
    // The short lobe also reaches the rear of the next car.
    this.spill = [-1, 1].map(() => r.addLight({ direction: [0, -0.2, -1], ...shoulderBeam }))
    // Very local reflections from each housing, restricted to the player body.
    this.self = Array.from({ length: 4 }, () => r.addLight({ range: 0.47, radius: 0.21, layers: 2 }))
  }
  // A new run samples this cap before the camera roll, then holds its target.
  private roadBudget = 1520000
  private inRace = false
  pixels = 0
  // Calibrate behind the loading cover. The first visible frame and the
  // camera handoff use the same attachments, history and internal resolution.
  fitRoad(ms: number) {
    if (this.quality !== 'high' || this.pixels < 940000 || ms <= 32) return
    this.roadBudget = Math.max(928000, Math.round((this.pixels * 28) / ms))
    this.resize()
    this.r.camera.cut()
  }
  resize() {
    if (!this.r) return
    const w = innerWidth,
      h = innerHeight
    const k = Math.min(
      devicePixelRatio,
      Math.sqrt(
        { low: 800000, medium: 1050000, high: this.inRace ? this.roadBudget : 3550000 }[this.quality] /
          (w * h),
      ),
    )
    this.streakPixels = streakLimit(Math.round(h * k))
    this.pixels = Math.round(w * k) * Math.round(h * k)
    this.r.resize(Math.round(w * k), Math.round(h * k))
  }
  // Imported SKIN packs are immutable. Retain the ready-to-spawn bytes outside
  // WebAssembly so changing cars never requires another request or decompression.
  private garagePacks = new Map<string, ArrayBuffer>()
  private async unpack(pack: string) {
    const response = await fetch('./fleet/' + pack)
    if (!response.ok || !response.body) throw new Error('Araç paketi yüklenemedi · ' + pack)
    const plain = response.body.pipeThrough(new DecompressionStream('gzip'))
    return new Response(plain).arrayBuffer()
  }
  private async load(path: string, pack?: string) {
    const source = this.garagePacks.get(path) ?? (pack ? await this.unpack(pack) : './' + path)
    const m = await this.r.load(source, { name: path.split('/').pop() })
    for (const tag of m.materials)
      if (
        (path.startsWith('road/advert-') && (tag === 'art' || tag === 'copy')) ||
        /^Through$|^Connector$|^Tab$|^costa\.[a-z]/.test(tag)
      )
        m.material(tag).unlit = true
    if (
      path === 'road/deck.glb' ||
      path === 'road/walls.glb' ||
      path === 'road/rails.glb' ||
      /^(world\/outskirts|road\/guide)-[14]\.glb$/.test(path)
    ) {
      for (const tag of m.materials) {
        const mat = m.material(tag)
        mat.displacement = /^road\/(deck|walls|rails)/.test(path) ? 24 : 46
        mat.shader = 'parkway'
      }
    }
    if (path === 'road/welcome.glb') m.material('Message').shader = 'marquee'
    if (path.startsWith('world/bay-') && m.materials.includes('Water')) m.material('Water').shader = 'tide'
    if (path.startsWith('cars/')) {
      if (m.materials.includes('glass') && m.material('glass').blend) m.material('glass').shader = 'glazing'
      for (const tag of ['head', 'tail', 'lens'])
        if (m.materials.includes(tag)) m.material(tag).shader = 'optics'
      // The Cheetah fills the whole centre of each lamp when braking.
      // optics.slang reads the metallic channel as the brake mask gain.
      if (path === 'cars/cheetah.glb') m.material('tail').metallic = 0.21
      if (path === 'cars/scania.glb' || path === 'cars/scania-far.glb') {
        // Matte red lenses keep the player's beam from washing out the
        // open running rings. Leave brake emission independent of the tint.
        const tail = m.material('tail')
        tail.base = [0.15, 0.05, 0.05, 1]
        tail.roughness = 1
        tail.reflection = 0.15
        tail.emissive = [1.9, 0.01, 0.02]
      }
    }
    return m
  }
  // All packs are ready before the home screen. Only traffic models need
  // to stay in the renderer simultaneously.
  async preloadFleet(fleet: Catalog, progress: Progress) {
    const jobs = [...fleet.players, ...fleet.traffic].map((c) => c.file)
    jobs.push(...fleet.traffic.map((c) => c.id + '-far.glb'))
    const manifest = (await fetch('./fleet/index.json').then((r) => r.json())) as {
      assets: Record<string, { file: string }>
    }
    let n = 0,
      cursor = 0
    // Bound decompression memory while keeping the importer fed.
    const next = async () => {
      while (cursor < jobs.length) {
        const file = jobs[cursor++]
        const path = 'cars/' + file
        const pack = manifest.assets[file].file
        if (fleet.players.some((c) => c.file === file)) this.garagePacks.set(path, await this.unpack(pack))
        else await this.cache(path, pack)
        progress(7 + 87 * (++n / jobs.length), 'Araçlar  ' + n + ' / ' + jobs.length)
      }
    }
    await Promise.all([next(), next()])
  }
  async select(car: ModelInfo) {
    const stamp = ++this.stamp
    const path = 'cars/' + car.file
    this.pendingFile = path
    if (this.carFile === car.file) return
    const model = await this.cache(path)
    if (stamp !== this.stamp) {
      // A rapid second selection can finish while a different model is loading.
      if (this.pendingFile !== path && this.carFile !== car.file && model.loaded) {
        this.models.delete(path)
        model.unload()
      }
      return
    }
    this.brakeLights(0)
    if (this.driver) {
      const previous = this.driver.model
      previous.material('paint').base = this.factory
      this.driver.remove()
      if (this.garagePacks.has('cars/' + this.carFile)) {
        this.models.delete('cars/' + this.carFile)
        previous.unload()
      }
    }
    this.carFile = car.file
    this.selected = car
    this.factory = [...model.material('paint').base]
    this.driver = this.r.spawn(model, { layers: 2 })
    this.surface = carMaterials(model, car.id)
    this.coating(0)
    this.animate = drivetrain(this.driver, car)
    this.contact.scale.set(car.width / 1.82, 1, car.length / 4.61)
    this.emit.clear()
    for (const key of ['tail', 'lens'])
      if (model.materials.includes(key)) this.emit.set(key, [...model.material(key).emissive])
    this.r.resetHistory()
  }
  private pendingFile = ''
  private models = new Map<string, Promise<Model>>()
  private cache(path: string, pack?: string) {
    if (!this.models.has(path))
      this.models.set(
        path,
        this.load(path, pack).catch((e) => {
          this.models.delete(path)
          throw e
        }),
      )
    return this.models.get(path)!
  }
  async stage() {
    const [deck, skyline, wall] = await Promise.all([
      this.cache('road/deck.glb'),
      this.cache('world/0.glb'),
      this.cache('road/walls.glb'),
    ])
    if (this.terrain.length) return
    this.walls.push(this.r.spawn(wall, { layers: 9 }))
    this.terrain.push([this.r.spawn(deck, { layers: 9 }), this.r.spawn(skyline)])
    for (let i = 0; i < lightCount; i++) {
      this.lights.push(
        this.r.addLight({
          ...streetlight(i, 74, true),
          ...streetlightShape(i),
        }),
      )
    }
    this.stripes = [
      this.r.addLight({ position: [-4, 2, 1], intensity: [8.5, 0.26, 2.8], range: 6, radius: 1 }),
      this.r.addLight({ position: [4, 2, -1], intensity: [0.18, 5.6, 9.3], range: 6, radius: 1 }),
    ]
    this.pools = [0, 1].map(() =>
      this.r.addLight({ intensity: [0, 0, 0], layers: 2, radius: 2.1, range: 24 }),
    )
    // Two rear lamps and one headlight spill for each of the closest eight cars.
    this.chase = Array.from({ length: 24 }, (_, i) =>
      i % 3 === 2
        ? this.r.addLight({
            ...trafficBeam,
            direction: [0, -0.12, -1],
            intensity: [0, 0, 0],
          })
        : this.r.addLight({ range: 3.3, radius: 0.35, intensity: [0, 0, 0] }),
    )
    // Scenery = 1, driver = 2, traffic = 4. A car illuminates the road and
    // the other class of cars. Keep its own lamps from lighting its body.
    for (const light of [...this.lights, ...this.stripes, ...this.garageLights]) light.layers = 7
    // Deck also carries bit 8. The stronger cone cannot hit windscreens,
    // bridge cables or overhead signs. Only the nearer spill reaches traffic.
    for (const light of this.head) light.layers = 8
    for (const light of this.tail) light.layers = 5
    for (const light of this.chase) light.layers = 3
  }
  async road(race: Race, progress: Progress) {
    this.inRace = true
    if (this.quality === 'high' && this.pixels > this.roadBudget + 4000) this.resize()
    if (!this.ready) {
      const jobs = [
        'world/1.glb',
        'world/2.glb',
        'world/3.glb',
        ...[0, 1, 2, 3, 4, 5].map((i) => 'road/' + i + '.glb'),
        ...race.cars.map((c) => 'cars/' + c.file),
        ...race.cars.map((c) => 'cars/' + c.id + '-far.glb'),
      ]
      let n = 0
      const imported = await Promise.all(
        jobs.map(async (path) => {
          const m = await this.cache(path)
          progress(
            18 + 67 * (++n / jobs.length),
            path.startsWith('world/') ? 'Sahil şeridi' : path.startsWith('cars/') ? 'Trafik' : 'Otoban',
          )
          return m
        }),
      )
      this.horizon = await Promise.all(
        [0, 1, 2, 3].map(async (n) => {
          const distant = await this.cache('world/' + n + '-far.glb')
          return this.r.spawn(distant, { visible: false })
        }),
      )
      this.country = await Promise.all(
        Array.from({ length: (circuit - cityEnd) / T }, async (_, index) => {
          const k = index - (bayStart - cityEnd) / T,
            shore = k === bayLength / T
          const part = shore ? 5 : index
          const files = k >= 0 && !shore ? ['world/bay-' + k + '.glb'] : ['world/outskirts-' + part + '.glb']
          if (index === 0 || index === 2 || shore) files.push('road/advert-' + part + '.glb')
          if (index === 1 || index === 4) files.push('road/guide-' + index + '.glb')
          if (index === 3) files.push('road/crossing.glb')
          if (shore) files.push('road/welcome.glb')
          return Promise.all(
            files.map(async (path) => {
              const model = await this.cache(path)
              const bend = bendAt(cityEnd / T + index)
              return this.r.spawn(model, { visible: false, layers: 1, parameters: [bend, 0, 0, 0] })
            }),
          )
        }),
      )
      this.pylons = Array.from({ length: 6 }, () =>
        this.r.addLight({
          intensity: [0, 0, 0],
          range: 24,
          radius: 1.8,
          layers: 7,
          direction: [0, -1, 0],
          inner: 0.48,
          outer: 1.16,
        }),
      )
      this.underpass = [-1, 1].map(() =>
        this.r.addLight({ intensity: [0, 0, 0], range: 13, radius: 1.35, layers: 7 }),
      )
      this.details = await landmarks(this.r)
      this.fx = await effects(this.r)
      const deck = this.terrain[0][0].model
      const city = [this.terrain[0][1].model, ...imported.slice(0, 3)]
      this.terrain[0].push(
        ...imported.slice(0, 3).map((m) => this.r.spawn(m, { visible: false })),
        ...imported.slice(3, 9).map((m) => this.r.spawn(m, { visible: false })),
      )
      for (let j = 1; j < 4; j++)
        this.terrain.push(
          [deck, ...city, ...imported.slice(3, 9)].map((m) =>
            this.r.spawn(m, { visible: false, layers: m === deck ? 9 : 1 }),
          ),
        )
      const rail = await this.cache('road/rails.glb')
      for (let i = 0; i < this.terrain.length; i++) {
        this.rails.push(this.r.spawn(rail, { visible: false, layers: 9 }))
        if (i) this.walls.push(this.r.spawn(this.walls[0].model, { visible: false, layers: 9 }))
      }
      this.traffic = imported.slice(9, 9 + race.cars.length)
      const lod = imported.slice(9 + race.cars.length)
      for (const m of [...this.traffic, ...lod]) {
        const paint = m.material('paint')
        // Neutralise the original solid colour. UV flake, roughness,
        // clearcoat, tyres, plates, lights and cabin keep their own maps.
        paint.base = [1, 1, 1, 1]
        paint.shader = 'traffic_paint'
      }
      this.shadows = race.rivals.map(({ model }) => {
        const car = race.cars[model]
        return this.r.spawn(this.contact.model, {
          visible: false,
          scale: [car.width / 1.82, 1, car.length / 4.61],
        })
      })
      this.nearPool = this.traffic.map((model, i) => {
        const meta = race.cars[i]
        const copies = Math.min(
          meta.triangles > 90000 ? 1 : 2,
          race.rivals.filter((a) => a.model === i).length,
        )
        return Array.from({ length: copies }, () => {
          const object = this.r.spawn(model, { visible: false, layers: 4 })
          return { object, turn: trafficWheels(object, meta) }
        })
      })
      this.used = this.traffic.map(() => 0)
      this.distant = race.rivals.map((a) => this.r.spawn(lod[a.model], { visible: false, layers: 4 }))
      this.ready = true
    }
    this.lastMode = -1
    this.r.effects.finish.shutter = 0
    this.r.effects.finish.bloom = 0.089
    this.fx?.reset()
    this.eyeX = this.look = this.offset = 0
    this.fov = 0.9
    this.r.camera.cut()
  }
  private street(d: number, showroom: boolean, rearView = false, time = 0) {
    const reach = rearView ? 180 : 482
    this.locations.fill(NaN)
    const first = Math.floor((d - (rearView ? T : 14)) / T)
    this.route = routeAt(d)
    const route = this.route.world
    let remote = 0,
      visible = 0
    const place = (o: SceneObject, p: RoadFrame, bend = 0) => {
      if (!o.visible) o.visible = true
      o.position.set(p.x, -this.route.height, p.z)
      o.rotation.setEuler(0, p.yaw, 0)
      if (
        o.model === this.terrain[0][0].model ||
        o.model === this.walls[0].model ||
        o.model === this.rails[0]?.model
      )
        o.parameters = [bend, 0, 0, 0]
    }
    for (let k = 0; k < this.terrain.length; k++) {
      const idx = first + ((k - (first % 4) + 4) % 4),
        z = d - idx * T
      const row = this.terrain[k],
        rural = showroom ? -1 : block(idx)
      const c = showroom ? 0 : sector(idx * T - 36),
        h = roads[(idx + roads.length) % roads.length]
      const pose = showroom ? { x: 0, z: 74, yaw: 0 } : route(-z)
      const bay = c === 5,
        edge = bay ? this.rails[k] : this.walls[k]
      // Values 2..11 identify the ten bridge tiles. Signed values below
      // one remain the horizontal turn parameters of the rural sections.
      const profile = showroom ? 0 : bay ? 2 + rural - (bayStart - cityEnd) / T : bendAt(idx)
      const visibleDeck = showroom ? k === 0 : z > -reach
      if (visibleDeck) place(edge, pose, profile)
      else edge.visible = false
      const other = bay ? this.walls[k] : this.rails[k]
      if (other?.visible) other.visible = false
      if (!showroom && rural >= 0 && z > -reach) {
        visible |= 1 << rural
        for (const o of this.country[rural]) {
          if (bay) o.parameters = [0, (rural - (bayStart - cityEnd) / T) * T, time, 0]
          place(o, pose)
        }
      }
      if (!showroom && (c === 1 || c === 3) && z > -reach && z < 136) {
        const slot = c === 1 ? 0 : 1
        const prev = this.locations[slot]
        if (Number.isFinite(prev)) this.locations[slot + 2] = Math.min(prev, z)
        this.locations[slot] = Number.isFinite(prev) ? Math.max(prev, z) : z
      }
      const far = !showroom && z > -reach && z < -260 && !!this.horizon[c]
      if (far) {
        place(this.horizon[c], pose)
        remote |= 1 << c
      }
      for (let j = 0; j < row.length; j++) {
        const a = row[j]
        const show = showroom
          ? k === 0 && j <= 1
          : z > -reach && (j === 0 || (rural < 0 && ((!far && j === c + 1) || j === h + 5)))
        // Only the deck carries the lamp. Leave the barrier profile flat.
        if (show) place(a, pose, j === 0 && c === 6 ? -shoreLampOffset : profile)
        else if (a.visible) a.visible = false
      }
    }
    for (let i = 0; i < this.horizon.length; i++)
      if (!(remote & (1 << i)) && this.horizon[i].visible) this.horizon[i].visible = false
    for (let i = 0; i < this.country.length; i++)
      if (!(visible & (1 << i))) for (const o of this.country[i]) if (o.visible) o.visible = false

    for (let i = 0; i < this.lights.length; i++) {
      const { position, intensity } = streetlight(i, d, showroom)
      const p = route(-position[2], position[0]),
        lateral = i % 2 ? -0.37 : 0.37
      const lamp = this.lights[i]
      lamp.position = [p.x, position[1] + this.route.surface(-position[2]).y, p.z]
      lamp.direction = [lateral * Math.cos(p.yaw), -1, -lateral * Math.sin(p.yaw)]
      lamp.intensity = intensity
    }
    for (const [i, l] of this.pylons.entries()) {
      const offset = bayStart + [2.5, 4.5, 7.5][Math.floor(i / 2)] * T - (d % circuit)
      const fade = showroom ? 0 : Math.min(1, Math.max(0, (180 - Math.abs(offset)) / 100))
      const p = route(offset, i % 2 ? 5 : -5)
      l.position = [p.x, 13.5 + this.route.surface(offset).y, p.z]
      l.intensity =
        i === 2 || i === 3 ? [115 * fade, 78 * fade, 34 * fade] : [24 * fade, 98 * fade, 116 * fade]
    }
    const toBridge = cityEnd + 3 * T + 96 - (d % circuit)
    for (const [n, light] of this.underpass.entries()) {
      const w = showroom ? 0 : Math.min(1, Math.max(0, (158 - Math.abs(toBridge)) / 70))
      if (w) {
        const p = route(toBridge, n ? 6 : -6)
        light.position = [p.x, 5.05, p.z]
      }
      light.intensity = [w * 75, w * 45, w * 23]
    }
  }
  garage() {
    this.lastMode = -1
    this.r.effects.finish.shutter = 0
    this.r.effects.finish.bloom = 0.089
    if (this.inRace) {
      this.inRace = false
      if (this.quality === 'high' && this.roadBudget < 3550000) this.resize()
    }
    this.fx?.garage()
    this.roadsideLighting(false)
    this.stripes[0].position = [-4, 2, 1]
    this.stripes[1].position = [4, 2, -1]
    this.street(74, true)
    this.details?.(this.locations, 0, this.route.world)
    for (const row of this.nearPool) for (const { object } of row) object.visible = false
    for (const c of [...this.distant, ...this.shadows]) c.visible = false
    this.contact.position.set(0, 0, 0)
    this.contact.rotation.setEuler(0, 0, 0)
    for (const l of [...this.chase, ...this.tail, ...this.head]) l.intensity = [0, 0, 0]
    for (const l of this.garageLights) l.range = 10
    this.r.camera.cut()
  }
  pose(time: number) {
    if (!this.driver) return
    this.driver.visible = true
    this.contact.visible = true
    const c = this.r.camera,
      a = -0.72 + this.angle + Math.sin(time * 0.3) * 0.073
    const wide = innerWidth / innerHeight
    const z = 7.35 * Math.max(1, (this.selected?.length ?? 0) / 4.66)
    const x = z * Math.sin(a),
      y = z * Math.cos(a)
    const bias = wide > 1.35 ? 0.97 : wide > 0.95 ? 0.65 : 0
    c.up = [0, 1, 0]
    c.position = [x, 1.25 + 0.11 * Math.cos(0.45 * time), y]
    c.fov = Math.max(0.615, 2 * Math.atan((wide > 0.95 ? 0.544 : 0.411) / wide))
    c.target = [-bias * Math.cos(a), wide < 0.95 ? 0.6 : 0.8, bias * Math.sin(a)]
    this.brakeLights(0)
    this.driver.parameters = [0, -1, this.coatCode, 0]
    if (this.selected) this.vehicleLights(this.selected)
    this.animate?.()
    this.driver.position = [0, 0, 0]
    this.driver.rotation.setEuler(0, 0, 0)
  }
  play(g: Race, dt: number, remainder = 0, opening = -1) {
    const car = this.driver!
    const finish = this.r.effects.finish
    this.offset = damp(this.offset, g.boosting ? 1 : 0, g.boosting ? 13 : 5.8, dt)
    const kick = g.boosting ? Math.exp(-g.boostTime * 5) * this.offset : 0
    finish.bloom = 0.089 + 0.038 * this.offset + 0.035 * kick
    finish.maxBlurPixels = this.streakPixels
    finish.shutter =
      this.speedBlur && this.mode === this.lastMode
        ? shutterForSpeed(g.speed, dt, this.mode === 1) * (1 + 0.45 * this.offset)
        : 0
    this.lastMode = this.mode
    // Project the road through the fractional part of the fixed physics step.
    const d = g.travel + g.speed * remainder + 36
    this.street(d, false, opening >= 0 && opening < 0.38, g.t)
    for (const l of this.garageLights) l.range = 0.01
    const { tangent: rotate, yaw, pitch: incline } = this.route
    car.position = rotate([g.x, 0, 0])
    car.rotation.setEuler(g.pitch + incline, g.yaw, g.roll)
    if (yaw) {
      // Pre-multiply by road bearing, keeping roll and pitch about car axes.
      const [x, y, z, w] = car.rotation.toArray(),
        c = Math.cos(yaw / 2),
        s = Math.sin(yaw / 2)
      car.rotation.set([c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y])
    }
    this.brakeLights(g.brake)
    car.parameters = [this.braking, d % circuit, this.coatCode, sector(d - 36)]
    this.roadsideLighting(true)
    for (const i of [0, 1] as const) {
      const light = this.pools[i]
      const pool = reflectedPool(d, i)
      light.intensity = pool.intensity
      if (!pool.intensity[0]) continue
      const at = this.route.world(pool.delta, 12.6 * pool.side)
      light.position = [at.x, 4.1 + this.route.surface(pool.delta).y, at.z]
    }
    this.animate?.(g, this.route(2.7).yaw)
    car.visible = true
    this.contact.position = rotate([g.x, 0, 0])
    this.contact.rotation.setEuler(incline, yaw + g.yaw, 0)
    this.contact.visible = car.visible
    const drift = g.yaw * 4
    const preview = this.route(38).x
    const s = g.shake * this.motionScale
    const high = g.speed / 95
    const c = this.r.camera
    this.eyeX = damp(this.eyeX, g.x, 11, dt)
    this.look = damp(this.look, g.vx * 0.16, 7, dt)
    this.fov = damp(
      this.fov,
      0.855 + high * 0.166 + (this.offset * 0.112 + kick * 0.106) * this.motionScale,
      g.boosting ? 15 : 6,
      dt,
    )
    c.fov = this.fov + (innerWidth / innerHeight < 1 ? 0.19 : 0)
    const wobble = s * Math.cos(g.t * 103)
    if (opening >= 0) {
      const shot = trackingShot(opening, g.car.length, innerWidth / innerHeight, high, c.fov)
      c.fov = shot.fov
      c.position = rotate([g.x + shot.x, shot.y, shot.z])
      c.target = rotate([g.x, shot.focusY, shot.focusZ])
      c.up = [0, 1, 0]
    } else if (this.mode === 1) {
      const [height, z] = bonnet[g.car.id]
      const eye = g.x - z * Math.sin(g.yaw) + 0.042 * wobble
      const y = height + g.pitch * z + 0.035 * wobble
      c.position = rotate([eye, y, -z])
      c.target = rotate([eye - 7 * g.yaw + this.look * 0.54 + preview * 0.3, y - 1.43 + g.pitch * 8, -19 - z])
      c.up = rotate([-g.roll * 0.55 * this.motionScale, 1, 0])
    } else {
      c.position = rotate([
        this.eyeX + 0.22 * wobble,
        2.47 + 0.12 * wobble,
        7.07 + high * 0.25 + this.motionScale * (this.offset * 0.4 + kick * 0.28),
      ])
      c.target = rotate([g.x + this.look * 0.72 + drift * 0.34 + preview * 0.22, 0.15, -16])
      c.up = rotate([-g.roll * 0.89 * this.motionScale, 1, 0])
    }
    this.details?.(this.locations, g.t, this.route.world)
    this.fx?.frame(g, dt, this.mode === 0 && this.motion, rotate)
    this.vehicleLights(g.car, g)
    this.stripes[0].position = rotate([g.x - 4, 2.25, 1 + 1.15 * Math.sin(d * 0.057)])
    this.stripes[1].position = rotate([g.x + 4, 2.21, -1 + 1.05 * Math.sin(d * 0.053)])
    const nearest: number[] = []
    this.used.fill(0)
    for (let i = 0; i < g.rivals.length; i++) {
      const a = g.rivals[i],
        far = this.distant[i]
      const visible =
        a.z > -4 &&
        a.z < (opening >= 0 && opening < 0.38 ? 65 : 310) &&
        !(a.z < 0 && Math.abs(g.x - a.x) < 1.87 && a.speed >= g.speed)
      this.shadows[i].visible = visible && a.z < 77
      if (!visible) {
        if (far.visible) far.visible = false
        continue
      }
      if (this.shadows[i].visible) {
        const p = this.route.world(a.z, a.x)
        const floor = this.route.surface(a.z)
        this.shadows[i].position.set(p.x, floor.y, p.z)
        this.shadows[i].rotation.setEuler(floor.pitch, p.yaw + a.yaw, 0)
      }
      if (a.z <= (opening >= 0 ? 24 + 40 * Math.max(0, Math.min(1, (opening - 0.45) * 2)) : 64))
        nearest.push(i)
      else this.placeTraffic(far, a)
    }
    // Select the closest cars first. Additional copies use the matching
    // static mesh, including their individual livery and brake state.
    nearest.sort((i, j) => Math.abs(g.rivals[i].z) - Math.abs(g.rivals[j].z))
    for (const i of nearest) {
      const a = g.rivals[i],
        far = this.distant[i]
      const entry = this.nearPool[a.model][this.used[a.model]]
      if (entry) {
        this.used[a.model]++
        if (far.visible) far.visible = false
        this.placeTraffic(entry.object, a)
        far.parameters = entry.object.parameters
        entry.turn?.(g.travel + a.z, a.yaw, this.route(a.z + 2.7).yaw - this.route(a.z).yaw)
      } else this.placeTraffic(far, a)
    }
    for (const [model, entries] of this.nearPool.entries())
      for (let j = this.used[model]; j < entries.length; j++) {
        if (entries[j].object.visible) entries[j].object.visible = false
      }
    let lit = 0
    for (const i of nearest) {
      if (lit === this.chase.length) break
      const a = g.rivals[i],
        meta = g.cars[a.model],
        rear = meta.lamps?.rear ?? [0.63, 0.7, meta.length * 0.5]
      const p = this.route.world(a.z, a.x),
        yaw = p.yaw + a.yaw,
        c = Math.cos(yaw),
        s = Math.sin(yaw)
      const floor = this.route.surface(a.z)
      const offset = Math.max(meta.length * 0.55, rear[2] + 0.35)
      const falloff = Math.min(1, (64 - a.z) * 0.08)
      for (const side of [-1, 1]) {
        const light = this.chase[lit++],
          x = rear[0] * side
        light.position = [
          p.x + x * c + offset * s,
          floor.y + rear[1] - offset * Math.sin(floor.pitch),
          p.z + offset * c - x * s,
        ]
        light.intensity = [(1.12 + 3.35 * a.braking) * falloff, 0.012 * falloff, 0.019 * falloff]
      }
      const light = this.chase[lit++]
      light.position = [
        p.x - s * meta.length * 0.54,
        floor.y + (meta.lamps?.front[1] ?? 0.63) + meta.length * 0.54 * Math.sin(floor.pitch),
        p.z - c * meta.length * 0.54,
      ]
      light.direction = [-s, -0.117 + Math.sin(floor.pitch), -c]
      const power = falloff * beamGain
      light.intensity = [38 * power, 44 * power, 51 * power]
    }
    for (; lit < this.chase.length; lit++) this.chase[lit].intensity = [0, 0, 0]
  }
  private placeTraffic(o: SceneObject, a: Race['rivals'][number]) {
    if (!o.visible) o.visible = true
    o.parameters = vehicleParameters(a.paint, a.braking)
    const p = this.route.world(a.z, a.x)
    const floor = this.route.surface(a.z)
    o.position.set(p.x, floor.y, p.z)
    o.rotation.setEuler(floor.pitch, p.yaw + a.yaw, 0)
  }
  private vehicleLights(car: ModelInfo, g?: Race) {
    const nose = car.lamps?.front ?? [car.width * 0.355, 0.67, -car.length * 0.5]
    const rear = car.lamps?.rear ?? [car.width * 0.36, 0.7, car.length * 0.5]
    const { x: offset = 0, yaw = 0, roll = 0, pitch = 0 } = g ?? {}
    const classic = car.id === 'r34' || car.id === 'supra' || car.id === 'm3gtr'
    const { tangent: rotate } = this.route
    const aim = yaw + (g ? this.route(25).yaw * 0.52 : 0)
    const lamp = (x: number, y: number, z: number) =>
      rotate([offset + x + z * yaw, y + x * roll - z * pitch, z - x * yaw])
    const [px, , pz] = rotate([offset, 0, 0])
    const bearing = this.route.yaw + yaw
    for (const row of this.terrain) {
      const deck = row[0]
      if (!deck.visible) continue
      deck.parameters = [deck.parameters?.[0] ?? 0, px, pz, this.preset ? this.preset + 0.5 + bearing : 0]
    }
    for (let n = 0; n < 2; n++) {
      const side = 2 * n - 1,
        beam = this.head[n],
        wide = this.spill[n],
        brake = this.tail[n]
      const x = nose[0] * side,
        tailX = rear[0] * side
      beam.position = lamp(x, nose[1], Math.min(-car.length * 0.52, nose[2] - 0.11))
      // The right shoulder receives slightly more reach on this right-hand road.
      beam.direction = rotate(beamAim(side, aim, pitch, nose[1], false))
      const focus = g ? (classic ? 367 : 435) * beamGain : 46
      beam.intensity = [focus * (classic ? 0.94 : 0.78), focus * 0.92, focus]
      wide.position = beam.position
      wide.direction = rotate(beamAim(side, aim, pitch, nose[1], true))
      const spread = g ? 56 * beamGain : 24
      wide.intensity = [spread * (classic ? 0.94 : 0.78), spread * 0.92, spread]
      brake.position = lamp(tailX, rear[1], Math.max(rear[2] + 0.29, car.length * 0.536))
      brake.direction = rotate([yaw + 0.12 * side, -0.72 - pitch, 1])
      const red = 2.85 + this.braking * 10.7
      brake.intensity = [red, red * 0.008, red * 0.018]
      this.self[n].position = lamp(tailX, rear[1], rear[2] + 0.17)
      const bodySpill =
        car.id === 'juniper'
          ? 0
          : car.id === 'mercedes' || car.id === 'bmw' || car.id === '350z'
            ? 0.21
            : 0.67
      this.self[n].intensity = [bodySpill * (0.044 + 0.083 * this.braking), 0.00025, 0.0004]
      this.self[n + 2].position = lamp(x, nose[1], nose[2] - 0.16)
      this.self[n + 2].intensity = [0.018, 0.026, 0.038]
    }
  }
  get motionScale() {
    return this.motion ? 1 : 0
  }
}
