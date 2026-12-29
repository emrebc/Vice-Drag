import { bodyPaints, neons, type Finish } from './finish.ts'
import type { ModelInfo } from './race.ts'
const strip = document.querySelector<HTMLElement>('#dots')!
const paintRow = document.querySelector<HTMLElement>('#paintOptions')!
const neonRow = document.querySelector<HTMLElement>('#neonOptions')!
const label = document.querySelector<HTMLElement>('#paintName')!
const swatches = (kind: string, palette: ReadonlyArray<readonly [string, string]>, parent: HTMLElement) => {
  for (const [i, [name, color]] of palette.entries()) {
    const b = document.createElement('button')
    b.dataset.action = kind
    b.dataset.id = String(i)
    b.title = name
    b.setAttribute('aria-label', (kind === 'paint' ? 'Boya ' : 'Alt neon ') + name)
    b.style.setProperty('--chip', color || 'var(--factory)')
    if (!i && kind === 'neon') b.textContent = 'KAPALI'
    parent.append(b)
  }
}
swatches('paint', bodyPaints, paintRow)
swatches('neon', neons, neonRow)
export function showFinish(car: ModelInfo, finish: Finish) {
  paintRow.style.setProperty('--factory', car.paint)
  label.textContent = bodyPaints[finish.paint][0].toLocaleUpperCase('tr-TR')
  for (const [row, id] of [
    [paintRow, finish.paint],
    [neonRow, finish.neon],
  ] as const)
    for (const [i, b] of Array.from(row.children).entries()) b.setAttribute('aria-pressed', String(i === id))
}
export function showCards(players: ModelInfo[], chosen: number) {
  if (!strip.children.length) {
    for (const [i, car] of players.entries()) {
      const b = document.createElement('button')
      const [make, ...model] = car.name.split(' ')
      const brand = make.toLowerCase().split('-')[0]
      const img = document.createElement('img')
      img.alt = ''
      img.draggable = false
      img.src = './brands/' + brand + (brand === 'grotti' ? '.png' : '.svg')
      const caption = document.createElement('span'),
        strong = document.createElement('strong')
      strong.textContent = make.toUpperCase()
      caption.append(strong, model.join(' '))
      b.append(img, caption)
      b.title = car.name
      b.setAttribute('aria-label', car.name)
      b.dataset.id = String(i)
      b.dataset.action = 'choose'
      strip.append(b)
    }
  }
  for (const [i, b] of Array.from(strip.children).entries()) {
    b.classList.toggle('active', i === chosen)
    b.setAttribute('aria-pressed', String(i === chosen))
  }
  centerCard()
}
export function centerCard() {
  const card = strip.querySelector<HTMLElement>('.active')
  if (card) strip.scrollLeft = card.offsetLeft + (card.offsetWidth - strip.clientWidth) / 2
}
strip.addEventListener(
  'wheel',
  (e) => {
    if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
    e.preventDefault()
    strip.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 24 : 1)
  },
  { passive: false },
)
