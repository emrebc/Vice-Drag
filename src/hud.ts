import { instruments } from './instruments'
import { nitro } from './nitro'
import type { Race, EventKind } from './race.ts'
import { areas, sector } from './view'
export const el = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!
const icons: Record<string, string> = {
  flag: 'M4 21V3M4 4C10 0 13 8 21 4V15C14 19 10 11 4 15M9 3v11m6-9v11M4 9c6-4 9 4 17 0',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  pad: 'M8 6h8c4 0 5 4 6 10 .5 4-3 5-5 2l-2-2H9l-2 2c-2 3-6 2-5-2C3 10 4 6 8 6M6 11h4M8 9v4m7-1h.1m2-2h.1',
  sound: 'M11 4 6 9H3v6h3l5 5z M15 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M11 4 6 9H3v6h3l5 5z M16 9l6 6m0-6-6 6',
  full: 'M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5',
  cup: 'M7 3h10v6q0 6-5 6t-5-6zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v5M7 21h10',
  back: 'M20 12H4m7-7-7 7 7 7',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0a4 4 0 1 1 8 0',
  pause: 'M9 5v14M15 5v14',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  close: 'M6 6l12 12M18 6 6 18',
}
export function glyphs() {
  document.querySelectorAll<SVGSVGElement>('svg[data-i]').forEach((v) => {
    v.setAttribute('viewBox', '0 0 24 24')
    v.innerHTML = '<path d="' + icons[v.dataset.i!] + '"/>'
  })
}
export const num = (n: number) => n.toLocaleString('tr-TR')
const meter = el<HTMLCanvasElement>('#dial').getContext('2d')!
export let detailedGauges = false
export function setGauges(value: boolean) {
  detailedGauges = value
}
const label = el('#toast'),
  flash = el('#flash')
let lastGain = 0
export function notice(kind: EventKind, n: number) {
  if (!['pass', 'weave', 'close', 'impact', 'wall'].includes(kind)) return
  const hit = kind === 'wall' || kind === 'impact'
  lastGain = hit ? 0 : n
  label.classList.toggle('alarm', hit)
  el('#toast b').textContent = hit ? '' : '+' + num(n)
  el('#toast strong').textContent = hit
    ? kind === 'wall'
      ? 'BARİYER'
      : 'TEMAS'
    : kind === 'weave'
      ? 'TERS MAKAS'
      : kind === 'close'
        ? 'KIL PAYI'
        : 'MAKAS'
  for (const a of label.getAnimations()) a.cancel()
  label.animate(
    [
      { opacity: 0, transform: 'translateY(5px)' },
      { opacity: 1, offset: 0.09 },
      { opacity: 1, offset: 0.65 },
      { opacity: 0, transform: 'translateY(-7px)' },
    ],
    { duration: 1050 },
  )
  if (hit) flash.animate([{ opacity: 1 }, { opacity: 0 }], 520)
}
const set = (s: string, v: string) => {
  const element = el(s)
  if (element.textContent !== v) element.textContent = v
}
const two = (n: number) => String(n).padStart(2, '0')
export function hud(r: Race) {
  nitro(r, el<HTMLCanvasElement>('#nitro'))
  const speed = Math.round(r.speed * 3.6),
    cs = Math.floor(100 * r.t)
  set('#speed', String(speed).padStart(3, '0'))
  set('#gear', r.car.cylinders ? String(r.gear) : 'D')
  set('#reserve', Math.floor(r.boost) + '%')
  set('#elapsed', two(Math.floor(cs / 6000)) + ':' + two(Math.floor(cs / 100) % 60) + '.' + two(cs % 100))
  set('#score', num(r.score))
  set('#combo', Math.max(r.combo, 1) + 'X')
  set(
    '#status strong',
    r.boosting ? 'NİTRO' : r.combo > 1 ? 'MAKAS SERİSİ' : speed >= 150 ? 'YÜKSEK HIZ' : 'SERBEST SÜRÜŞ',
  )
  set('#earned span', num(r.combo ? lastGain : 0))
  el('#timer').style.strokeDashoffset = String(r.combo ? 100 - 25 * r.remaining : 0)
  set('#district', areas[sector(r.travel)])
  set('#distance span', (r.dist / 1000).toFixed(2) + ' km')
  if (el('#hp').dataset.state !== String(r.hp)) {
    el('#hp').dataset.state = String(r.hp)
    set('#hp', r.hp + '/3')
  }
  instruments(meter, r, detailedGauges)
}
