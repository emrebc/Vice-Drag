// Run after QUALITY=medium CLOSEUPS=all node tools/world/check.mjs.
import sharp from 'sharp'
const shots = [
  ['flamingo', 'Flamingo'],
  ['clock', 'Solara'],
  ['palmetto', 'Palmetto'],
  ['laguna', 'Laguna'],
  ['orbit', 'Orbit'],
  ['palm', 'Ocean Drive'],
  ['bay', 'Bahía Marina'],
  ['wheel', 'Biscayne Bay'],
  ['towers', 'Downtown'],
  ['liner', 'Port Azure'],
  ['cabins', 'Yolcu gemisi'],
  ['beaconB', 'Deniz feneri'],
]
const w = 768,
  h = 432,
  space = 16,
  width = w * 3 + space * 4,
  height = 132 + (h + 53) * 4
const composites = []
let text =
  '<text x="18" y="74" font-size="52" font-weight="800" font-style="italic" fill="#FF4D94">VICE DRAG</text><text x="357" y="74" font-size="39" font-weight="700" fill="#fafaff">Gece kıyısı</text><text x="' +
  (width - 19) +
  '" y="72" font-size="26" text-anchor="end" fill="#53edeb">RaySynapse   /   WebGPU   /   1920 × 1080</text>'
for (const [i, [name, label]] of shots.entries()) {
  const left = space + (i % 3) * (w + space),
    top = 110 + Math.floor(i / 3) * (h + 53)
  const input = await sharp('.local/world/detail-' + name + '.jpg')
    .resize(w, h)
    .toBuffer()
  composites.push({ input, left, top })
  text +=
    '<text x="' +
    left +
    '" y="' +
    (top + h + 32) +
    '" font-size="23"><tspan fill="#56d7ea" font-weight="700">' +
    String(i + 1).padStart(2, '0') +
    '</tspan><tspan dx="14" fill="#f4f6ff">' +
    label +
    '</tspan></text>'
}
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="' +
  width +
  '" height="' +
  height +
  '"><g font-family="Arial, sans-serif">' +
  text +
  '</g></svg>'
composites.push({ input: Buffer.from(svg), left: 0, top: 0 })
await sharp({ create: { width, height, channels: 3, background: '#0d1122' } })
  .composite(composites)
  .jpeg({ quality: 94, chromaSubsampling: '4:4:4' })
  .toFile('docs/world-details.jpg')
