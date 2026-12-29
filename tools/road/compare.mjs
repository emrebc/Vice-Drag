// Place identical, unfiltered play-camera crops below the complete game frames.
import sharp from 'sharp'
const layers = []
for (const [i, tag] of ['original', 'current'].entries()) {
  const frame = sharp('.local/road/' + tag + '-0.png')
  const meta = await frame.metadata()
  if (meta.width !== 1920 || meta.height !== 1080) throw Error('Both screenshots must be 1920×1080')
  const left = i * 1292
  const label = (title, sub, y) => {
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="84">
  <rect height="84" width="1280" fill="#121623"/>
  <rect x="30" y="25" width="6" height="34" rx="2" fill="${i ? '#64e7f7' : '#fc6697'}"/>
  <g font-family="Arial,sans-serif">
   <text x="56" y="53" font-weight="700" font-size="32" fill="#fafaff">${title}</text>
   <text x="1250" y="51" text-anchor="end" font-size="25" fill="#b7c5db">${sub}</text>
  </g></svg>`)
    layers.push({ input: svg, left, top: y })
  }
  label(i ? 'Yeni asfalt' : 'İlk asfalt', i ? '4.096 × 4.096 renk dokusu' : '1.280 × 2.560 renk dokusu', 0)
  layers.push({ input: await frame.clone().resize(1280).png().toBuffer(), left, top: 84 })
  label('Yol yüzeyi', 'Özgün piksel boyutunda aynı kesit', 804)
  layers.push({
    input: await frame.extract({ left: 24, top: 621, width: 1280, height: 459 }).png().toBuffer(),
    left,
    top: 888,
  })
}
await sharp({ create: { width: 2572, height: 1347, channels: 3, background: '#070a13' } })
  .composite(layers)
  .jpeg({ quality: 97, chromaSubsampling: '4:4:4' })
  .toFile('docs/road-compare.jpg')
