// Sample assemblies before batching, in isolation, for reproducible object-level counts.
import { count, reset } from './mesh.mjs'
import { hotelLobby } from './lobby.mjs'
import { palm, planting } from './botany.mjs'
import { hotel, club, tower, billboard, flamingo } from './architecture.mjs'
import { liner, lighthouse, gantry } from './port.mjs'
import { jetty, yacht, wheel, wheelRotor, sloop } from './marina.mjs'
const examples = [
  [palm, 19, -75, 17],
  [palm, 19, -75, 17, -2.4, false, 17],
  [palm, 19, -75, 15, -2.4, true],
  [planting, 19, -75, 6],
  [hotel, -1, 32, -24, 34, 21, 4, 0],
  [hotel, -1, 36, -68, 37, 22, 6, 1],
  [hotel, -1, 34, -161, 43, 23, 5, 4],
  [hotel, 1, 35, -29, 40, 18, 5, 2],
  [hotel, 1, 33, -122, 39, 22, 4, 5],
  [hotel, 1, 33, -168, 32, 21, 6, 7],
  [club, 1, 32, -76, 36, 9],
  [club, -1, 32, -113, 34, 8],
  [flamingo, -27.0, 2.55, -96.6],
  [hotelLobby, 46, -24],
  [tower, 46, -72, 24, 34, 23, 1, true],
  [tower, 46, -72, 24, 34, 23, 1, false],
  [billboard, -1, 23, -47, 14, 13],
  [liner, 79, -96],
  [lighthouse, -29, -89],
  [gantry, -43, 41],
  [jetty, 1, 22, 59, -18],
  [yacht, 1, 40, -18, 1, true],
  [yacht, 1, 40, -18, 1, false],
  [sloop, 1, 40, -18, 1],
  [wheelRotor],
  [wheel, 1, 52, -86, 24],
]
for (const [fn, ...params] of examples) {
  reset(0)
  fn(...params)
  console.log(fn.name, params.join(' '), count())
}
