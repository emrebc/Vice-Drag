import { horizon } from './horizon.mjs'
import { hotelUpgrade } from './balconies.mjs'
import { oceanView } from './ocean-view.mjs'
import { malibu } from './malibu.mjs'
import { diner } from './diners.mjs'
import { drinkBoard } from './advertising.mjs'
import { hotelLobby } from './lobby.mjs'
import { cornerTerraces } from './terrace.mjs'
import { skywalk } from './streets.mjs'
// Run from repository root. Model space faces -Z, Y up. Units are metres.
import { reset, save, pick, range, box, rod, wall, slab, outline, count, omitGeometry } from './mesh.mjs'
import { palm, planting } from './botany.mjs'
import { hotel, club, tower, billboard, flamingo } from './architecture.mjs'
import { liner, lighthouse, gantry } from './port.mjs'
import { bay, jetty, yacht, wheel, sloop } from './marina.mjs'
import { fixtures } from './fixtures.mjs'
import { existsSync, mkdirSync } from 'node:fs'
mkdirSync('public/world', { recursive: true })

if (
  ['signs.webp', 'mats.webp', 'bay.webp', 'resort.webp', 'glass.webp', 'fronds.png', 'bark.webp'].some(
    (f) => !existsSync('.local/world/' + f),
  )
)
  await import('./textures.mjs')

if (!existsSync('.local/world/strip.webp')) await import('./strip-art.mjs')

function measure(name, build) {
  const before = count()
  build()
  console.log(name, count() - before, 'triangles')
}

function lamps(side, x, z) {
  const a = side * x
  // Narrow amber diffuser under a dark hood. The promenade sits 2.4 m below the deck.
  rod(1, [a, -2.4, z], [a, -2.12, z], 0.2, 8, 0.15)
  rod(5, [a, -2.12, z], [a, -2.04, z], 0.15, 8, 0.095)
  rod(1, [a, -2.04, z], [a, 1.67, z], 0.095, 8, 0.068)
  rod(5, [a, 1.67, z], [a, 1.84, z], 0.068, 8, 0.19)
  rod(22, [a, 1.84, z], [a, 2.03, z], 0.19, 8, 0.15)
  rod(5, [a, 2.03, z], [a, 2.08, z], 0.15, 8, 0.25)
  rod(1, [a, 2.08, z], [a, 2.31, z], 0.25, 8, 0.012)
}
function promenade(side, end, mode) {
  const from = 13,
    x = (from + end) * 0.5 * side
  box(8, x, -3.13, -96, end - from, 1.46, 192)
  box(1, side * 15.2, -2.34, -96, 4, 0.12, 192)
  box(25, side * 15.2, -2.25, -96, 3.5, 0.06, 192)
  box(5, side * (end - 0.25), -2.27, -96, 0.42, 0.26, 192)
  if (mode === 'bay') {
    for (let j = 0; j < 48; j++) {
      const z = -2 - 4 * j
      box(8, side * (end - 0.25), -1.72, z, 0.07, 1.04, 0.07)
      if (j % 4 === 0) box(22, side * (end - 0.25), -1.17, z, 0.21, 0.12, 0.21)
    }
    for (let i = 0; i < 3; i++)
      box(i === 2 ? 17 : 8, side * (end - 0.25), -1.99 + i * 0.37, -96, 0.07, 0.07, 192)
  } else {
    const lane = side * 25
    box(0, lane, -2.36, -96, 8, 0.13, 192)
    for (let j = 0; j < 16; j++) box(4, lane, -2.28, -6 - j * 12, 0.11, 0.03, 3)
    for (const dir of [-1, 1]) box(5, lane + dir * 4, -2.26, -96, 0.15, 0.13, 192)
  }
  // Stagger both sidewalks and vary the gaps to avoid synchronized flashes.
  for (const d of side < 0 ? [31, 76, 130, 173] : [5, 54, 99, 149]) lamps(side, 17.5, -d)
}
// Positions along the four 192 m districts, in metres. Leave gaps in close
// clusters and in front of the hotel, Ferris wheel and first Downtown tower.
// Each row contains left and right verge, then left and right building line.
const clearings = [
  [[22, 61, 112], [26, 67], [31], [73, 157]],
  [[20, 141], [115, 180], [], []],
  [
    [25, 73],
    [18, 63, 127],
    [24, 120],
    [10, 24, 120],
  ],
  [[22, 73], [], [], []],
]
let district
let roadside, secondRow
function avenuePalm(x, z, h, y, compact, wrap) {
  const row = (compact ? 2 : 0) + Number(x > 0)
  const emit = () => palm(x, z, h, y, compact, wrap)
  if (clearings[district][row].includes(-z)) return omitGeometry(emit)
  if (compact) secondRow++
  else roadside++
  emit()
}
function palmLine(side, layout, variant) {
  for (let i = 0; i < layout.length; i++) {
    const [z, h] = layout[i]
    avenuePalm(side * range(19.15, 20.32), -z, h, -2.4, false, i % 4 === variant ? pick([22, 16, 17]) : null)
    if (i % 4 === 2) planting(side * 19.48, -z, 6)
  }
}
function backdrop(side, x, n, min, max) {
  const space = 192 / n
  for (let i = 0; i < n; i++) {
    const z = -space * (i + 0.5)
    const h = Math.floor(range(min, max))
    const w = range(17, 33),
      d = space * range(0.52, 0.83),
      style = pick([0, 0, 1, 2, 3])
    tower(side * (x + range(0, 8)), z, w, d, h, style, false)
  }
}

function deco() {
  for (const side of [-1, 1]) {
    promenade(side, 160, 'city')
    backdrop(side, 122, 6, 9, 30)
    backdrop(side, 76, 5, 7, 21)
  }
  hotel(-1, 32, -24, 34, 21, 4, 0)
  hotel(-1, 36, -68, 37, 22, 6, 1)
  measure('Nautilus additions', () => hotelUpgrade(-1, 36, -68, 6))
  club(-1, 32, -113, 34, 8)
  flamingo(-27.0, 2.55, -96.6)
  hotel(-1, 34, -161, 43, 23, 5, 4)
  hotel(1, 35, -29, 40, 18, 5, 2)
  club(1, 32, -76, 36, 9)
  hotel(1, 33, -122, 39, 22, 4, 5)
  measure('Capri additions', () => hotelUpgrade(1, 33, -122, 4))
  hotel(1, 33, -168, 32, 21, 6, 7)
  billboard(-1, 23, -47, 14, 13)
  billboard(1, 24, -96, 6)
  measure('Pißwasser', () => drinkBoard(-1, 23.5, -144))
  palmLine(
    -1,
    [
      [8, 15],
      [22, 12],
      [29, 18],
      [55, 14],
      [61, 9],
      [91, 5.85],
      [105, 18],
      [112, 13],
      [120, 16],
      [155, 12],
      [167, 17],
      [183, 13],
    ],
    0,
  )
  palmLine(
    1,
    [
      [11, 12],
      [26, 17],
      [37, 12],
      [56, 18],
      [67, 14],
      [72, 13],
      [110, 18],
      [123, 15],
      [138, 13],
      [154, 16],
      [168, 11],
      [183, 17],
    ],
    3,
  )
  for (let side of [-1, 1])
    for (let j = 0; j < 9; j++)
      avenuePalm(side * 30, side < 0 && j === 4 ? -102 : -10 - 21 * j, range(6, 12), -2.4, true)
}
function marina() {
  for (const side of [-1, 1]) {
    bay(side)
    promenade(side, 22, 'bay')
    box(0, side * 173, -3.01, -96, 104, 1.37, 192)
    box(17, side * 121, -2.8, -96, 0.15, 0.13, 192)
    backdrop(side, 144, 6, 9, 27)
    backdrop(side, 193, 5, 13, 38)
  }
  wheel(1, 52, -86, 24)
  jetty(1, 22, 50, -85)
  for (const side of [-1, 1]) {
    const positions = side === 1 ? [20, 137, 169] : [18, 51, 86, 124, 165]
    for (const [i, q] of positions.entries()) {
      jetty(side, 22, 59, -q)
      yacht(side, 41, -q + 6, range(0.74, 1.18), i % 3 !== 0)
      const size = range(0.84, 1.22)
      // Sloops at those four berths belong to the animated marina rig.
      if (!((side === -1 && [0, 2, 4].includes(i)) || (side === 1 && i === 1))) yacht(side, 40, -q - 7, size)
    }
  }
  billboard(-1, 29, -72, 10, 15)
  measure('Sprunk', () => drinkBoard(1, 25.7, -35))
  palmLine(
    -1,
    [
      [9, 13],
      [20, 12],
      [35, 18],
      [45, 15],
      [86, 13],
      [108, 15],
      [126, 11],
      [141, 13],
      [156, 16],
      [180, 12],
    ],
    1,
  )
  palmLine(
    1,
    [
      [11, 15],
      [32, 11],
      [75, 10],
      [95, 12],
      [115, 16],
      [128, 14],
      [169, 16],
      [180, 11],
    ],
    2,
  )
}
function center() {
  for (let side of [-1, 1]) {
    promenade(side, 172, 'city')
    backdrop(side, 129, 6, 10, 38)
    backdrop(side, 83, 5, 10, 29)
    for (let j = 0; j < 4; j++) {
      const i = side === 1 ? j : 3 - j
      const z = -24 - j * 48
      const facade = side === 1 && j === 0 ? cornerTerraces : undefined
      const before = facade ? count() : 0
      tower(side * 46, z, range(21, 28), range(26, 36), pick([13, 18, 23, 29, 33]), i, true, facade)
      const p = outline(side * 46, z, 32, 41, 3, 4)
      wall('resort', p, -2.4, 7.8, 0, 0, 1 / 32, 0.25)
      slab(1, p, 5.4, 0.42, true)
      wall(pick([17, 16, 19, 23]), p, 5.85, 0.15)
      if (side < 0 && j === 1) measure('Burger Shot', () => diner(side, z))
      if (side > 0 && j === 2) measure('Cluckin Bell', () => diner(side, z))
      if (facade) {
        hotelLobby(side * 46, z)
        console.log('Downtown entrance tower with podium:', count() - before, 'triangles')
      }
      for (let k = 0; k < 3; k++) {
        const shopCorner = ((side < 0 && j === 1) || (side > 0 && j === 2)) && k === 2
        avenuePalm(side * 28, z - 14 + 14 * k - (shopCorner ? 4.9 : 0), range(8, 13), -2.4, true)
      }
    }
  }
  skywalk(-1, -48, 16.1)
  skywalk(1, -144, 19.6)
  billboard(1, 24.9, -38, 13, 14)
  billboard(-1, 23.5, -100, 15, 15)
  billboard(1, 24.9, -169, 3, 13)
  palmLine(
    -1,
    [
      [8, 17],
      [25, 14],
      [39, 16],
      [55, 14],
      [68, 18],
      [73, 14],
      [111, 16],
      [127, 12],
      [146, 17],
      [160, 12],
      [181, 18],
    ],
    1,
  )
  palmLine(
    1,
    [
      [13, 12],
      [18, 16],
      [49, 12],
      [63, 18],
      [77, 14],
      [92, 13],
      [110, 18],
      [123, 15],
      [127, 13],
      [138, 16],
      [181, 14],
    ],
    2,
  )
}
function port() {
  bay(1)
  promenade(1, 22, 'bay')
  box(0, 183, -3.1, -96, 98, 1.4, 192)
  box(17, 134, -2.8, -96, 0.16, 0.16, 192)
  backdrop(1, 156, 6, 8, 22)
  liner(79, -96)
  measure('Malibu Club', malibu)
  measure('Ocean View', oceanView)
  for (let j = 0; j < 3; j++) jetty(1, 22, 60, -30 - j * 63)
  palmLine(
    1,
    [
      [14, 14],
      [36, 11],
      [83, 12],
      [126, 11],
      [170, 14],
    ],
    2,
  )

  promenade(-1, 38, 'bay')
  bay(-1)
  box(0, -180, -3.1, -96, 93, 1.4, 192)
  backdrop(-1, 195, 4, 3, 9)
  gantry(-43, 41)
  gantry(-135, 52)
  lighthouse(-29, -89)
  for (let i = 0; i < 4; i++) {
    const z = [-16, -54, -129, -171][i]
    jetty(-1, 38, 77, z)
    yacht(-1, 55, z - 7, 1.21, i % 2 === 0)
  }
  billboard(-1, 24, -153, 4, 12)
  palmLine(
    -1,
    [
      [5, 16],
      [22, 13],
      [42, 18],
      [62, 10],
      [73, 15],
      [106, 17],
      [123, 13],
      [138, 9],
      [159, 15],
      [183, 12],
    ],
    2,
  )
}
const layouts = [deco, marina, center, port]
for (let i = 0; i < layouts.length; i++) {
  if (process.argv[2] && Number(process.argv[2]) !== i) continue
  reset(i)
  district = i
  roadside = secondRow = 0
  layouts[i]()
  console.log('Palms', { district, roadside, secondRow })
  await save(i)
  await horizon(i)
}

if (!process.argv[2] || process.argv[2] === 'fixtures') await fixtures()
