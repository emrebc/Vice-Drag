import sharp from 'sharp'
import { copyFileSync, mkdirSync } from 'node:fs'
const dir = '.local/flat/'
mkdirSync('docs/flat', { recursive: true })
for (const name of ['reference', 'reference-extra', 'options', 'gas', 'nos']) {
  copyFileSync(dir + 'hud/' + name + '.jpg', 'docs/flat/' + name + '.jpg')
}
for (const k of ['before', 'after']) copyFileSync(dir + k + '/shots.json', 'docs/flat/' + k + '.json')
const montage = []
const width = 838,
  height = 372
for (const [i, [title, file, left, top, w]] of [
  ['Önce   /   Park lambası', 'before/close', 216, 215, 1008],
  ['Sonra   /   Tek ışık şeridi', 'after/close', 216, 215, 1008],
  ['Fren   /   Yan LED ve üst stop', 'after/close-brake', 216, 215, 1008],
  ['150 km/sa üzerinde   /   Kanat açık', 'after/close-up', 216, 215, 1008],
  ['Tam gaz   /   Nitro kapalı', 'after/gas', 301, 348, 838],
  ['Tam gaz   /   Nitro açık', 'after/nitro', 301, 348, 838],
].entries()) {
  const x = 21 + (i % 2) * (width + 12),
    y = 15 + Math.floor(i / 2) * (height + 58)
  const input = await sharp(dir + file + '.png')
    .extract({ left, top, width: w, height: Math.round((height * w) / width) })
    .resize(width, height)
    .png()
    .toBuffer()
  const label = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="830" height="42"><rect x="0" y="7" width="4" height="22" fill="#4fecff"/><text x="16" y="25" fill="#e8f5ff" font-size="21" font-weight="bold" font-family="Arial">' +
      title +
      '</text></svg>',
  )
  montage.push({ input: label, top: y, left: x }, { input, top: y + 42, left: x })
}
await sharp({
  create: { width: width * 2 + 54, height: 3 * (height + 58) + 18, channels: 3, background: '#060b17' },
})
  .composite(montage)
  .jpeg({ quality: 96, chromaSubsampling: '4:4:4' })
  .toFile('docs/flat/porsche.jpg')
// High resolution comparison of the same four attachment points on the 350Z.
const ztiles = []
for (const [i, [title, round, kind]] of [
  ['Önce   /   350Z', 'before', 'close'],
  ['Sonra   /   350Z', 'after', 'close'],
  ['Sola makas   /   Nitro açık', 'after', 'left'],
  ['Sağa makas   /   Nitro açık', 'after', 'right'],
].entries()) {
  const x = 20 + (i % 2) * 855,
    y = 18 + Math.floor(i / 2) * 463
  const area =
    i < 2
      ? { left: 300, top: 226, width: 840, height: 400 }
      : { left: 510, top: 440, width: 420, height: 200 }
  const input = await sharp('.local/z/' + round + '/' + kind + '-on.png')
    .extract(area)
    .resize(840, 400)
    .png()
    .toBuffer()
  const label = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="820" height="42"><rect x="0" y="7" width="4" height="22" fill="#4fecff"/><text x="16" y="25" fill="#e8f5ff" font-size="21" font-weight="bold" font-family="Arial">' +
      title +
      '</text></svg>',
  )
  ztiles.push({ input: label, top: y, left: x }, { input, top: y + 42, left: x })
}
await sharp({ create: { width: 1735, height: 944, channels: 3, background: '#060b17' } })
  .composite(ztiles)
  .jpeg({ quality: 97, chromaSubsampling: '4:4:4' })
  .toFile('docs/flat/350z.jpg')
for (const key of ['before', 'after'])
  copyFileSync('.local/z/' + key + '/shots.json', 'docs/flat/350z-' + key + '.json')
