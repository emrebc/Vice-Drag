// Three single-pole monopoles. Keep supplied logos intact in their own
// texture coordinates. The companion panel carries local highway copy.
import sharp from 'sharp'
import { Model } from './mesh.mjs'

const signs = [
  [0, 20, -140, 'ecola.jpg', '#9e0011', '#fc1b2c', 'ICE', 'COLD', 'AVAILABLE AT EVERY STOP'],
  [2, -20, -102, 'eleven.png', '#00634c', '#fd7318', 'OPEN', '24 HRS', 'GAS  /  COFFEE  /  SNACKS'],
  [5, 20, -57, 'ammunation.jpg', '#131e42', '#d12342', 'NEXT', 'EXIT', 'OCEAN DRIVE   /   24 HRS'],
]
const h = 6.7,
  y = 9.5,
  faceZ = 0.172
const headY = 5.82,
  headZ = 1.87,
  throwHeight = 2.45
const setback = headZ - faceZ
const tilt = -Math.atan2(setback, throwHeight)
const linear = Array.from({ length: 256 }, (_, i) =>
  i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
)
const encode = Uint8Array.from({ length: 4097 }, (_, i) => {
  const x = i / 4096
  return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
})

// Project all four asymmetric floodlights in sign space so the two prints
// meet under a continuous wash. Bake in linear light, with a cool sky fill,
// a warm diffuse lobe and a much smaller glint on the vinyl near the foot.
async function floodlitPrint(source, left, width, lamps) {
  const H = 1024,
    W = Math.round((H * width) / h)
  const data = await source.resize(W, H, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer()
  const warm = [1, 0.884, 0.692],
    fill = [0.17, 0.181, 0.225]
  for (let j = 0; j < H; j++) {
    const dy = y - h / 2 - headY + h * (1 - (j + 0.5) / H)
    const distance = Math.hypot(dy, setback)
    // The linear reflector widens the horizontal spread with increasing throw.
    const sigma = 0.39 + 0.235 * distance
    const intensity = 1.24 / (1 + (distance / 4.05) ** 2)
    for (let i = 0; i < W; i++) {
      const x = left + (width * (i + 0.5)) / W
      let incident = 0,
        sheen = 0
      for (const lamp of lamps) {
        const dx = x - lamp
        const lateral = dx / sigma
        incident += intensity * Math.exp(-0.5 * lateral * lateral)
        sheen += 0.075 * Math.exp(-1.36 * dy - 0.62 * lateral * lateral)
      }
      for (let k = 0; k < 3; k++) {
        const index = (j * W + i) * 3 + k
        const radiance = linear[data[index]] * (fill[k] + warm[k] * incident) + warm[k] * sheen
        data[index] = encode[Math.min(4096, Math.round(radiance * 4096))]
      }
    }
  }
  return sharp(data, { raw: { width: W, height: H, channels: 3 } })
    .webp({ lossless: true })
    .toBuffer()
}

for (const [id, center, z, file, bg, accent, first, second, footer] of signs) {
  const g = new Model('Sawgrass Parkway • ' + file)
  const logo = sharp('tools/world/art/' + file)
  const info = await logo.metadata()
  const logoWidth = (h * info.width) / info.height,
    copyWidth = (h * 848) / 700,
    w = logoWidth + copyWidth,
    a = -Math.sign(center) * 0.39
  const lamps = [-3, -1, 1, 3].map((n) => (n * w) / 8)
  const print = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="848" height="700">
  <defs><linearGradient id="a" x1=".2" y1=".1" x2="1" y2="1"><stop stop-color="${bg}"/><stop offset="1" stop-color="#090f1d" stop-opacity=".6"/></linearGradient></defs>
  <path fill="${bg}" d="M0 0h848v700H0z"/>
  <path fill="url(#a)" d="M0 0h848v700H0z"/>
  <path fill="${accent}" d="M648 0h200v700H573L761 82ZM0 0h848v26H0zM0 646h848v54H0z"/>
  <path opacity=".25" fill="white" d="M825 0h23v700H665z"/>
  <g font-family="Arial, Helvetica, sans-serif" font-weight="900" fill="#fffef2" transform="translate(22 0) skewX(-7)">
   <text x="111" y="282" font-size="${first.length > 3 ? 220 : 284}">${first}</text>
   <text x="112" y="493" font-size="${second.length > 4 ? 179 : 222}">${second}</text>
  </g>
  <path stroke="#fff" stroke-width="5" d="M70 537H731"/>
  <text x="72" y="604" font-family="Arial, Helvetica, sans-serif" font-size="38" font-weight="700" letter-spacing="2" fill="white">${footer}</text>
 </svg>`)
  const image = await floodlitPrint(logo, -w / 2, logoWidth, lamps)
  const art = await floodlitPrint(sharp(print, { density: 144 }), logoWidth - w / 2, copyWidth, lamps)
  g.define('art', { albedo: image, unlit: true })
  g.define('copy', { albedo: art, unlit: true })
  g.define('Lights', { emission: 0xffdfb0, strength: 2.3 })
  const black = 0x172032,
    zinc = 0x727982,
    al = 0xadb2be
  function box(col, x, v, b, s, t, d, key = 'Steel') {
    g.box(key, col, x, v, b, s, t, d)
  }
  function rod(col, from, to, r, n = 12) {
    g.bar('Steel', col, from, to, r, n, r, true)
  }
  const post = -Math.sign(center) * 0.7
  box(0x676874, post, -1.14, -0.32, 2.1, 2.8, 2.1, 'Paint')
  rod(zinc, [post, -0.17, -0.32], [post, y, -0.32], 0.438, 36)
  for (const v of [0.18, 0.34, 4.45, 5.3, 5.92])
    rod(black, [post, v, -0.32], [post, v + 0.086, -0.32], v < 1 ? 0.67 : 0.486, 32)
  for (let i = 0; i < 12; i++) {
    const theta = (i * Math.PI) / 6,
      x = post + 0.555 * Math.cos(theta),
      b = -0.32 + 0.555 * Math.sin(theta)
    rod(al, [x, 0.25, b], [x, 0.49, b], 0.046, 6)
  }
  for (let i = 0; i < 21; i++)
    rod(zinc, [post - 0.24, 0.56 + i * 0.285, 0.146], [post + 0.24, 0.56 + i * 0.285, 0.146], 0.017, 8)
  for (const side of [-1, 1])
    rod(al, [post + side * 0.24, 0.36, 0.146], [post + side * 0.24, 6.45, 0.146], 0.032)
  box(black, 0, y, 0, w + 0.19, h + 0.18, 0.31)
  for (let i = 0; i <= 12; i++) {
    const x = -w / 2 + (w * i) / 12
    box(zinc, x, y, -0.255, 0.094, h + 0.35, 0.18)
    if (i < 12) rod(al, [x, 6.38, -0.36], [x + w / 12, 12.62, -0.36], 0.033, 9)
  }
  for (const v of [6.2, 9.5, 12.86]) box(al, 0, v, -0.47, w + 0.32, 0.137, 0.21)
  for (const s of [-1, 1]) {
    box(al, s * (w * 0.5 + 0.07), y, 0.17, 0.11, h + 0.24, 0.127)
    box(zinc, 0, y + s * (h * 0.5 + 0.06), 0.17, w + 0.17, 0.105, 0.128)
    rod(al, [post, 4.48, -0.32], [s * 4.6, 6.19, -0.32], 0.134, 16)
  }
  const panel = (key, l, r) =>
    g.quad(
      key,
      [l, y - h / 2, 0.172],
      [r, y - h / 2, 0.172],
      [r, y + h / 2, 0.172],
      [l, y + h / 2, 0.172],
      0xffffff,
    )
  panel('art', -w / 2, logoWidth - w / 2)
  panel('copy', logoWidth - w / 2, w / 2)
  for (let i = 0; i < 9; i++) box(zinc, 0, 5.94, 0.1 + i * 0.11, w + 0.34, 0.058, 0.071)
  for (let i = 0; i < 9; i++) {
    const x = ((i - 4) * w) / 8
    box(zinc, x, 5.838, 0.36, 0.122, 0.143, 1.49)
    rod(zinc, [x, 5.82, 1.04], [x, 6.49, 1.04], 0.021)
  }
  // Offset the fixtures beyond the service walkway. The reflector looks
  // up and back at the print. Only the slim, diffusing rim faces the road.
  for (const x of lamps) {
    const sin = Math.sin(tilt),
      cos = Math.cos(tilt)
    const at = (u, v, b) => [x + u, headY + cos * v - sin * b, headZ + sin * v + cos * b]
    const part = (col, u, v, b, width, t, depth, key = 'Steel') =>
      g.box(key, col, ...at(u, v, b), width, t, depth, tilt)
    for (const side of [-1, 1]) {
      const support = x + side * 0.27
      box(zinc, support, 5.67, 1.27, 0.067, 0.079, 1.68)
      rod(zinc, [support, 5.69, 1.68], [x, 5.84, 0.85], 0.035)
      rod(al, [support, 5.67, 1.92], at(side * 0.582, -0.084, 0), 0.034)
      rod(zinc, at(side * 0.537, -0.066, 0), at(side * 0.608, -0.066, 0), 0.078, 14)
      rod(al, at(side * 0.608, -0.066, 0), at(side * 0.627, -0.066, 0), 0.044, 6)
    }
    part(black, 0, -0.066, 0, 1.09, 0.171, 0.466)
    for (let k = -4; k <= 4; k++) part(zinc, k * 0.106, -0.174, 0, 0.022, 0.059, 0.355)
    part(al, 0, 0.037, 0, 1.136, 0.06, 0.509)
    part(black, 0, 0.076, 0, 1.084, 0.022, 0.462)
    part(0xfffbea, 0, 0.099, 0, 1.009, 0.032, 0.403, 'Lights')
    part(0xf3dabb, 0, 0.088, 0.227, 0.985, 0.069, 0.076, 'Lights')
    for (const side of [-1, 1]) part(zinc, side * 0.55, 0.112, 0, 0.036, 0.104, 0.502)
  }
  rod(zinc, [-w / 2, 6.48, 1.04], [w / 2, 6.48, 1.04], 0.025)
  for (const b of g.batches.values()) {
    for (const [arr, tx, tz] of [
      [b.vertices, center, z],
      [b.normals, 0, 0],
    ]) {
      for (let i = 0; i < arr.length; i += 3) {
        const X = arr[i],
          Z = arr[i + 2]
        arr[i] = tx + Math.cos(a) * X + Math.sin(a) * Z
        arr[i + 2] = tz - Math.sin(a) * X + Math.cos(a) * Z
      }
    }
  }
  await g.export('public/road/advert-' + id + '.glb')
}
