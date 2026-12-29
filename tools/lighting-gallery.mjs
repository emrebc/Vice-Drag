// Assemble uncropped-colour RaySynapse test frames. Every pair uses the
// identical camera, vehicle, steering input, route and phase of qa-vehicles.
import sharp from 'sharp'
import { mkdirSync, readFileSync } from 'node:fs'
const fleet = JSON.parse(readFileSync('public/cars/manifest.json'))
const vehicles = [...fleet.players, ...fleet.traffic]
const source = '.local/qa-vehicles/',
  target = 'docs/lighting/'
const current = process.env.TURN || 'final',
  old = process.env.BEFORE
mkdirSync(target, { recursive: true })
async function board(title, file, rows, cols, cw = 604) {
  const pad = 26,
    gap = 6,
    header = 117,
    cap = 40,
    ch = Math.round(cw * 0.37)
  const width = cw * cols.length + gap * (cols.length - 1) + 2 * pad
  const height = header + rows.length * (cap + ch) + pad
  const parts = []
  const labels = []
  const text = (x, y, size, fill, str) =>
    labels.push(
      '<text x="' +
        x +
        '" y="' +
        y +
        '" font-family="Helvetica Neue,Helvetica,Arial,sans-serif" font-size="' +
        size +
        '" font-weight="bold" fill="' +
        fill +
        '">' +
        str +
        '</text>',
    )
  text(pad, 38, 17, '#55dfee', 'VICE DRAG     /     NIGHT RUN')
  text(pad, 80, 33, '#f8f9fd', title)
  for (let i = 0; i < cols.length; i++) {
    const [headerTitle, turn, index] = cols[i]
    const left = pad + i * (cw + gap)
    text(left, header - 1, 17, i === cols.length - 1 ? '#ff6e97' : '#afbad0', headerTitle)
    for (const [j, v] of rows.entries()) {
      const top = header + cap + j * (cap + ch)
      if (!i) text(pad, top - 10, 18, '#f8f9fd', v.name)
      const data = await sharp(source + turn + '/' + v.id + '-' + index + '.jpg')
        .extract({ left: 96, top: index === 4 ? 215 : 131, width: 755, height: 279 })
        .resize(cw, ch, { fit: 'fill' })
        .png()
        .toBuffer()
      parts.push({ left, top, input: data })
    }
  }
  parts.push({
    left: 0,
    top: 0,
    input: Buffer.from(
      '<svg width="' +
        width +
        '" height="' +
        height +
        '" xmlns="http://www.w3.org/2000/svg">' +
        labels.join('') +
        '</svg>',
    ),
  })
  await sharp({ create: { width, height, channels: 3, background: '#0a101e' } })
    .composite(parts)
    .jpeg({ quality: 96, chromaSubsampling: '4:4:4' })
    .toFile(target + file + '.jpg')
}
for (let i = 0; i < 4; i++) {
  await board(
    i === 3 ? 'Trafikte far ve fren ışıkları' : 'Far ve fren ışıkları    /    0' + (i + 1),
    'fleet-' + (i + 1),
    vehicles.slice(i * 4, i * 4 + 4),
    [
      ['ÖN FAR', current, 4],
      ['PARK', current, 1],
      ['FREN', current, 2],
    ],
  )
}
if (old) {
  const ids = ['r34', 'r35', 'supra', 'm3gtr', 'porsche']
  const group = ids.map((id) => vehicles.find((c) => c.id === id))
  await board('Arka aydınlatma', 'rear', group, [
    ['ÖNCE    /    PARK', old, 1],
    ['ŞİMDİ    /    PARK', current, 1],
    ['ŞİMDİ    /    FREN', current, 2],
  ])
  await board(
    'Ön aydınlatma',
    'front',
    group,
    [
      ['ÖNCE', old, 4],
      ['ŞİMDİ', current, 4],
    ],
    717,
  )
}
