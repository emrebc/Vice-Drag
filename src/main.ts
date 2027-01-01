import { coatingTypes, validCoating } from './lacquer.ts'
import { Broadcast } from './broadcast.ts'
import { bodyPaints, neons, finishFor, type Finish } from './finish.ts'
import { showCards, showFinish, centerCard } from './garage.ts'
import { openingSeconds } from './opening.ts'
import '@fontsource/ibm-plex-mono/latin-ext-600.css'
import './style.css'
import { Race, tune, step, type Catalog } from './race.ts'
import { View } from './view'
import { el, glyphs, num, hud, notice, detailedGauges, setGauges } from './hud'
import { InputState } from './input'
import { setupFullscreen } from './fullscreen.ts'
import { Sound } from './audio'
import { runtime, collisionWorld } from './runtime'
import type { Settings } from 'raysynapse/save'
const broadcast = new Broadcast()
let impactTime = 0,
  newRecord = false
const sound = new Sound(),
  view = new View(),
  input = new InputState()
const overlay = el('#overlay'),
  panel = el('#panel'),
  go = el<HTMLButtonElement>('#go')
let fleet: Catalog,
  index = 0,
  game: Race,
  active: 'boot' | 'home' | 'garage' | 'race' | 'load' = 'boot',
  modal = '',
  playing = false,
  countdown = 0,
  acc = 0,
  last = 0
const finishes: Record<string, Finish> = {}
const coatings: Record<string, number> = {}
let opening = false
let showOpening = !matchMedia('(prefers-reduced-motion)').matches
let selection = 0
let best = 0
const key = 'vice-drag:v1'
let settings: Settings | undefined
try {
  settings = await (await runtime('save')).openSettings({ game: 'Vice Drag', studio: 'Vice Bay' })
} catch (e) {
  console.warn(e)
}
const save = () => {
  try {
    const record = JSON.stringify({
      best,
      index,
      finishes,
      coatings,
      showOpening,
      quality: view.quality,
      motion: view.motion,
      speedBlur: view.speedBlur,
      mode: view.mode,
      soundDefaults: 2,
      volume: sound.volume,
      song: sound.song,
      radio: sound.radio.volume,
      detailedGauges,
      muted: sound.muted,
    })
    if (settings) settings.set('profile', record)
    else localStorage.setItem(key, record)
  } catch {}
}
try {
  const data = JSON.parse(settings?.get('profile', '') || localStorage.getItem(key) || '{}')
  index = data.index ?? 0
  for (const [id, value] of Object.entries<Finish>(data.finishes ?? {}))
    if (/^[a-z0-9]+$/.test(id)) finishes[id] = finishFor(value)
  for (const [id, kind] of Object.entries(data.coatings ?? {}))
    if (/^[a-z0-9]+$/.test(id)) coatings[id] = validCoating(kind)
  best = data.best ?? 0
  showOpening = data.showOpening ?? showOpening
  view.mode = data.mode === 1 || data.mode === 2 ? 1 : 0
  view.quality = data.quality ?? (matchMedia('(pointer:coarse)').matches ? 'low' : 'high')
  view.motion = data.motion ?? !matchMedia('(prefers-reduced-motion)').matches
  view.speedBlur = data.speedBlur ?? !matchMedia('(prefers-reduced-motion)').matches
  // Upgrade only untouched legacy defaults, keeping explicit volume preferences.
  const fader = (value: unknown, old: number) =>
    typeof value !== 'number' || (!data.soundDefaults && value === old) ? 1 : Math.max(0, Math.min(1, value))
  sound.song = fader(data.song, 0.43)
  sound.radio.volume = fader(data.radio, 0.35)
  setGauges(data.detailedGauges ?? false)
  sound.volume = fader(data.volume, 0.65)
  sound.muted = data.muted ?? false
} catch {}
sound.radio.onTitle = (name) => {
  el('#nowPlaying').textContent = name.toLocaleUpperCase('en-US')
}
const music = sound.init().catch((e) => console.warn('Ses yüklenemedi', e))
const catalog = fetch('./cars/manifest.json').then(async (r) => {
  if (!r.ok) throw new Error('Garaj dosyası bulunamadı.')
  fleet = await r.json()
})
const unlock = () => {
  sound.unlock()
  sound.tone(520, 355, 0.095, 0.06)
}
function icon() {
  document.body.classList.toggle('silent', sound.muted || !sound.song)
  el('[data-action=sound] svg').dataset.i = sound.muted ? 'mute' : 'sound'
  glyphs()
}
icon()
el('#best').textContent = num(best)
const gameLayers = document.querySelectorAll<HTMLElement>('.page')
const utility = el('.utility')
const fullscreen = setupFullscreen(
  el<HTMLButtonElement>('[data-action=fullscreen]'),
  el('#screenMessage'),
  () => {
    if (playing) pause()
  },
)
function modalState(open: boolean) {
  const focused = document.activeElement
  if (!open && focused instanceof HTMLElement && panel.contains(focused)) focused.blur()
  for (const layer of gameLayers) layer.inert = open
  // The corner control stays reachable inside the active dialog's focus scope.
  const parent = open ? overlay : document.body
  if (utility.parentElement !== parent) parent.append(utility)
  overlay.hidden = !open
}
function finishOpening() {
  opening = false
  document.body.classList.remove('opening', 'pullback')
}
function screen(next: typeof active) {
  const retry = next === 'load' && active === 'race'
  impactTime = 0
  broadcast.reset()
  document.body.classList.remove('impact', 'scorecard')
  finishOpening()
  document.body.dataset.screen = active = next
  input.clear()
  modalState(false)
  modal = ''
  playing = false
  ;(document.activeElement as HTMLElement)?.blur()
  sound.transport(next !== 'race' && !retry, retry)
}
const button = (what: string, name: string, big = false) =>
  '<button class="' +
  (big ? 'primary' : '') +
  '" data-action="' +
  what +
  '"><strong>' +
  name +
  '</strong></button>'
function dialog(id: string, title: string, body: string, close = true) {
  modal = id
  modalState(true)
  panel.innerHTML =
    '<div class="row"><h2 id="dialog-title">' +
    title +
    '</h2>' +
    (close
      ? '<button class="circle" data-action="close" aria-label="Kapat"><svg data-i="close"></svg></button>'
      : '') +
    '</div>' +
    body
  glyphs()
  const first =
    panel.querySelector<HTMLElement>('button.primary') ?? panel.querySelector<HTMLElement>('button')
  first?.focus({ preventScroll: true })
  el('.dialog').scrollTop = 0
}
function problem(e: Error) {
  if (modal === 'error') return
  playing = false
  sound.silence()
  console.error(e)
  dialog('error', 'YÜKLENEMEDİ', '<p id="reason"></p>' + button('reload', 'YENİDEN DENE', true), false)
  el('#reason').textContent = e.message
}
function options() {
  dialog(
    'options',
    'AYARLAR',
    `
 <label>Görüntü kalitesi<select id="quality"><option value="high">Yüksek</option><option value="medium">Dengeli</option><option value="low">Performans</option></select></label>
 <label>Tam ekran<input type="checkbox" id="fullscreen"></label>
 <label>Kamera<select id="cam"><option value="0">Dış kamera</option><option value="1">Kaput kamerası</option></select></label>
 <label>Sürüş jeneriği<input type="checkbox" id="showOpening" ${showOpening ? 'checked' : ''}></label>
 <label>Ek göstergeler<input type="checkbox" id="gauges" ${detailedGauges ? 'checked' : ''}></label>
 <label>Motor ve efektler<input id="volume" type="range" min="0" max="100" value="${Math.round(sound.volume * 100)}"></label>
 <label>Menü müziği<input id="song" type="range" min="0" max="100" value="${Math.round(sound.song * 100)}"></label>
 <div class="radio">
   <div class="row"><b>VICE FM</b><input id="radioFile" type="file" hidden accept=".mp3,.ogg,.wav"><button id="skipStation" type="button">Sıradaki</button><button id="chooseStation" type="button">Şarkı seç</button><button id="clearStation" type="button">Varsayılana dön</button></div>
   <output id="trackTitle"></output>
   <label>Sürüş radyosu<input id="radioVolume" type="range" min="0" max="100" value="${Math.round(100 * sound.radio.volume)}"></label>
 </div>
 <label>Ses açık<input type="checkbox" id="audible" ${sound.muted ? '' : 'checked'}></label>
 <label>Hız bulanıklığı (deneysel)<input id="speedBlur" type="checkbox" ${view.speedBlur ? 'checked' : ''}></label>
 <label>Kamera sarsıntısı<input id="motion" type="checkbox" ${view.motion ? 'checked' : ''}></label>
 ` + button('close', 'TAMAM', true),
  )
  fullscreen.bind(el<HTMLInputElement>('#fullscreen'))
  const quality = el<HTMLSelectElement>('#quality'),
    cam = el<HTMLSelectElement>('#cam')
  quality.value = view.quality
  cam.value = String(view.mode)
  const picker = el<HTMLInputElement>('#radioFile'),
    choose = el<HTMLButtonElement>('#chooseStation'),
    clear = el<HTMLButtonElement>('#clearStation')
  const radio = sound.radio
  const refresh = () => {
    if (!picker.isConnected) return
    el('#trackTitle').textContent = radio.pending
      ? 'Parça hazırlanıyor…'
      : radio.message || radio.title || 'MP3, OGG veya WAV · Yalnız bu tarayıcıda saklanır.'
    el<HTMLButtonElement>('#skipStation').disabled = radio.pending
    el('#skipStation').hidden = radio.custom
    choose.disabled = radio.pending
    clear.hidden = !radio.custom
    clear.disabled = radio.pending
    choose.textContent = radio.custom ? 'Değiştir' : 'Şarkı seç'
  }
  el('#skipStation').onclick = () => radio.next()
  radio.onChange = refresh
  choose.onclick = () => picker.click()
  picker.onchange = async () => {
    const file = picker.files?.[0]
    picker.value = ''
    if (file) {
      await music
      await radio.select(file)
    }
  }
  clear.onclick = () => void radio.select(null)
  refresh()
  panel.oninput = (event) => {
    if (event.target === el('#fullscreen')) return
    showOpening = el<HTMLInputElement>('#showOpening').checked
    setGauges(el<HTMLInputElement>('#gauges').checked)
    radio.volume = el<HTMLInputElement>('#radioVolume').valueAsNumber / 100
    sound.volume = el<HTMLInputElement>('#volume').valueAsNumber / 100
    sound.song = el<HTMLInputElement>('#song').valueAsNumber / 100
    sound.muted = !el<HTMLInputElement>('#audible').checked
    sound.apply()
    icon()
    view.motion = el<HTMLInputElement>('#motion').checked
    view.speedBlur = el<HTMLInputElement>('#speedBlur').checked
    view.mode = +cam.value
    if (view.quality !== quality.value) {
      view.quality = quality.value as View['quality']
      if (view.r) {
        view.r.setQuality(view.quality)
        view.resize()
      }
    }
    save()
  }
}
function help() {
  dialog(
    'help',
    'NASIL OYNANIR?',
    `
 <p>Şerit değiştirirken araçları yakından geç. Bankette veya uzun süre düz giderek puan kazanamazsın. Sonraki aracı dört saniye içinde ters taraftan geçersen ek puan alırsın. Çarpınca seri biter. Üç araç teması sürüşü bitirir.</p>
 <p class="touch-help">Gazı basılı tutarken diğer parmağınla yön ver. Şimşek nitroyu açar. Kamera simgesiyle görüşü, ayarlardaki Sıradaki düğmesiyle şarkıyı değiştir.</p>
 <div class="row">Gaz ve fren <kbd>W / S &nbsp; ↑ / ↓</kbd></div>
 <div class="row">Direksiyon <kbd>A / D &nbsp; ← / →</kbd></div>
 <div class="row">Nitro <kbd>SHIFT</kbd></div>
 <div class="row">Dış kamera / Kaput <kbd>C</kbd></div>
 <div class="row">Vice FM · Sonraki parça <kbd>N</kbd></div>
 <div class="row">Duraklat <kbd>ESC / P</kbd></div>
 <div class="row">Tam ekrandan çık <kbd>ESC × 2</kbd></div>
 <p>Oyun kolunda sol çubukla yön ver, RT ile hızlan, LT ile frenle. A nitroyu açar.</p>` +
      button('close', 'ANLADIM', true),
  )
}
function pause() {
  if (active !== 'race' || !game.hp || modal === 'error') return
  playing = false
  input.clear()
  sound.silence()
  dialog(
    'pause',
    'DURAKLATILDI',
    button('close', 'DEVAM ET', true) +
      button('start', 'YENİDEN BAŞLAT') +
      button('options', 'AYARLAR') +
      button('garage', 'GARAJA DÖN') +
      button('home', 'ANA MENÜ'),
    false,
  )
}
function close() {
  panel.oninput = null
  if (modal === 'options' && active === 'race') {
    pause()
    return
  }
  if (!modal || modal === 'over' || modal === 'error') return
  modal = ''
  modalState(false)
  if (active === 'race') {
    last = performance.now()
    playing = true
    view.r.camera.cut()
  }
}
function record() {
  if (game && game.score > best) {
    best = game.score
    save()
    el('#best').textContent = num(best)
  }
}
function over() {
  playing = false
  input.clear()
  broadcast.reset()
  sound.finish()
  newRecord = game.score > best
  record()
  impactTime = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0.4 : 1.85
  document.body.classList.add('impact')
}
function results(skip = false) {
  if (!impactTime) return
  if (skip) sound.stopSting()
  impactTime = 0
  document.body.classList.remove('impact')
  document.body.classList.add('scorecard')
  const rows = [
    ['Skor', num(game.score)],
    ['Mesafe', (game.dist / 1000).toFixed(2).replace('.', ',') + ' km'],
    ['Makas', game.cuts],
    ['En uzun seri', '×' + game.peak],
    ['En yüksek hız', Math.round(game.maxSpeed) + ' km/h'],
  ]
  dialog(
    'over',
    newRecord ? 'YENİ REKOR' : 'SÜRÜŞ BİTTİ',
    rows.map(([k, v]) => '<div class="row dataRow">' + k + '<kbd>' + v + '</kbd></div>').join('') +
      button('start', 'TEKRAR GAZLA', true) +
      button('garage', 'ARAÇ DEĞİŞTİR') +
      button('home', 'ANA MENÜ'),
    false,
  )
}
el('#coatTypes').innerHTML = coatingTypes
  .map(
    (name, id) => `<button data-action="coating" data-id="${id}">${name.toLocaleUpperCase('tr-TR')}</button>`,
  )
  .join('')
function applyCoating() {
  const kind = coatings[fleet.players[index].id] ?? 0
  view.coating(kind)
  for (const b of el('#coatTypes').querySelectorAll('button'))
    b.setAttribute('aria-pressed', String(Number(b.dataset.id) === kind))
}
function customize(kind?: keyof Finish, id = 0) {
  const car = fleet.players[index]
  const styles = finishFor(finishes[car.id])
  if (kind) {
    styles[kind] = id
    finishes[car.id] = styles
    save()
  }
  showFinish(car, styles)
  view.appearance(bodyPaints[styles.paint][1], neons[styles.neon][1])
}
async function choose(n: number) {
  const turn = ++selection
  index = (n + fleet.players.length) % fleet.players.length
  save()
  view.angle = 0
  const car = tune(fleet.players[index])
  const [brand, ...tail] = car.name.split(' ')
  el('#brand').textContent = brand.toUpperCase()
  el('#name').textContent = tail.join(' ').toUpperCase()
  el('#engine').textContent = car.engine
  el('#carIndex').textContent = String(index + 1).padStart(2, '0') + ' / ' + fleet.players.length
  el('#data').innerHTML = [
    ['SON HIZ', car.top + ' KM/H', car.top / 3.6],
    ['0–100 KM/H', car.launch.toFixed(2).replace('.', ',') + ' SN', 118 - car.launch * 11],
    ['YOL TUTUŞ', Math.round(car.grip * 87) + '/100', car.grip * 87],
  ]
    .map(
      ([k, v, w]) =>
        '<div class="stat"><div>' +
        k +
        '<b>' +
        v +
        '</b></div><div class="line"><i style="width:' +
        w +
        '%"></i></div></div>',
    )
    .join('')
  showCards(fleet.players, index)
  go.disabled = true
  await view.select(car)
  if (turn !== selection || active !== 'garage') return
  customize()
  applyCoating()
  view.garage()
  view.pose(0)
  go.disabled = false
}
async function garage() {
  record()
  screen('garage')
  await choose(index)
}
const progress = (p: number, name: string) => {
  el('#step').textContent = name
  el('#percent').textContent = Math.floor(p) + '%'
  el('.progress i').style.width = p + '%'
}
async function boot() {
  progress(2, 'Görüntü sistemi')
  await Promise.all([catalog, view.init(el('#scene'), problem), input.init(el('#scene'))])
  if (!fleet.players[index]) index = 0
  progress(7, 'Garaj hazırlanıyor')
  await Promise.all([view.stage(), view.preloadFleet(fleet, progress)])
  progress(96, 'Garaj ışıkları')
  await view.select(fleet.players[index])
  applyCoating()
  view.garage()
  view.pose(0)
  view.r.render(1 / 60)
  await new Promise(requestAnimationFrame)
  view.r.render(1 / 60)
  if (modal === 'error') return
  progress(100, 'Hazır')
  screen('home')
}
async function start() {
  if (active === 'load' || (active === 'garage' && go.disabled)) return
  const cinematic = active === 'garage' && showOpening
  record()
  screen('load')
  progress(7, 'Araç hazırlanıyor')
  const since = performance.now()
  game = new Race(tune(fleet.players[index]), fleet.traffic, crypto.getRandomValues(new Uint32Array(1))[0])
  game.rollingStart()
  game.onEvent = (e, n, s, passed) => {
    if (passed) sound.pass(s, passed.minGap, game.speed - passed.speed)
    sound.effect(e, n, s)
    view.fx?.event(game, e, s, n, view.route.tangent)
    notice(e, n)
  }
  await Promise.all([
    view.road(game, progress),
    collisionWorld(game),
    music.then(() => sound.prepare(game.car)),
  ])
  progress(92, 'Farlar ve gölgeler')
  const frameTimes: number[] = []
  let at = 0
  const frames = view.quality === 'high' && view.pixels > 940000 ? 14 : 6
  for (let i = 0; i < frames; i++) {
    const now = await new Promise<number>(requestAnimationFrame)
    if (i >= 5) frameTimes.push(now - at)
    at = now
    view.play(game, 0.016, 0, cinematic ? 0.67 : -1)
    view.r.render(0.016)
  }
  if (frames > 6) {
    frameTimes.sort((a, b) => a - b)
    const retained = frameTimes.slice(1, -1)
    const before = view.pixels
    view.fitRoad(retained.reduce((a, b) => a + b, 0) / retained.length)
    if (cinematic || view.pixels !== before)
      for (let i = 0; i < 4; i++) {
        if (!i) view.r.camera.cut()
        await new Promise(requestAnimationFrame)
        view.play(game, 0.016, 0, cinematic ? 0 : -1)
        view.r.render(0.016)
      }
  }
  progress(100, 'Hazır')
  await new Promise((resolve) => setTimeout(resolve, Math.max(290, 1480 - performance.now() + since)))
  if (modal === 'error') return
  screen('race')
  sound.start(game.car)
  acc = 0
  opening = cinematic
  document.body.classList.toggle('opening', opening)
  el('#billing').textContent = game.car.name.toUpperCase()
  count.textContent = opening ? '' : '3'
  countdown = opening ? openingSeconds : 2.25
  last = performance.now()
  playing = true
  if (document.hidden) pause()
}
async function action(a: string, id = 0) {
  panel.oninput = null
  if (a === 'reload') {
    location.reload()
    return
  }
  if (active === 'boot') return
  if (a !== 'sound') unlock()
  switch (a) {
    case 'results':
      results(true)
      return
    case 'retry':
      if (impactTime) return start()
      return
    case 'garage':
      return garage()
    case 'coating':
      if (active === 'garage' && !go.disabled) {
        coatings[fleet.players[index].id] = validCoating(id)
        applyCoating()
        save()
      }
      break
    case 'paint':
    case 'neon':
      if (active === 'garage' && !go.disabled) customize(a, id)
      break
    case 'skip':
      if (opening && playing) {
        finishOpening()
        input.clear()
        countdown = 0
        count.textContent = 'GAZLA'
        view.r.camera.cut()
      }
      break
    case 'start':
      return start()
    case 'choose':
      return choose(id)
    case 'prev':
      return choose(index - 1)
    case 'next':
      return choose(index + 1)
    case 'home':
      selection++
      record()
      screen('home')
      break
    case 'help':
      help()
      break
    case 'options':
      options()
      break
    case 'close':
      close()
      break
    case 'pause':
      pause()
      break
    case 'camera':
      camera()
      break
    case 'sound':
      sound.muted = !sound.muted
      sound.unlock()
      save()
      icon()
      break
  }
}
function camera() {
  view.mode = 1 - view.mode
  view.r.camera.cut()
  save()
}
function doIt(a: string, id = 0) {
  void action(a, id).catch(problem)
}
document.onclick = (e) => {
  const b = (e.target as Element).closest('button')
  if (b?.dataset.action && (!modal || panel.contains(b))) {
    b.blur()
    doIt(b.dataset.action, Number(b.dataset.id))
  }
}
window.addEventListener('keydown', (e) => {
  if (fullscreen.consume(e) || e.metaKey || e.ctrlKey || e.altKey) return
  if (impactTime) {
    if (e.repeat) return
    if (e.code === 'Escape') doIt('results')
    else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault()
      doIt('retry')
    }
    return
  }
  if (modal === 'over' && e.code === 'Escape') {
    sound.stopSting()
    return
  }
  if (e.code === 'Escape') {
    if (!e.repeat) doIt(modal ? 'close' : active === 'race' ? 'pause' : active === 'garage' ? 'home' : '')
    return
  }
  if (modal) {
    if (e.code === 'KeyP' && modal === 'pause' && !e.repeat) doIt('close')
    if (e.code === 'Tab') {
      const items = Array.from(
        overlay.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled'),
      ).filter((item) => item.getClientRects().length)
      if (items.length) {
        const edge = e.shiftKey ? items[0] : items[items.length - 1]
        if (document.activeElement === edge || !overlay.contains(document.activeElement)) {
          e.preventDefault()
          items[e.shiftKey ? items.length - 1 : 0].focus()
        }
      }
    }
    return
  }
  if (e.target instanceof HTMLButtonElement && ['Enter', 'Space'].includes(e.code)) return
  if (['Space', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault()
  if (e.repeat) return
  if (active === 'home' && e.code === 'Enter') doIt('garage')
  if (active === 'garage') {
    if (['ArrowLeft', 'KeyA'].includes(e.code)) doIt('prev')
    if (['ArrowRight', 'KeyD'].includes(e.code)) doIt('next')
    if (e.code === 'Enter' && !go.disabled) doIt('start')
  }
  if (active === 'race') {
    if (opening && ['Space', 'Enter'].includes(e.code)) doIt('skip')
    if (e.code === 'KeyP') doIt('pause')
    if (e.code === 'KeyC') camera()
  }
  if (e.code === 'KeyN') sound.radio.next()
  if (e.code === 'KeyM') doIt('sound')
})
const spin = el('#spin')
let prevX = 0
spin.onpointerdown = (e) => {
  prevX = e.clientX
  spin.setPointerCapture(e.pointerId)
}
spin.onpointermove = (e) => {
  if (spin.hasPointerCapture(e.pointerId)) {
    view.angle -= (e.clientX - prevX) * 0.009
    prevX = e.clientX
  }
}
window.onresize = () => {
  view.resize()
  if (active === 'garage') centerCard()
}
window.onblur = () => {
  input.clear()
  if (playing) pause()
}
document.onvisibilitychange = () => {
  if (document.hidden && playing) pause()
  sound.visibility()
}
window.addEventListener('pagehide', record)
const count = el('#count')
function frame(now: number) {
  try {
    const delta = Math.min(0.1, Math.max(0, (now - last) / 1000))
    sound.frame(delta)
    if (active === 'home') document.body.classList.toggle('audioBlocked', sound.menuBlocked)
    if (impactTime > 0 && !document.hidden) {
      if (impactTime <= delta) results()
      else impactTime -= delta
    }
    if (active === 'garage' && !go.disabled && !modal) {
      view.pose(now * 0.001)
      view.r.render(Math.min(0.05, (now - last) / 1000))
    }
    if (active === 'race' && playing) {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)),
        u = input.sample()
      if (countdown > 0) {
        const before = Math.ceil(countdown / 0.75)
        countdown -= dt
        if (opening) {
          if (countdown < 1.5) document.body.classList.add('pullback')
          if (countdown <= 0) {
            finishOpening()
            if (view.mode === 1) view.r.camera.cut()
          }
        }
        if (countdown <= 2.25 && Math.ceil(countdown / 0.75) !== before)
          sound.tone(countdown > 0 ? 480 : 990, countdown > 0 ? 480 : 990, 0.16)
        count.textContent =
          countdown > 2.25 ? '' : countdown > 0 ? String(Math.ceil(countdown / 0.75)) : 'GAZLA'
        acc += dt
        while (acc >= step) {
          game.pace()
          acc -= step
        }
      } else {
        if (game.t > 0.62) count.textContent = ''
        acc += dt
        while (acc >= step) {
          game.tick(u)
          acc -= step
        }
      }
      view.play(game, dt, acc, opening ? 1 - countdown / openingSeconds : -1)
      view.r.render(dt)
      sound.update(game, view.r.camera, view.route)
      hud(game)
      if (game.t > 0) broadcast.update(sound, dt)
      if (!game.hp) over()
    }
  } catch (e) {
    problem(e as Error)
  }
  last = now
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
void boot().catch(problem)
if (import.meta.env.DEV && location.search.includes('qa'))
  Object.assign(window, {
    vd: {
      view,
      get game() {
        return game
      },
      input,
      get playing() {
        return playing
      },
      sound,
    },
  })
