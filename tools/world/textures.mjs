// Offline, deterministic texture bake. See docs/WORLD.md for sources for the two material scans.
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
import sharp from 'sharp'
import { emblem } from './emblem.mjs'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage()
const out = '.local/world/'
mkdirSync(out, { recursive: true })
const result = await page.evaluate((emblem) => {
  const maps = {}
  let state = 6522176,
    w,
    h,
    canvas,
    c
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  const pick = (a) => a[Math.floor(rand() * a.length)]
  const lerp = (a, b) => a + (b - a) * rand()
  const make = (W, H = W, scale = 1) => {
    w = W
    h = H
    canvas = document.createElement('canvas')
    canvas.width = w * scale
    canvas.height = h * scale
    c = canvas.getContext('2d')
    c.scale(scale, scale)
  }
  const finish = (name) => {
    maps[name] = canvas.toDataURL().split(',')[1]
  }
  const rect = (x, y, a, b, p) => {
    c.fillStyle = p
    c.fillRect(x, y, a, b)
  }
  const gradient = (x1, y1, x2, y2, colors) => {
    const g = c.createLinearGradient(x1, y1, x2, y2)
    colors.forEach((p, i) => g.addColorStop(i / (colors.length - 1), p))
    return g
  }
  const line = (x, y, a, b, width, col) => {
    c.strokeStyle = col
    c.lineWidth = width
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(a, b)
    c.stroke()
  }
  const glow = (x, y, rx, ry, col) => {
    c.save()
    c.translate(x, y)
    c.scale(rx, ry)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, col)
    g.addColorStop(1, col.substring(0, 7) + '00')
    rect(-1, -1, 2, 2, g)
    c.restore()
  }
  // Stucco and metal swatches. Gradients bake colored light into cornices, shafts and soffits.
  make(256, 256, 4)
  const palettes = [
    ['#141b34', '#182043'],
    ['#25254e', '#394462'],
    ['#7d6a8b', '#3a405f'],
    ['#151429', '#0e1224'],
    ['#8c88ae', '#5c556e'],
    ['#4278aa', '#31385d'],
    ['#de5f9d', '#623368'],
    ['#21778a', '#111a41'],
    ['#6174a5', '#29314e'],
    ['#46b2e2', '#202661'],
    ['#ec5498', '#381a4d'],
    ['#ff9869', '#593544'],
    ['#9162dd', '#242158'],
    ['#23d3ce', '#113355'],
    ['#eabde3', '#573367'],
    ['#ffd492', '#916450'],
    ['#ff1c75', '#ff1c75'],
    ['#18ceff', '#2aa4fe'],
    ['#ffb84b', '#fd8e46'],
    ['#995dff', '#9444f7'],
    ['#ff4859', '#ff193b'],
    ['#ff6bc2', '#fa28a6'],
    ['#ffe5bf', '#ffc788'],
    ['#29ffe4', '#21edd1'],
    ['#152e3c', '#16343f'],
    ['#182842', '#070c1d'],
    ['#192559', '#0e1b31'],
    ['#0e161f', '#142439'],
    ['#172948', '#152d47'],
    ['#ce93bc', '#403062'],
    ['#6c9ec1', '#344764'],
    ['#33233a', '#18203b'],
  ]
  for (let i = 0; i < 32; i++) {
    const x = (i % 4) * 64,
      y = Math.floor(i / 4) * 32
    let [a, b] = palettes[i]
    rect(x, y, 64, 32, gradient(0, y + 3, 0, y + 29, [a, b, b]))
    if (i >= 16 && i <= 23) continue
    for (let k = 0; k < 360; k++)
      rect(x + 61 * rand(), y + 29 * rand(), rand() * 2, rand() * 2, rand() < 0.5 ? '#07091b14' : '#efc6ff08')
  }

  // Flamingo panel. Slots 16, 17, 20 and 21 are unused as those materials emit directly.
  c.save()
  c.beginPath()
  c.rect(0, 128, 128, 64)
  c.clip()
  c.translate(64, 160)
  c.scale(60.928 / 7.69, -30.464 / 7.69)
  rect(-9, -9, 18, 18, gradient(-4, 4, 6, -6, ['#201435', '#283476', '#491f5f']))
  glow(-3, 4, 5, 4, '#ff127437')
  glow(-1, -3, 6, 4, '#079eeb2c')
  for (let k = -9; k < 10; k++) line(-8, k * 0.77, 8, k * 0.77, 0.045, '#ffffff24')
  for (let k = 0; k < 36; k++) {
    const t = (k / 36) * Math.PI * 2
    const x = Math.cos(t),
      y = Math.sin(t)
    line(x * 7.11, y * 7.11, x * 7.37, y * 7.37, 0.088, k % 3 ? '#33bee4' : '#ffffdf')
  }
  for (let k = 0; k < 8; k++) {
    const x = 6.15 * Math.cos(2.4 * k + 0.56),
      y = 5.25 * Math.sin(2.4 * k + 0.56)
    line(x - 0.16, y, x + 0.16, y, 0.059, '#4fdffd')
    line(x, y - 0.3, x, y + 0.3, 0.052, '#e8bcef')
  }
  c.lineCap = 'round'
  c.lineJoin = 'round'
  for (const [material, path, r] of emblem) {
    const tint = material === 22 ? '#ffe894' : material === 17 ? '#26f3ff' : '#ff126d'
    c.beginPath()
    for (const [k, [x, y]] of path.entries()) {
      if (k === 0) c.moveTo(x, y - 6.12)
      else c.lineTo(x, y - 6.12)
    }
    for (let k = 6; k >= 1; k--) {
      c.strokeStyle = tint + (k === 1 ? 'cf' : '17')
      c.lineWidth = r * (2.11 + 1.06 * k)
      c.stroke()
    }
  }
  c.restore()
  finish('mats')
  // Each tower window has an independent interior and reflected skyline.
  const skyscraper = (resort) => {
    const cols = resort ? 8 : 16,
      rows = resort ? 8 : 16,
      cell = 1024 / cols
    make(1024, 1024, 2)
    const glass = gradient(
      0,
      0,
      0,
      h,
      resort ? ['#334560', '#213255', '#48264f'] : ['#162946', '#222342', '#111929'],
    )
    rect(0, 0, w, h, glass)
    for (let i = 0; i < 60; i++) {
      const x = w * rand(),
        a = lerp(0.3, 8),
        y = lerp(0, h)
      rect(x, y, a, h - y, pick(['#fc3e7912', '#c5f5ff10', '#845aff17', '#83e8ff16']))
    }
    const lamp = [
      '#f8ba77',
      '#fff0ca',
      '#ffc985',
      '#ffd7aa',
      '#eef7ff',
      '#b2d2eb',
      '#ffdfa9',
      '#8bc5e9',
      '#ffd6a1',
    ]
    for (let y = 0; y < h; y += cell) {
      const density = lerp(0.2, 0.81)
      const accent = pick(['#f25399', '#282c55', '#15274c', '#4ac7eb', '#503582', '#fa965d'])
      for (let x = 0; x < w; x += cell) {
        c.save()
        c.translate(x, y)
        c.scale(cell / 64, cell / 64)
        const lit = rand() < density,
          light = pick(lamp),
          blinds = rand() < 0.48
        const a = resort ? 5 : 1.5,
          b = resort ? 8 : 4,
          d = 51
        const color = pick(['#7d3184', '#11265b', '#462c73', '#242751', '#4095af'])
        if (!lit) rect(a, b, 64 - a * 2, d, color + pick(['26', '50', '38']))
        if (lit) {
          const attenuation = lerp(0.19, 0.98)
          c.globalAlpha = attenuation
          const gl = gradient(0, b, 0, b + d, [light, light + 'e5', light + 'be', light + '79'])
          rect(a, b, 64 - a * 2, d, gl)
          // Suspended lamps, ceiling reflections, partitions, silhouettes and furniture.
          rect(a, b, 64 - a * 2, 8, '#3326465a')
          if (rand() < 0.65) rect(6 + rand() * 21, b + 7, rand() * 18 + 8, 1.5, '#ffffea')
          const n = 3 + Math.floor(rand() * 7)
          for (let k = 0; k < n; k++) {
            const tall = lerp(4, 18)
            rect(a + rand() * (54 - 2 * a), b + d - tall, rand() * 8 + 3, tall, '#10183178')
          }
          if (rand() < 0.43) {
            const sx = lerp(9, 51)
            line(sx, b, sx, b + 18, 0.75, '#251c3ea0')
            glow(sx, b + 20, 13, 14, '#fff49c')
            rect(sx - 3, b + 18, 6, 2.5, '#fffef2')
          }
          if (rand() < 0.23) {
            rect(15, 39, 13, 8, '#141437')
            rect(16, 40, 11, 5, '#5180a5')
          }

          // A few recognisable objects in the brighter rooms. These are silhouettes in the glass.
          if (resort && (x + 2 * y) % (cell * 3) === 0) {
            rect(9, 46, 28, 2, '#1b1638')
            rect(10, 48, 1.1, 10, '#251732')
            rect(34, 48, 1.1, 10, '#251732')
            rect(14, 43, 5, 3, '#331831')
            line(16, 44, 14, 35, 0.9, '#15282e')
            line(16, 44, 19, 37, 1, '#15282e')
            for (let j = 0; j < 5; j++) {
              c.fillStyle = '#162733'
              c.beginPath()
              c.ellipse(16 + Math.sin(j * 2.6) * 3, 39 - j * 0.7, 2.8, 1.1, j * 0.4, 0, Math.PI * 2)
              c.fill()
            }
          }
          c.globalAlpha = 1
        }
        if (blinds) {
          const len = lerp(4, 48)
          rect(a, b, 64 - a * 2, len, lit ? '#4e353a6b' : '#1517345b')
          for (let k = 0; k < len; k += 2.6) rect(a, b + k, 64 - a * 2, 0.8, '#18233852')
        }
        if (resort || rand() < 0.28) {
          for (const left of [false, true]) {
            const len = Math.floor(lerp(1, 8))
            for (let k = 0; k < len; k++)
              rect(left ? a + k * 1.7 : 64 - a - k * 1.7 - 1.7, b, 1.8, d, k % 2 ? '#53374f6b' : '#27264482')
          }
        }

        // Specular streaks pass over the room interiors but behind the aluminium profiles.
        const pale = (x / cell + Math.floor(y / (2 * cell))) % 3 === 0
        const flare = pale ? '#ff429d' : '#43cbff'
        rect(
          a,
          b,
          64 - 2 * a,
          d,
          gradient(3, b, 53, b + 26, [flare + '3f', flare + '04', flare + '06', flare + '25', flare + '14']),
        )
        const shift = (((x + y * 3) / cell) % 9) * 4
        line(a + 3 + shift, b + d - 1, a + 14 + shift, b + 1, 1.2, flare + '32')
        line(a + 6 + shift, b + d - 1, a + 17 + shift, b + 1, 0.38, '#cdeaff56')
        if (resort) {
          const cement = gradient(0, 0, 0, 64, ['#373152', accent + '92', '#5c5579'])
          rect(0, 0, 64, 8, cement)
          rect(0, 0, 5, 64, cement)
          rect(59, 0, 5, 64, cement)
          rect(0, 59, 64, 5, '#5e5877')
          rect(0, 7, 64, 2, '#0e1436be')

          rect(0, 61, 64, 1, '#95a0bd')
          rect(0, 5.5, 64, 0.8, '#ac94b3aa')
          rect(1, 8, 1.5, 51, '#e4cef536')
          rect(60, 8, 2.8, 51, '#0304334d')
          for (let k = 10; k < 59; k += 7) rect(k, 47, 0.45, 12, '#171635af')
          rect(a, 46.5, 64 - 2 * a, 0.7, '#1b2238')
          rect(a, 46, 64 - 2 * a, 0.5, '#edf1ffac')
        } else {
          rect(0, 0, 64, 4, '#142139')
          rect(0, 55, 64, 9, '#11192f')
          rect(0, 55, 64, 1, '#556585')
          rect(0, 63, 64, 1, '#364160')
        }
        rect(a - 1, b, 1.8, d, '#0c1327')
        rect(63 - a, b, 2, d, '#122141')
        rect(a + 0.8, b, 0.6, d, '#b4e4ff73')
        rect(62 - a, b, 0.6, d, '#8c96bc72')
        rect(31, b, 1.8, d, '#0a1627')
        rect(33, b, 0.7, d, '#7385a472')
        if (!resort) rect(a, b + 15, 62, 1, '#071024ab')
        rect(a, b, 64 - a * 2, d, gradient(0, b, 0, b + d, ['#03062080', '#08182505', '#06102450']))
        if (rand() < 0.25) rect(a, b, 64 - a * 2, d, '#0c142469')
        c.restore()
      }
    }
    finish(resort ? 'resort' : 'glass')
  }
  skyscraper(false)
  skyscraper(true)
  // Illuminated independent venue marquees. Text is rasterized into each sign.
  make(2048, 1024, 1.5)
  const signs = [
    ['Laguna', 'C O C K T A I L S    •    P O O L', '#ff4095', '#39eeec'],
    ['N A U T I L U S', 'B E A C H   H O T E L', '#3ffcff', '#de4eff'],
    ['Palmetto', 'O C E A N   C L U B', '#ff6db6', '#ffac53'],
    ['M O T E L', 'A I R   C O N D I T I O N E D', '#ffc695', '#ff2c71'],
    ['Marisol', 'B O U T I Q U E    H O T E L', '#33ffc5', '#4f9fff'],
    ['C A P R I', 'S U I T E S    &    S P A', '#fd89df', '#40a9ff'],
    ['Azul', 'M I D N I G H T   L O U N G E', '#55ccff', '#fa53ce'],
    ['S O L A R A', 'R E S O R T', '#ff9762', '#f9367b'],
    ['Flamingo', 'J A Z Z   A F T E R   D A R K', '#ff44aa', '#5df7fa'],
    ['O R B I T', 'C L U B    9 4', '#1aebff', '#8343fd'],
    ['Bahía', 'M A R I N A', '#ffe9ad', '#23bfff'],
    ['S T A R L I T', 'O C E A N   D R I V E', '#ffbd66', '#ff2e8b'],
    ['Afterglow', 'F M     1 0 3 . 7', '#ff4594', '#b96bff'],
    ['N O V A', 'D E S I G N   D I S T R I C T', '#bb81ff', '#15dbe7'],
    ['Paradise', 'W E L C O M E   T O   T H E   C O A S T', '#3cffff', '#f74893'],
    ['H Y D R A', 'M O T O R S P O R T', '#fb7327', '#ff3152'],
  ]

  // Small individual illustrations identify venues even at driving speed.
  function illustration(i, a, b) {
    c.save()
    const ring = (x, y, r, p, stroke = 3, end = 2 * Math.PI, turn = 0, squash = 1) => {
      c.beginPath()
      c.ellipse(x, y, r, r * squash, turn, 0, end)
      c.strokeStyle = p
      c.lineWidth = stroke
      c.stroke()
    }
    const stroke = (points, p, w = 3) => {
      c.beginPath()
      for (const [k, [x, y]] of points.entries()) {
        if (k === 0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      c.strokeStyle = p
      c.lineWidth = w
      c.stroke()
    }
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.shadowColor = b
    c.shadowBlur = 7
    if ([2, 4, 7, 14].includes(i)) {
      // A sinking, striped sun and twin shoreline silhouettes.
      c.save()
      c.beginPath()
      c.arc(236, 139, 111, 0, 2 * Math.PI)
      c.clip()
      for (let k = 0; k < 13; k++)
        rect(118, 30 + k * 11, 230, 10 - k * 0.63, gradient(0, 32, 0, 155, [b + 'b8', a + '38', a + '29']))
      c.restore()
      for (const flip of [-1, 1]) {
        c.save()
        c.translate(flip === 1 ? 36 : 475, 204)
        c.scale(flip, flip === 1 ? 0.98 : 0.75)
        const dark = '#060b24'
        stroke(
          [
            [-7, 0],
            [-2, -26],
            [8, -62],
            [25, -98],
            [47, -129],
          ],
          dark,
          7,
        )
        for (let k = 0; k < 10; k++) {
          const p = k * 0.61
          const dx = 55 * Math.cos(p),
            dy = 36 * Math.sin(p)
          c.fillStyle = dark
          c.beginPath()
          c.moveTo(47, -129)
          c.quadraticCurveTo(46 + dx * 0.5, -154 + dy * 0.5, 47 + dx, -129 + dy)
          c.quadraticCurveTo(41 + dx * 0.72, -149 + dy * 0.69, 47, -129)
          c.fill()
        }
        c.restore()
      }
    }
    if (i === 0) {
      stroke(
        [
          [42, 72],
          [111, 72],
          [77, 113],
          [42, 72],
        ],
        b,
      )
      stroke(
        [
          [77, 113],
          [77, 163],
          [58, 163],
          [93, 163],
        ],
        b,
      )
      line(92, 93, 104, 60, 2, a)
      ring(95, 86, 5, a, 4)
    }
    if (i === 1) {
      for (let k = 0; k < 6; k++) {
        const r = 13 + k * 7
        ring(255, 115, r, b + '9d', 3 + k * 0.33, 1.7 * Math.PI, -1.3 + k * 0.32)
      }
    }
    if (i === 3) {
      for (let k = 0; k < 32; k++) {
        rect(24 + k * 15, 24, 6, 5, k % 2 ? a : b)
        rect(24 + k * 15, 227, 6, 5, k % 2 ? b : a)
      }
      stroke(
        [
          [284, 157],
          [470, 157],
          [452, 140],
          [470, 157],
          [452, 174],
        ],
        b,
        7,
      )
    }
    if (i === 5 || i === 13) {
      for (const x of [79, 432])
        for (let k = 0; k < 3; k++) {
          const r = 30 - k * 9
          stroke(
            [
              [x, 120 - r * 1.75],
              [x + r, 120],
              [x, 120 + r * 1.75],
              [x - r, 120],
              [x, 120 - r * 1.75],
            ],
            k === 1 ? a : b,
            2.4,
          )
        }
    }
    if (i === 6) {
      c.shadowBlur = 22
      ring(88, 109, 40, b, 11, 1.18 * Math.PI, 0.33)
      ring(88, 109, 47, '#fff9f8', 1.5, 1.14 * Math.PI, 0.37)
      line(99, 68, 99, 103, 3.3, a)
      line(83, 85, 115, 85, 3.3, a)
      for (let k = 0; k < 4; k++) {
        const y = 150 - k * 18
        stroke(
          [
            [366, y],
            [416 - k * 5, y],
            [433 - k * 5, y - 16],
            [464, y - 16],
          ],
          k % 2 ? a : b,
          2,
        )
      }
    }
    if (i === 8 || i === 11) {
      for (let j = 0; j < 9; j++) {
        const x = 27 + ((j * 173) % 458),
          y = 47 + ((j * 59) % 124),
          r = 3 + (j % 4)
        line(x - r, y, x + r, y, 1.8, b)
        line(x, y - r * 2, x, y + r * 2, 1.8, b)
      }
    }
    if (i === 9) {
      ring(256, 117, 75, a + '82', 5)
      ring(256, 114, 168, b, 4, Math.PI * 2, -0.33, 0.21)
      ring(378, 58, 7, '#f6ddff', 6)
    }
    if (i === 10) {
      for (const x of [78, 430]) {
        stroke(
          [
            [x - 42, 143],
            [x + 36, 143],
            [x + 20, 155],
            [x - 30, 155],
            [x - 42, 143],
          ],
          a,
          3,
        )
        stroke(
          [
            [x, 133],
            [x, 61],
            [x - 31, 133],
            [x, 133],
          ],
          b,
          4,
        )
        stroke(
          [
            [x + 10, 133],
            [x + 10, 78],
            [x + 32, 133],
            [x + 10, 133],
          ],
          b,
          3,
        )
        for (let k = 0; k < 2; k++) line(x - 46 + k * 8, 164 + k * 7, x + 42 - k * 6, 164 + k * 7, 2, b)
      }
    }
    if (i === 12) {
      for (let k = 0; k < 81; k++) {
        const d = (1 + Math.sin(k * 0.81)) * 21 + (1 + Math.cos(k * 0.35)) * 19
        rect(15 + 6 * k, 115 - d * 0.71, 3.3, d * 1.42, k % 2 ? b + '63' : a + '7f')
      }
    }
    if (i === 15) {
      for (let k = 0; k < 4; k++) {
        const x = 24 + k * 19
        stroke(
          [
            [x, 65],
            [x + 41, 115],
            [x, 165],
          ],
          k % 2 ? b : a,
          10,
        )
        stroke(
          [
            [x + 349, 65],
            [x + 390, 115],
            [x + 349, 165],
          ],
          k % 2 ? b : a,
          10,
        )
      }
    }
    c.restore()
  }
  for (const [i, [title, small, a, b]] of signs.entries()) {
    c.save()
    c.translate((i % 4) * 512, Math.floor(i / 4) * 256)
    c.beginPath()
    c.rect(0, 0, 512, 256)
    c.clip()
    rect(0, 0, 512, 256, gradient(0, 0, 420, 162, ['#0e1835', '#1a1031', '#0f1a33']))
    glow(350, 125, 360, 145, a + '48')
    glow(100, 100, 190, 136, b + '3a')
    for (let k = 0; k < 35; k++) rect((rand() * 512) | 0, (rand() * 250) | 0, 2, 2, b + '8d')
    // Rows of theatre bulbs and a patterned back panel.
    for (let k = 0; k < 48; k++) {
      const x = 21 + k * 10
      rect(x, 235, 2.5, 2.5, k % 3 ? '#ffefbd' : b)
      if (k % 3 === 0) glow(x + 1, 236, 10, 10, b + 'b2')
    }
    for (let row = 0; row < 44; row++) rect(10, 55 + row * 3.1, 492, 0.55, '#070b263d')
    illustration(i, a, b)
    c.shadowColor = a
    c.shadowBlur = 12
    c.lineWidth = 3
    c.strokeStyle = a
    if ([0, 6, 8, 10, 12].includes(i)) {
      for (let k = 0; k < 3; k++) {
        line(16 + k * 23, 34 - k * 7, 190, 34 - k * 7, 2.6, b)
        line(322, 34 - k * 7, 496 - k * 23, 34 - k * 7, 2.6, b)
      }
      for (let k = 0; k < 3; k++) {
        const x = 232 + 24 * k,
          s = k === 1 ? 13 : 6
        line(x - s, 26, x + s, 26, 2, a)
        line(x, 26 - s, x, 26 + s, 2, a)
      }
    } else {
      if ([1, 3, 5, 11, 13].includes(i)) c.strokeRect(10, 10, 492, 236)
      if ([5, 11, 13, 15].includes(i)) {
        line(32, 51, 480, 51, 2, b)
        for (let k = 0; k < 7; k++) rect(211 + k * 14, 26, 6, 6, a)
      }
    }
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font =
      i % 2
        ? 'bold 77px "DIN Condensed","Arial Narrow",sans-serif'
        : '134px "Brush Script MT","SignPainter",cursive'

    if (i === 5 || i === 13) c.font = 'bold 68px "Baskerville",serif'
    if (i === 15) c.font = 'italic 91px "DIN Condensed",sans-serif'
    const xText = i === 0 ? 302 : 256
    const width = i === 10 || i === 6 ? 248 : i === 0 ? 335 : i === 15 ? 260 : i === 12 ? 424 : 437
    c.shadowColor = '#110c26'
    c.shadowBlur = 4
    c.lineWidth = 6
    c.strokeStyle = '#100c27aa'
    c.strokeText(title, xText, 122, width)
    c.shadowColor = a
    c.shadowBlur = 17
    c.fillStyle = a
    c.fillText(title, xText, 122, width)
    c.shadowBlur = 5
    c.fillStyle = gradient(0, 65, 0, 164, [a, '#fff5e8', a])
    c.fillText(title, xText, 122, width)
    c.shadowBlur = 0
    c.lineWidth = 1.5
    c.strokeStyle = '#fff4d2'
    c.strokeText(title, xText, 122, width)
    c.font = 'bold 21px Arial,sans-serif'
    c.shadowColor = b
    c.shadowBlur = 3
    c.fillStyle = b
    c.fillText(small, 256, 201, 398)
    c.shadowBlur = 0
    c.fillStyle = '#fff9eb80'
    c.fillText(small, 256, 201, 398)
    line(51, 222, 461, 222, 1.3, a)
    c.restore()
  }
  finish('signs')
  // Pinnate fronds. Individual pinnae bend away from the rachis in uneven clusters.
  make(512, 512, 2)
  for (let row = 0; row < 2; row++) {
    const top = row * 256
    const color = row
      ? ['#6c5578', '#2d4e56', '#337062', '#3e746c', '#627f69']
      : ['#174548', '#15454d', '#236659', '#2f685f', '#286958']
    for (const side of [-1, 1]) {
      const x0 = top + 128
      for (let k = 0; k < 67; k++) {
        const u = (k + rand() * 0.6) / 67
        const x = 34 + u * 462
        const reach = Math.pow(Math.sin(u * Math.PI), 0.49)
        const dy = side * (2 + reach * lerp(80, 121)),
          dx = Math.min(508 - x, lerp(21, 112))
        const a = pick(color)
        const tint = row === 0 ? '#14a799' : '#fa88ba'
        c.fillStyle = gradient(x, x0, x + dx, x0 + dy, ['#0b3640', a, a, tint + 'bd'])
        c.beginPath()
        c.moveTo(x, x0)
        c.quadraticCurveTo(x + dx * 0.05, x0 + dy * 0.61, x + dx, x0 + dy)
        c.quadraticCurveTo(x + dx * 0.15 + lerp(8, 18), x0 + dy * 0.45, x + lerp(3, 10), x0)
        c.fill()
        c.strokeStyle = pick(['#87ac8c6d', '#164047', '#15b39269', '#95bf9b33'])
        c.lineWidth = 1.27
        c.beginPath()
        c.moveTo(x + 3, x0)
        c.quadraticCurveTo(x + dx * 0.09 + 3, x0 + dy * 0.59, x + dx, x0 + dy)
        c.stroke()
        c.strokeStyle = side < 0 ? '#80ffdf96' : '#f7be9475'
        c.lineWidth = 0.72
        c.beginPath()
        c.moveTo(x + 4.2, x0)
        c.quadraticCurveTo(x + dx * 0.11 + 3, x0 + dy * 0.54, x + dx, x0 + dy)
        c.stroke()
      }
    }
    line(0, top + 128, 325, top + 128, 8, '#475555')
    line(9, top + 129, 507, top + 129, 5, '#468570')
  }
  finish('fronds')
  make(128, 256, 2)
  rect(0, 0, w, h, gradient(0, 0, 128, 0, ['#9b537e', '#624964', '#39334c', '#37638c', '#9b537e']))
  finish('bark')
  // Dock light reflections and coherent cross ripples.
  make(512, 512, 2)
  rect(0, 0, w, h, '#091e39')
  for (let k = 0; k < 18; k++) glow(rand() * w, rand() * h, 180, 75, pick(['#4d2a664c', '#0c617952']))
  for (let k = 0; k < 5400; k++) {
    const x = rand() * 512,
      y = rand() * 512
    line(x, y, x + rand() * 14, y + rand() * 0.8, rand() * 2, pick(['#0716337f', '#327ec02c', '#1767875a']))
  }
  for (let k = 0; k < 11; k++) {
    const x = lerp(15, 495),
      y = lerp(5, 507),
      a = pick(['#fa489a', '#ffc990', '#1889ff', '#3bfff3'])
    for (let t = -128; t < 128; t += 2) {
      c.globalAlpha = Math.max(0, 1 - Math.abs(t / 128)) * rand() * 0.7
      rect(x + lerp(-8, 8) - 4, (y + t + 512) % 512, rand() * 11, lerp(0.5, 2.2), a)
    }
    c.globalAlpha = 1
  }
  finish('bay')
  return maps
}, emblem)

await browser.close()

// Directional side light on CC0 scanned relief, baked once for the night scene.
// The delicate plaster relief only affects stucco panels and their trim.
async function scan(name) {
  const load = (kind) =>
    sharp('tools/world/scans/' + name + '_' + kind + '.jpg')
      .resize(1024, 1024, { fit: 'fill' })
      .removeAlpha()
      .toColourspace('srgb')
      .raw()
      .toBuffer()
  return Promise.all([load('diff'), load('nor_gl')])
}
const wall = await scan('concrete_wall_001'),
  trunk = await scan('palm_tree_bark')
function prelight(name, input, width, height) {
  const isBark = name === 'bark'
  const [color, normal] = isBark ? trunk : wall
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (name === 'mats' && y >= 512 && y < 768 && x < 512) continue
      if (name === 'resort' && x % 256 > 19 && x % 256 < 236 && y % 256 >= 32 && y % 256 < 236) continue
      const j = (x + y * width) * 3,
        k = ((x % 1024) + (y % 1024) * 1024) * 3
      const nx = (normal[k] - 128) / 128,
        ny = (normal[k + 1] - 128) / 128,
        nz = normal[k + 2] / 255
      const slope = (0.91 * nx + 0.52 * ny) * (isBark ? 2.55 : 0.61)
      const occlusion = Math.max(0.26, Math.min(1.5, nz + slope))
      for (let a = 0; a < 3; a++) {
        const albedo = color[k + a] / (isBark ? [156, 144, 129] : [146, 143, 135])[a]
        const energy = input[j + a] * (1 + (albedo - 1) * 1.68) * occlusion
        input[j + a] = Math.max(0, Math.min(255, Math.round(energy)))
      }
    }
  return sharp(input, { raw: { width, height, channels: 3 } })
}

const quality = { signs: 94, bark: 84, glass: 85, resort: 86, bay: 83 }
for (const [n, b] of Object.entries(result)) {
  let tex = sharp(Buffer.from(b, 'base64'))
  if (['bark', 'resort', 'mats'].includes(n)) {
    if (n === 'bark') tex = tex.resize(1024, 1024, { fit: 'fill' })
    const { data, info } = await tex
      .removeAlpha()
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true })
    tex = prelight(n, data, info.width, info.height)
  }
  const png = n === 'fronds'
  const bytes = await (
    png ? tex.png({ palette: true, colours: 128 }) : tex.webp({ quality: quality[n] ?? 82, smartSubsample: true })
  ).toBuffer()
  writeFileSync(out + n + (png ? '.png' : '.webp'), bytes)
  console.log(n, bytes.length)
}
