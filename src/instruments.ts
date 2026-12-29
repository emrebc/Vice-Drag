// Logical dimensions follow the 1280 × 720 gameplay capture. The dial face
// is cached at three times its display resolution. Only needles and readouts move.
import type { Race } from './race.ts'
type Pen = CanvasRenderingContext2D
const rad = Math.PI / 180
const cyan = '#a2f0ff'
const masks = [0x77, 0x24, 0x5d, 0x6d, 0x2e, 0x6b, 0x7b, 0x25, 0x7f, 0x6f]
function digit(c: Pen, n: number, x: number, y: number, w: number, h: number, lit: string, dim: string) {
  c.save()
  c.translate(x, y)
  const half = h / 2
  for (let k = 0; k < 7; k++) {
    const horizontal = k === 0 || k === 3 || k === 6
    const length = horizontal ? w : half
    const t = w * 0.092
    c.save()
    c.translate(k === 2 || k === 5 ? w : 0, k === 6 ? h : k > 2 ? half : 0)
    if (!horizontal) c.rotate(Math.PI / 2)
    c.fillStyle = masks[n] & (1 << k) ? lit : dim
    c.beginPath()
    c.moveTo(0.4, 0)
    c.lineTo(t + 0.25, -t)
    c.lineTo(length - t - 0.25, -t)
    c.lineTo(length - 0.4, 0)
    c.lineTo(length - t - 0.25, t)
    c.lineTo(t + 0.25, t)
    c.closePath()
    c.fill()
    c.restore()
  }
  c.restore()
}
// Squared, extended numerals on the mechanical face, separate from the LCD.
const glyphs = [
  'M2 0H8Q10 0 10 2V6Q10 8 8 8H2Q0 8 0 6V2Q0 0 2 0Z',
  'M3 2L6 0V8',
  'M0 1Q0 0 2 0H8Q10 0 10 2T8 4H2Q0 4 0 6V8H10',
  'M0 0H8Q10 0 10 2T8 4H4M8 4Q10 4 10 6T8 8H0',
  'M8 8V0H6L0 5V6H10',
  'M10 0H0V4H8Q10 4 10 6T8 8H0',
  'M9 0H2Q0 0 0 2V6Q0 8 2 8H8Q10 8 10 6Q10 4 8 4H0',
  'M0 0H10L4 8',
  'M2 4Q0 4 0 2T2 0H8Q10 0 10 2T8 4H2Q0 4 0 6T2 8H8Q10 8 10 6T8 4',
  'M1 8H8Q10 8 10 6V2Q10 0 8 0H2Q0 0 0 2T2 4H10',
].map((d) => new Path2D(d))
function glow(c: Pen, color: string, blur: number) {
  c.shadowColor = color
  c.shadowBlur = blur * 3
}
function arc(c: Pen, x: number, y: number, r: number, a: number, b: number, w: number, color: string) {
  c.lineWidth = w
  c.strokeStyle = color
  c.beginPath()
  c.arc(x, y, r, a * rad, b * rad)
  c.stroke()
}
function label(c: Pen, s: string, x: number, y: number, size: number, wide = 1.22) {
  c.save()
  c.translate(x, y)
  c.scale(wide, 1)
  c.textAlign = 'center'
  c.font = '900 ' + size + 'px Arial, sans-serif'
  c.fillText(s, 0, 0)
  c.restore()
}
function pointer(c: Pen, x: number, y: number, a: number, length: number, w: number) {
  c.save()
  c.translate(x, y)
  c.rotate(rad * a)
  const hub = w * 1.88
  // Recessed pivot and the soft reflection of the needle on its bezel.
  const spill = c.createRadialGradient(0, 0, 0, 0, 0, 2.3 * hub)
  spill.addColorStop(0, '#100e19ee')
  spill.addColorStop(0.38, '#160813f2')
  spill.addColorStop(0.46, '#ff243973')
  spill.addColorStop(0.6, '#ff133239')
  spill.addColorStop(1, '#ff102500')
  c.fillStyle = spill
  c.fillRect(-hub * 2.3, -hub * 2.3, hub * 4.6, hub * 4.6)
  const paint = c.createLinearGradient(-3 * w, 0, length, 0)
  paint.addColorStop(0, '#ef1237')
  paint.addColorStop(0.32, '#ff6039')
  paint.addColorStop(0.6, '#ff3147')
  paint.addColorStop(1, '#ff1449')
  glow(c, '#ff1031', w * 1.65)
  c.fillStyle = paint
  c.beginPath()
  c.moveTo(-w * 2.56, -w * 0.48)
  c.lineTo(length, -w * 0.17)
  c.lineTo(length, w * 0.17)
  c.lineTo(-w * 2.56, w * 0.48)
  c.fill()
  glow(c, '#ff4047', w * 0.66)
  c.fillStyle = '#ffd9a4'
  c.fillRect(-w * 2, -w * 0.16, length + w * 1.65, w * 0.32)
  c.restore()
}
const X = 207,
  Y = 101
function face(extra: boolean, limit: number) {
  const layer = document.createElement('canvas')
  layer.width = 960
  layer.height = 630
  const c = layer.getContext('2d')!
  c.scale(3, 3)
  c.save()
  // Keep the transparent backing separate, so only the markings cast light.
  const plate = document.createElement('canvas')
  plate.width = layer.width
  plate.height = layer.height
  const glassPen = plate.getContext('2d')!
  glassPen.save()
  glassPen.scale(3, 3)
  const shade = glassPen.createRadialGradient(X, Y, 8, X, Y, 108)
  shade.addColorStop(0, '#000b1299')
  shade.addColorStop(0.42, '#0013216a')
  shade.addColorStop(0.64, '#12467750')
  shade.addColorStop(0.8, '#1462a030')
  shade.addColorStop(1, '#041c2d00')
  glassPen.fillStyle = shade
  glassPen.fillRect(X - 108, Y - 108, 216, 216)
  const ice = extra ? '#65f6f6' : cyan
  const max = limit > 10000 ? 20 : 10
  arc(c, X, Y, 88, 150 + (240 * limit) / (1000 * max), 390, 8, extra ? '#c4303459' : '#f7414a22')
  glow(c, extra ? '#23ffe9' : '#218eff', 6.9)
  for (let i = 0; i <= 20; i++) {
    const a = (150 + 12 * i) * rad
    c.save()
    c.translate(X, Y)
    c.rotate(a)
    c.fillStyle = i % 2 ? ice : extra ? ice : '#ccf7ff'
    c.fillRect(i % 2 ? 84 : 78, i % 2 ? -0.68 : -1.23, i % 2 ? 9 : 15, i % 2 ? 1.36 : 2.46)
    c.restore()
    if (i % 2 === 0) {
      const digits = String((i * max) / 20)
      c.save()
      c.translate(X + 67 * Math.cos(a), Y + 67 * Math.sin(a))
      c.scale(digits.length > 1 ? 0.81 : 1, 0.99)
      c.translate(digits.length > 1 ? -11.5 : -5, -4)
      c.lineWidth = 2.3
      c.strokeStyle = ice
      c.lineJoin = 'round'
      c.lineCap = 'round'
      for (const d of digits) {
        c.stroke(glyphs[+d])
        c.translate(13, 0)
      }
      c.restore()
    }
  }
  c.fillStyle = ice
  label(c, 'RPM', X, 63, 8.7, 1.31)
  label(c, 'X1000', X, 70, 6.7, 1.3)
  label(c, 'km/h', X, 151, 9.4, 1.36)
  c.restore()
  const glass = c.createLinearGradient(165, 0, 249, 0)
  glass.addColorStop(0, '#d4faff')
  glass.addColorStop(0.135, '#86d0ff')
  glass.addColorStop(0.5, '#4b9ddc')
  glass.addColorStop(0.87, '#86d0ff')
  glass.addColorStop(1, '#dafaff')
  c.save()
  glow(c, '#218df6', 7)
  c.beginPath()
  c.roundRect(165, 156, 84, 34, 3.1)
  c.fillStyle = extra ? '#f6fbff' : glass
  c.fill()
  c.lineWidth = 0.75
  c.strokeStyle = '#cceeff'
  c.stroke()
  c.clip()
  c.shadowColor = 'transparent'
  const reflection = c.createLinearGradient(0, 156, 0, 190)
  reflection.addColorStop(0, '#04234e45')
  reflection.addColorStop(0.15, '#00377117')
  reflection.addColorStop(0.54, '#daffff31')
  reflection.addColorStop(0.56, '#daffff06')
  reflection.addColorStop(1, '#0928782c')
  c.fillStyle = reflection
  c.fillRect(165, 156, 84, 34)
  c.restore()
  const aux = (x: number, y: number, hourglass: boolean) => {
    c.save()
    glow(c, '#61c8fd', 2.3)
    glassPen.fillStyle = '#00071469'
    glassPen.beginPath()
    glassPen.arc(x, y, 34, 0, Math.PI * 2)
    glassPen.fill()
    for (let i = 0; i < 5; i++)
      arc(
        c,
        x,
        y,
        35,
        [150, 181, 211, 271, 331][i],
        [178, 208, 268, 328, 390][i],
        3.8,
        i ? '#e9f9ff' : extra ? '#22efee' : '#ff4f62',
      )
    c.fillStyle = ice
    if (hourglass) {
      c.beginPath()
      c.moveTo(x - 4, y + 12)
      c.lineTo(x + 4, y + 12)
      c.lineTo(x - 4, y + 23)
      c.lineTo(x + 4, y + 23)
      c.closePath()
      c.fill()
    } else {
      label(c, 'N', x - 10, y + 35, 9, 1.4)
      label(c, '2', x, y + 38, 8)
      label(c, 'O', x + 10, y + 35, 9, 1.4)
    }
    c.restore()
  }
  aux(53, extra ? 99 : 153, false)
  if (extra) {
    aux(80, 40, true)
    for (let i = 0; i <= 16; i++) arc(c, 66, 166, 31, 149 + i * 15, 151 + i * 15, i % 4 ? 2 : 5, '#effaff')
    c.fillStyle = ice
    label(c, 'BOOST', 66, 201, 7.3)
    label(c, '−', 49, 181, 12)
    label(c, '+', 83, 181, 10)
    label(c, '0', 66, 148, 7)
  }
  // Bake lens diffusion and colour separation into the stationary markings.
  // Neither the track nor the moving needles need a per-frame blur pass.
  glassPen.restore()
  glassPen.save()
  glassPen.filter = 'blur(8px)'
  glassPen.globalAlpha = 0.62
  glassPen.drawImage(layer, 0, 0)
  glassPen.restore()
  glassPen.save()
  glassPen.filter = 'blur(1.45px)'
  glassPen.shadowOffsetX = -3
  glassPen.shadowColor = '#ef695956'
  glassPen.drawImage(layer, 0, 0)
  glassPen.shadowOffsetX = 3
  glassPen.shadowColor = '#03dbffb5'
  glassPen.globalAlpha = 0.62
  glassPen.drawImage(layer, 0, 0)
  glassPen.restore()
  // Fine horizontal phosphor texture, clipped to the lit face.
  glassPen.globalCompositeOperation = 'source-atop'
  glassPen.fillStyle = '#001c4927'
  for (let y = 0; y < plate.height; y += 7) glassPen.fillRect(0, y, plate.width, 1.5)
  return plate
}
let plate: HTMLCanvasElement | undefined,
  signature = ''
export function instruments(c: Pen, g: Race, extra: boolean) {
  const tag = g.car.id + extra
  if (!plate || tag !== signature) {
    plate = face(extra, g.car.limit)
    signature = tag
  }
  c.clearRect(0, 0, 960, 630)
  c.drawImage(plate, 0, 0)
  c.save()
  c.scale(3, 3)
  pointer(c, X, Y, 150 + (240 * g.rpm) / (g.car.limit > 10000 ? 20000 : 10000), 92, 5.8)
  pointer(c, 53, extra ? 99 : 153, 150 + 2.4 * g.boost, 35, 2.5)
  if (extra) {
    pointer(c, 80, 40, 150 + 60 * g.remaining, 35, 2.5)
    const pressure = g.boosting ? 1 : (g.gas * g.rpm) / g.car.limit
    pointer(c, 66, 166, 211 + 170 * pressure, 31, 2.1)
  }
  glow(c, '#ff2432', 5.6)
  c.globalAlpha = extra ? 0.95 : 0.68
  if (g.car.cylinders) digit(c, g.gear, X - 5.8, 120, 11.6, 18, '#ff5456', '#e0304129')
  else {
    c.fillStyle = '#ff575f'
    label(c, 'D', X, 137, 18)
  }
  c.globalAlpha = 1
  glow(c, '#134780', 1.85)
  const text = String(Math.round(g.speed * 3.6)).padStart(3, '0')
  for (let i = 0; i < 3; i++) digit(c, +text[i], X - 25 + 18.5 * i, 160.5, 13, 24.5, '#0f304bdc', '#14366034')
  c.restore()
}
