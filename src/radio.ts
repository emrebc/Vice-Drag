import type { Group, Sounds, Voice } from 'raysynapse/sound'
import type { Race } from './race.ts'

import { playlist, shuffleStation } from './playlist.ts'
// Only user-selected overrides go into this browser's IndexedDB.
async function localStation(file?: File | null): Promise<File | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('vice-drag-radio', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('station')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => resolve(open.result)
  })
  try {
    return await new Promise<File | undefined>((resolve, reject) => {
      const tx = db.transaction('station', file === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('station')
      const request = file === undefined ? store.get(1) : file ? store.put(file, 1) : store.delete(1)
      tx.oncomplete = () => resolve(file === undefined ? request.result : undefined)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export class Radio {
  private bus?: Sounds
  private group?: Group
  private voice: Voice | null = null
  private paused = false
  private gain = -1
  private slot = ''
  private request = 0
  private queue = shuffleStation()
  private cache = new Map<number, Promise<boolean>>()
  volume = 1
  name = ''
  custom = false
  title = ''
  message = ''
  pending = false
  onTitle?: (name: string) => void
  onChange?: () => void
  async init(bus: Sounds, master: Group) {
    this.bus = bus
    // The default parent is effects. Sound.silence stops that branch on ESC.
    // Keep one paused voice under master so only changing station replaces it.
    const group = (this.group = bus.group('Vice FM', master))
    bus.level(group, -12.5)
    bus.hold(group, 0.4)
    const saved = await localStation().catch(() => undefined)
    if (this.request) return
    await this.select(saved ?? null, false)
    // An unreadable old file shouldn't silence the bundled station.
    if (saved && !this.slot && this.request === 1) await this.select(null, false)
  }
  // Only the current track must be ready. Prepare the next one during
  // playback. A custom selection stays in its own slot and retains priority.
  private prepare(index: number) {
    let job = this.cache.get(index)
    if (!job) {
      const bus = this.bus!,
        key = 'fm' + (index + 1)
      job = (async () => {
        try {
          let stage = (await bus.load(key, './radio/' + playlist[index].file)).stage
          while (stage === 'loading') {
            await new Promise(requestAnimationFrame)
            stage = bus.info(key).stage
          }
          if (stage === 'ready') return true
        } catch {
          /* a missing track should not silence the next song */
        }
        bus.unload(key)
        this.cache.delete(index)
        return false
      })()
      this.cache.set(index, job)
    }
    return job
  }
  next() {
    if (!this.pending && !this.custom && this.bus) void this.select(null, false)
  }
  async select(file: File | null, save = true) {
    const id = ++this.request
    const bus = this.bus
    if (!bus) {
      this.message = 'Ses sistemi hazır değil.'
      this.onChange?.()
      return
    }
    this.pending = true
    this.message = ''
    this.onChange?.()
    try {
      if (file && (!/\.(wav|mp3|ogg)$/i.test(file.name) || !file.size || file.size > 96 * 1024 * 1024)) {
        throw Error()
      }
      let key: string, name: string, title: string
      if (file) {
        key = 'fm-user-' + id
        let stage = (await bus.load(key, file)).stage
        while (stage === 'loading' && this.request === id) {
          await new Promise(requestAnimationFrame)
          stage = bus.info(key).stage
        }
        if (this.request !== id || stage !== 'ready') {
          bus.unload(key)
          if (this.request !== id) return
          throw Error()
        }
        title = name = file.name
      } else {
        let index = -1
        for (let i = 0; i < playlist.length; i++) {
          const candidate = this.queue[0]
          const ready = await this.prepare(candidate)
          if (id !== this.request) return
          this.queue.shift()
          if (!this.queue.length) this.queue = shuffleStation(candidate)
          if (ready) {
            index = candidate
            break
          }
        }
        if (index < 0) throw Error()
        key = 'fm' + (index + 1)
        name = playlist[index].name
        title = name + ' · ' + playlist[index].file
        const next = this.queue[0]
        // A decoded three-minute stereo track takes much more memory than its
        // MP3. Keep the fading voice, the current song and one prefetched song.
        for (const old of this.cache.keys()) {
          const previous = 'fm' + (old + 1)
          if (old === next || old === index || previous === this.slot) continue
          bus.unload(previous)
          this.cache.delete(old)
        }
        void this.prepare(next)
      }
      if (this.voice) bus.stop(this.voice, 0.04)
      if (this.custom && this.slot) bus.unload(this.slot)
      this.voice = null
      this.slot = key
      this.custom = !!file
      this.title = title
      this.name = name
      this.onTitle?.(name)
      if (save)
        await localStation(file).catch(() => {
          this.message = file ? 'Yalnızca bu oturumda çalar.' : 'Tarayıcı kaydı silinemedi.'
        })
    } catch {
      if (id === this.request)
        this.message = file
          ? 'Dosya açılamadı. MP3, OGG veya WAV seç (en fazla 96 MB).'
          : 'Vice FM parçası yüklenemedi.'
    } finally {
      if (id === this.request) {
        this.pending = false
        this.onChange?.()
      }
    }
  }
  pause() {
    if (this.bus && this.group && this.voice && !this.paused) {
      this.bus.pause(this.group)
      this.paused = true
    }
  }
  get onAir() {
    return !!this.voice && !this.paused && !!this.bus?.playing(this.voice)
  }
  cruise(level = this.volume) {
    this.mix(level * 0.65 * (this.custom ? 0.54 : 0.98))
  }
  update(g: Race) {
    // Reduce the radio under full load and again under nitrous. Keep the
    // same playhead through mute, pauses, a restart or changing cars.
    const level = this.custom ? 0.54 - 0.22 * g.gas : 0.98 - 0.19 * g.gas
    // The effects and radio faders are independent. Reserve headroom for engine transients.
    const gain = this.volume * 0.65 * level * (g.boosting ? 0.72 : 1)
    this.mix(gain)
  }
  private mix(gain: number) {
    const b = this.bus,
      group = this.group
    if (!this.slot || !group || !b || document.hidden || gain === 0) {
      this.pause()
      return
    }
    if (this.paused) {
      b.resume(group)
      this.paused = false
    }
    if (Math.abs(this.gain - gain) > 0.001) {
      b.volume(group, gain, this.gain < 0 ? 0 : gain < this.gain ? 0.095 : 0.36)
      this.gain = gain
    }
    if (this.voice && !b.playing(this.voice)) {
      this.voice = null
      if (!this.custom) this.next()
    }
    if (!this.voice && !this.pending) {
      this.voice = b.play(this.slot, {
        group,
        volume: 10 ** (2 / 20),
        loop: this.custom,
        treble: 12500,
        fade: 0.45,
        priority: 'high',
      })
    }
  }
}
