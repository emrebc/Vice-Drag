// Original print artwork, shop interiors and enamel samples, baked offline.
// Fonts are vendored with the game. No network requests or runtime canvases.
import { chromium } from 'playwright'
import { mkdirSync, readFileSync } from 'node:fs'
import sharp from 'sharp'
const fonts = [
  ['Bold', 'anton', 400],
  ['Wide', 'montserrat', 900],
  ['Label', 'montserrat', 700],
].map(([name, f, w]) => [
  name,
  readFileSync('node_modules/@fontsource/' + f + '/files/' + f + '-latin-' + w + '-normal.woff2').toString(
    'base64',
  ),
])
mkdirSync('.local/world', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const png = await page.evaluate(async (fonts) => {
    for (const [name, bytes] of fonts)
      document.fonts.add(await new FontFace(name, 'url(data:font/woff2;base64,' + bytes + ')').load())
    const cv = document.createElement('canvas')
    cv.width = 4096
    cv.height = 3584
    const c = cv.getContext('2d')
    c.scale(2, 2)
    let seed = 41765
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    function paint(x, y, w, h, color) {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    function fade(x, y, u, v, ...cols) {
      const g = c.createLinearGradient(x, y, u, v)
      cols.forEach((a, i) => g.addColorStop(i / (cols.length - 1), a))
      return g
    }
    function halo(x, y, r, color) {
      const g = c.createRadialGradient(x, y, 1, x, y, r)
      g.addColorStop(0, color)
      g.addColorStop(1, color.slice(0, 7) + '00')
      paint(x - r, y - r, r * 2, r * 2, g)
    }
    function tile(x, y, w, h, draw) {
      c.save()
      c.translate(x, y)
      c.beginPath()
      c.rect(0, 0, w, h)
      c.clip()
      draw()
      c.restore()
    }
    function circle(x, y, r, color, border = 0) {
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      if (border) {
        c.lineWidth = border
        c.strokeStyle = color
        c.stroke()
      } else {
        c.fillStyle = color
        c.fill()
      }
    }
    function path(d, col, width) {
      if (width) {
        c.lineWidth = width
        c.strokeStyle = col
        c.stroke(new Path2D(d))
      } else {
        c.fillStyle = col
        c.fill(new Path2D(d))
      }
    }
    function text(str, x, y, w, size, font, col, spacing = 0, outline = 0) {
      c.save()
      c.font = size + 'px ' + font
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.letterSpacing = spacing + 'px'
      c.translate(x, y)
      c.scale(w / c.measureText(str).width, 1)
      if (outline) {
        c.strokeStyle = col
        c.lineWidth = outline
        c.strokeText(str, 0, 0)
      } else {
        c.fillStyle = col
        c.fillText(str, 0, 0)
      }
      c.restore()
    }
    function star(x, y, r, col) {
      c.save()
      c.translate(x, y)
      c.scale(r, r)
      path('M0 -1 Q.09 -.12 .74 0 Q.09 .09 0 1 Q-.08 .09 -.74 0 Q-.09 -.12 0 -1', col)
      c.restore()
    }
    function citrus(x, y, r, twist) {
      c.save()
      c.translate(x, y)
      c.rotate(twist)
      circle(0, 0, r, '#85b826')
      circle(0, 0, r * 0.97, '#ddff72')
      circle(0, 0, r * 0.91, '#ffffc2')
      for (let i = 0; i < 9; i++) {
        c.rotate((Math.PI * 2) / 9)
        c.beginPath()
        c.moveTo(r * 0.1, 0)
        c.arc(0, 0, r * 0.86, -0.306, 0.306)
        c.fillStyle = fade(0, 0, r, 0, '#fff386', '#cbe933', '#76ba0f')
        c.fill()
        for (let k = 0; k < 23; k++) {
          const a = (rnd() - 0.5) * 0.56,
            d = (0.22 + rnd() * 0.56) * r
          c.save()
          c.rotate(a)
          paint(d, 0, r * 0.065, 1.4, '#ffffc482')
          c.restore()
        }
      }
      c.restore()
    }
    function bubbles(w, h, n) {
      for (let k = 0; k < n; k++) {
        const x = rnd() * w,
          y = rnd() * h,
          r = 1 + Math.pow(rnd(), 3) * 10
        circle(x, y, r, '#f7ffbe39', Math.max(1, r * 0.14))
        circle(x - r * 0.39, y - r * 0.47, r * 0.19, '#fffec2bb')
      }
    }
    tile(0, 0, 1024, 512, () => {
      paint(0, 0, 1024, 512, fade(0, 20, 900, 464, '#084b47', '#048464', '#073c39'))
      halo(819, 226, 492, '#dfff33ec')
      for (let i = 0; i < 17; i++) {
        c.save()
        c.translate(800, 218)
        c.rotate((i * 2 * Math.PI) / 17)
        path('M32 -2 L1100 -83 L1100 70 Z', '#ecff771b')
        c.restore()
      }
      path('M-40 357 Q240 495 573 348 T1084 364 V530 H-50Z', '#12b89e')
      path('M-40 387 Q240 525 573 378 T1084 394 V530 H-50Z', '#032f39')
      citrus(996, 420, 154, 0.5)
      citrus(40, 503, 110, 0)
      citrus(896, 63, 98, -0.2)
      bubbles(1024, 512, 175)
      citrus(14, 76, 112, 0.3)
      star(645, 78, 36, '#f0ff81')
    })
    tile(1024, 0, 1024, 512, () => {
      paint(0, 0, 1024, 512, fade(0, 0, 970, 406, '#1e0c23', '#992b34', '#320c19'))
      halo(225, 250, 351, '#ff9332ba')
      for (let k = -500; k < 1024; k += 14) path('M' + k + ' 0 l512 512', '#ffcf6f0e', 4)
      for (const j of [15, 24]) {
        c.lineWidth = j === 15 ? 5 : 1.8
        c.strokeStyle = '#ebc782'
        c.strokeRect(j, j, 1024 - 2 * j, 512 - 2 * j)
      }
      for (const x of [36, 988]) for (const y of [36, 476]) star(x, y, 19, '#f7d494')
    })
    tile(0, 512, 1024, 512, () => {
      paint(0, 0, 1024, 512, fade(0, 0, 0, 512, '#180d3b', '#40194c', '#110d2d'))
      halo(510, 200, 494, '#f229797d')
      const sea = '#59f7fd'
      for (let i = 0; i < 140; i++) circle(15 + 994 * rnd(), 22 + 448 * rnd(), 0.3 + 1.6 * rnd(), '#fdb9ff6e')
      for (const x of [90, 934]) {
        for (let j = 0; j < 3; j++) {
          const a = 25 + j * 17
          const s = x < 500 ? 1 : -1
          path(
            'M' +
              (x + 100 * s) +
              ' ' +
              a +
              'H' +
              (x - 45 * s + j * 16 * s) +
              ' V' +
              (475 - j * 19) +
              'H' +
              (x + 100 * s),
            j === 0 ? sea : '#c044c7',
            3.1,
          )
        }
      }
      for (const [x, y, r] of [
        [167, 144, 38],
        [333, 79, 17],
        [832, 86, 30],
        [884, 305, 34],
        [111, 272, 24],
      ])
        star(x, y, r, '#ffedb6')
      // Custom, continuous light-pen script for the fascia.
      const script =
        'M165 308 Q194 191 248 107 Q267 81 262 122 L250 264 Q282 157 350 92 Q371 74 355 112 L302 290 Q287 342 359 268 M459 225 C437 169 343 261 370 296 Q394 322 463 203 Q414 296 451 287 C526 264 605 55 560 97 C516 138 451 327 532 272 L611 189 C593 212 558 281 594 272 Q647 264 698 143 Q738 39 695 102 Q648 169 627 263 Q670 182 704 196 C735 202 692 285 646 262 Q712 257 767 177 C699 310 785 255 826 164 Q764 281 862 216 M630 137 l-6 13'
      c.lineJoin = 'round'
      c.lineCap = 'round'
      for (const [col, w, g] of [
        ['#f924a9', 20, 42],
        ['#fb319e', 12, 23],
        ['#fff0d7', 6, 8],
      ]) {
        c.shadowColor = '#ff3398'
        c.shadowBlur = g
        path(script, col, w)
      }
      path('M238 357 Q435 313 807 306 Q559 318 412 346', '#fe5aa1', 5)
      c.shadowColor = sea
      c.shadowBlur = 20
      text('C L U B', 540, 420, 337, 65, 'Wide', sea, 8)
      c.shadowBlur = 0
      for (const k of [0, 1, 2])
        for (const s of [-1, 1]) paint(512 + 205 * s + (s < 0 ? -108 : 0), 410 + k * 11, 108, 3, sea)
    })
    function diner() {
      const bell = true
      const light = bell ? '#ffe981' : '#fff2d3',
        edge = bell ? '#ffc55d' : '#39e2ef'
      paint(
        0,
        0,
        1024,
        256,
        bell
          ? fade(0, 0, 0, 256, '#36223e', '#73193c', '#441334')
          : fade(0, 0, 1024, 0, '#0d3449', '#152436', '#0d3449'),
      )
      for (let k = 0; k < 46; k++) paint(0, 3 + k * 6, 1024, 2, '#0e102431')
      const name = bell ? 'CLUCKIN’ BELL' : 'DRIVE IN'
      text(name, 510, 111, 860, 139, 'Bold', bell ? '#3a0b24' : '#bd3542', 4, 12)
      text(name, 510, 103, 860, 139, 'Bold', light, 4)
      text(
        bell ? 'GOLDEN   •   FRIED CHICKEN' : 'CHARGRILL   •   OPEN LATE',
        513,
        206,
        510,
        30,
        'Wide',
        edge,
        4,
      )
      for (const d of [-1, 1])
        for (const j of [0, 1, 2])
          paint(512 + d * (305 + j * 12) - (d < 0 ? 143 : 0), 196 + j * 10, 143, 4, edge)
      for (const d of [-1, 1]) star(512 + d * 463, 109, 31, edge)
    }

    tile(1024, 768, 1024, 256, diner)
    for (let i = 0; i < 4; i++)
      tile(256 * i, 1024, 256, 256, () => {
        const accent = ['#ff9964', '#ffdb77', '#eb4ac0', '#3de6de'][i]
        paint(0, 0, 256, 256, fade(0, 0, 0, 256, '#0d101c', '#272343', '#352338', '#1c1322'))
        halo(145, 60, 180, accent + '80')
        for (let row = 0; row < 3; row++) {
          const y = 79 + row * 52
          for (let j = 0; j < 16; j++) {
            const x = j * 16 + 4,
              h = 10 + 16 * rnd()
            const glass = ['#582339', '#37435c', '#354428', '#632018', '#0f222d'][Math.floor(rnd() * 5)]
            paint(x, y - h, 10, h, glass)
            paint(x + 3, y - h - 8, 4, 10, glass)
            paint(x + 1, y - h + 4, 8, h * 0.45, rnd() > 0.55 ? '#ffe9ad8a' : accent + '92')
            paint(x + 1, y - h + 2, 1.5, h - 4, '#ffffed60')
          }
          paint(0, y, 256, 7, '#140d18')
          paint(0, y + 7, 256, 1.4, accent)
        }
        if (i < 2) {
          paint(10, 16, 236, 88, '#171723')
          paint(10, 15, 236, 4, accent)
          for (const j of [0, 1, 2]) {
            const x = 27 + j * 75
            text(['COMBO', 'SIDES', 'SODA'][j], x + 26, 35, 48, 9, 'Wide', accent)
            for (let k = 0; k < 5; k++) {
              paint(x, 47 + k * 9, 22 + 17 * rnd(), 3, '#ffedcabf')
              paint(x + 46, 47 + k * 9, 8, 3, accent)
            }
          }
        }
        paint(0, 199, 256, 14, '#0d111e')
        paint(0, 213, 256, 43, fade(0, 213, 0, 256, accent + '8a', '#452032'))
        paint(0, 0, 256, 256, fade(0, 10, 220, 190, '#152b5685', '#14284438', '#254b7443', '#1619268b'))
        for (const x of [34, 47, 183]) path('M' + x + ' 0l-70 256', '#c3fdff14', x === 34 ? 18 : 6)
      })
    const words = ['NIGHT  SWIM', 'LIVE   •   23.00', 'ORDER  HERE', 'PICK   UP']
    words.forEach((txt, i) =>
      tile((i % 4) * 256, 1280 + Math.floor(i / 4) * 128, 256, 128, () => {
        const hue = ['#ff87ca', '#87fbfd', '#ffc67c', '#ffebca'][i % 4]
        paint(0, 0, 256, 128, '#14162c')
        halo(128, 64, 174, hue + '40')
        paint(12, 16, 232, 2, hue)
        paint(12, 110, 232, 2, hue)
        text(txt, 128, 66, 202, 44, 'Bold', hue, 3)
      }),
    )
    for (const k of [0, 1])
      tile(1024 + 512 * k, 1024, 512, 128, () => {
        c.scale(1, 0.5)
        const gold = '#f6d584'
        paint(
          0,
          0,
          512,
          256,
          fade(
            0,
            0,
            512,
            0,
            ...(k
              ? ['#4f1211', '#8e3c1e', '#dc8227', '#912b10', '#4b1011']
              : ['#0a4939', '#13ba79', '#a1ef40', '#24a153', '#024036']),
          ),
        )
        if (k) {
          for (const y of [18, 24, 232, 238]) paint(0, y, 512, 3, gold)
          paint(0, 32, 512, 193, '#761522')
          text('GOLD LAGER', 256, 193, 128, 18, 'Label', gold, 3)
        } else {
          bubbles(512, 256, 180)
          citrus(275, 185, 60, -0.12)
        }
        paint(
          0,
          0,
          512,
          256,
          fade(0, 0, 512, 0, '#00000064', '#0000003b', '#ffffff46', '#00000009', '#0000006b'),
        )
      })
    // One set of room, stucco and neon swatches for the five hotel bays.
    tile(0, 1408, 512, 128, () => {
      paint(0, 0, 512, 128, fade(0, 0, 0, 128, '#65305b', '#a84483', '#671a54'))
      c.shadowColor = '#ff459a'
      c.shadowBlur = 27
      for (let i = 0; i < 2; i++) text('OCEAN VIEW', 256, 67, 476, 76, 'Wide', '#fff8f0', 4)
    })
    for (let i = 0; i < 4; i++)
      tile(512 + i * 128, 1408, 128, 128, () => {
        paint(0, 0, 128, 128, fade(0, 0, 0, 128, '#493342', '#937772', '#86696e', '#a07f72', '#624057'))
        const color = ['#ff54be', '#69efd8', '#ffe1b7', '#90c6de'][i]
        c.save()
        c.translate(64, 126)
        c.scale(0.57, 1)
        halo(0, 0, 165, color + 'ef')
        halo(0, -4, 71, color + 'b5')
        c.restore()
        for (let j = 0; j < 510; j++) paint(128 * rnd(), 128 * rnd(), 1, 1, j % 2 ? '#46312a1c' : '#fffbe11a')
      })
    for (let i = 0; i < 4; i++)
      tile(1024 + i * 256, 1152, 256, 128, () => {
        c.scale(1, 0.5)
        paint(
          0,
          0,
          256,
          256,
          fade(
            0,
            0,
            0,
            256,
            ...[
              ['#664152', '#ffc478', '#a86a59', '#382231'],
              ['#243448', '#548079', '#274956', '#151927'],
              ['#40304f', '#784759', '#482238', '#171822'],
              ['#553643', '#f2cc94', '#d89157', '#75424b'],
            ][i],
          ),
        )
        for (const x of [0, 189])
          for (let j = 0; j < 17; j++) {
            paint(
              x + 4 * j,
              0,
              4,
              256,
              fade(0, 0, 0, 236, '#351b3668', j % 3 ? '#efc5ab24' : '#1e142c50', '#210e2e64'),
            )
          }
        if (i % 3 === 0) {
          halo(135, 47, 104, '#fff5c1ca')
          paint(92, 43, 81, 6, '#fff5c1')
        }
        if (i === 3) {
          // A reception desk, arched inner corridor, key rack and chandelier.
          paint(0, 0, 256, 256, fade(0, 0, 0, 256, '#331627', '#91514b', '#332333', '#926341'))
          for (let j = 0; j < 5; j++) {
            const x = 10 + j * 53
            circle(x + 10, 76, 22, '#43252a')
            paint(x - 12, 76, 44, 102, '#43252a')
            paint(x, 62, 20, 110, fade(0, 60, 0, 180, '#ffe2a6', '#c38350', '#6f4142', '#2a2031'))
            paint(x - 17, 42, 4, 150, '#e59866')
          }
          paint(0, 195, 256, 61, fade(0, 195, 0, 256, '#745341', '#422534'))
          for (let j = 0; j < 12; j++) path('M132 138L' + (j * 32 - 82) + ' 256', '#fabc765f', 1)
          paint(24, 107, 98, 50, '#40202c')
          for (let j = 0; j < 6; j++)
            for (let k = 0; k < 3; k++) paint(27 + j * 15, 114 + k * 13, 10, 7, '#c68848')
          paint(3, 152, 148, 54, '#391827')
          paint(1, 148, 151, 6, '#efac5b')
          for (let j = 0; j < 8; j++) paint(7 + 17 * j, 161, 13, 37, '#734036')
          paint(148, 151, 39, 43, '#211c26')
          paint(152, 149, 33, 38, '#95464b')
          for (let j = 0; j < 18; j++) {
            const a = (2 * Math.PI * j) / 18
            const x = 122 + 63 * Math.cos(a),
              y = 52 + 13 * Math.sin(a)
            path('M122 9L' + x + ' ' + y, '#e5a765', 2)
            halo(x, y, 21, '#ffbe5fa6')
            circle(x, y, 3, '#fff5ce')
          }
          for (let j = 0; j < 28; j++) paint(256 * rnd(), 66 + rnd() * 117, 3, 2, '#e788784a')
        }
        paint(0, 215, 256, 41, '#201c36a0')
        for (const x of [32, 48, 157]) path('M' + x + ' 0l-80 256', '#a8e6f715', x === 32 ? 19 : 6)
      })
    // Continuous amber glass reflection, unwrapped around the neck of the bottle.
    tile(1024, 512, 1024, 256, () => {
      paint(
        0,
        0,
        1024,
        256,
        fade(0, 0, 1024, 0, '#2e0d0d', '#631f12', '#2f1211', '#ab5624', '#4b1f0c', '#782615', '#200d12'),
      )
      for (const [x, w] of [
        [296, 23],
        [321, 6],
        [699, 12],
        [757, 18],
      ])
        paint(x, 0, w, 256, fade(x, 0, x + w, 0, '#f8aa5400', '#ffdf8588', '#ffcc6600'))
    })
    // 16 strips, dark returns, specular bands, body colour and reflected sky.
    const swatches = [
      '#202033',
      '#504e76',
      '#e7b87c',
      '#fbebc1',
      '#9d233a',
      '#df4c44',
      '#f79542',
      '#fccd49',
      '#3e8660',
      '#096a62',
      '#229bb1',
      '#314465',
      '#5a2c61',
      '#c54589',
      '#824421',
      '#d4ddf4',
    ]
    swatches.forEach((col, i) => {
      const x = 1024 + (i % 8) * 128,
        y = 1280 + Math.floor(i / 8) * 128
      paint(x, y, 128, 128, col)
      paint(x, y, 128, 128, fade(x, y, x, y + 128, '#0918328b', '#ffffff29', '#0c0f220c', '#0a08159b'))
      for (let j = 0; j < 90; j++) paint(x, y + 128 * rnd(), 128, 0.8, '#ffffff09')
    })
    // Panoramic lounge, book shelves, dining room and piano bay. Their
    // individual exterior windows look into different parts of the lobby.
    tile(0, 1536, 1024, 256, () => {
      paint(0, 0, 1024, 256, fade(0, 0, 0, 256, '#190f23', '#583039', '#713f3b', '#2c1825', '#b3664f'))
      for (let k = 0; k < 12; k++) {
        const x = k * 86 + 38
        circle(x, 102, 37, '#291d2b')
        paint(x - 37, 102, 74, 93, '#291d2b')
        paint(x - 26, 98, 52, 87, fade(0, 90, 0, 184, k < 6 ? '#866553' : '#b18c61', '#533547', '#201b35'))
        paint(x - 20, 104, 40, 71, fade(0, 104, 0, 170, '#496272', '#222537', '#67334b'))
        paint(x - 2, 101, 4, 72, '#2a1528')
        paint(x - 38, 58, 3, 140, '#c59567')
        for (let j = 0; j < 5; j++) paint(x - 40, 78 + j * 21, 7, 3, '#ffca8b')
      }
      for (const x of [66, 327, 464, 647, 905]) {
        paint(x - 2, 0, 4, 68, '#9a7144')
        halo(x, 79, 96, '#ffb150af')
        paint(x - 31, 72, 62, 9, '#ffd17c')
        circle(x, 81, 10, '#fff5ca')
        for (let k = -2; k < 3; k++) {
          paint(x + k * 11, 80, 1, 9 + 4 * (k % 2), '#fca88d')
          circle(x + k * 11, 89 + 4 * (k % 2), 2, '#ffeca4')
        }
      }
      for (let j = 0; j < 2; j++) {
        const x = 262 + j * 112
        paint(x, 92, 98, 111, '#301c21')
        for (let k = 0; k < 4; k++) {
          const y = 114 + k * 23
          for (let l = 0; l < 11; l++)
            paint(
              x + l * 8 + 4,
              y - 9 - rnd() * 10,
              7,
              18,
              ['#835343', '#805431', '#884043', '#585d5a'][Math.floor(rnd() * 4)],
            )
          paint(x, y, 98, 4, '#cd9d69')
        }
      }
      for (const x of [32, 186, 465, 582, 721, 881, 962]) {
        paint(x - 3, 158, 6, 64, '#26142b')
        paint(x - 23, 220, 46, 3, '#2a1424')
        paint(x - 31, 167, 62, 8, '#cf995e')
        halo(x, 159, 17, '#ffd471dd')
        paint(x - 3, 150, 6, 16, '#ffedce')
      }
      for (const x of [58, 141, 310, 492, 666, 804, 974]) {
        paint(x - 22, 187, 6, 44, '#20192d')
        paint(x + 13, 187, 6, 44, '#20192d')
        paint(x - 25, 165, 47, 46, fade(0, 165, 0, 211, '#a75442', '#471930', '#381425'))
        paint(x - 28, 198, 53, 5, '#ad614d')
      }
      path('M810 184L821 134L938 103L949 149L940 171L860 179V221H855L847 184H823V224H817Z', '#17121f')
      paint(815, 154, 92, 6, '#ffe6c6')
      for (const x of [129, 315, 522, 768, 918]) {
        paint(x - 11, 190, 22, 32, '#613538')
        for (let j = -6; j <= 6; j++)
          path('M' + x + ' 197q' + j * 2 + ' -56 ' + j * 7 + ' ' + (-73 + Math.abs(j) * 6), '#1c3029', 5)
      }
      paint(0, 0, 1024, 256, fade(0, 0, 0, 256, '#120e25eb', '#3428481a', '#26153329', '#1913367a'))
      for (let i = 0; i < 50; i++) path('M' + rnd() * 1100 + ' 0l-83 256', '#ffeae711', rnd() * 9)
    })
    tile(1024, 1536, 768, 256, () => {
      // Receding vestibule in a different palette from the two bar windows.
      paint(0, 0, 768, 256, fade(0, 0, 0, 256, '#0c091d', '#3c2249', '#10414d', '#1a182e', '#481f51'))
      for (let i = 10; i >= 0; i--) {
        const u = 345 - i * 25,
          h = 118 - i * 8
        for (const d of [-1, 1]) {
          const x = 384 + u * d
          paint(x - 5, 129 - h, 10, h * 2, '#171629')
          paint(x - 1, 129 - h, 3, h * 2, i % 2 ? '#c23488' : '#36bad8')
          halo(x, 129 - h, 33, '#e744af68')
          path('M384 135L' + x + ' 256', '#ee59b04d', 2)
        }
        paint(384 - u, 129 - h, u * 2, 3, i % 2 ? '#7b3aa5' : '#68cbde')
        paint(384 - u, 129 + h, u * 2, 2, '#d188ae68')
      }
      halo(384, 112, 97, '#e53391bb')
      for (let i = 0; i < 4; i++) circle(384, 127, 9 + 7 * i, '#ff91de', 2)
      for (const x of [60, 161, 541, 714]) path('M' + x + ' 0l-51 256', '#efceff1f', 32)
    })
    tile(1792, 1536, 128, 128, () => {
      c.translate(3, 3)
      c.scale(122 / 15.925, 122 / 2.888)
      paint(-1, -0.1, 18, 3.15, fade(0, 0, 0, 2.9, '#401d33', '#6e3e35', '#9d6351', '#834733'))
      for (let j = 0; j < 16; j++) paint(j, 0, 0.021, 3, '#38162858')
      for (const [x, z, r] of [
        [2.574, 2.208, 0.723],
        [3.998, 1.939, 0.861],
        [3.18, 0.36, 1.33],
        [9.27, 0.36, 1.33],
        [15.36, 0.36, 1.33],
      ]) {
        c.save()
        c.translate(x, z)
        c.scale(0.01, 0.01)
        halo(0, 0, r * 102, '#180d1afd')
        halo(0, 0, r * 63, '#190914fc')
        c.restore()
      }
    })
    tile(1920, 1536, 128, 128, () => {
      paint(0, 0, 128, 128, fade(0, 0, 0, 128, '#331833', '#61354e', '#be686a', '#d19477', '#864945'))
    })
    tile(1792, 1664, 256, 128, () => {
      paint(
        0,
        0,
        256,
        128,
        fade(0, 0, 0, 128, '#5c4656', '#8bdac4', '#568583', '#934768', '#ec63aa', '#714061'),
      )
      for (let x = 0; x < 256; x++)
        paint(x, 0, 1, 128, 'rgba(54,25,45,' + Math.pow(Math.abs(x - 128) / 128, 1.7) * 0.61 + ')')
    })
    return cv.toDataURL().split(',')[1]
  }, fonts)
  await sharp(Buffer.from(png, 'base64'))
    .resize(2048, 1792)
    .webp({ quality: 94, smartSubsample: true })
    .toFile('.local/world/strip.webp')
} finally {
  await browser.close()
}
