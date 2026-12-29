// Optional authoring inputs only. Gameplay uses the prepared GLBs in public/cars.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { catalog } from './catalog.mjs'
const checksums = {
  cx5: 'dd683a90f09d1f20ee367db67b6022d6869f5e5324de84b223158d48cd33774c',
  q7: '8f40bd0d2fc6028c8e20dc7ad23cb39084ecf97ac2d730262b95cd9518e87ec9',
  golf: '5e74c02ae6ad0fb7fe765ae01f593d5ddeadd3e6a68099d6ee743951e4d3d94d',
  ranger: '386e6500f242aaf7fa4665b6a36f21581b433633938107f986426021e6665ee4',
  taxi: 'c67595439490ab12e63de88b684a943a65eaf57ff57d77d9b248dca062a6d6bb',
  hellcat: '36156de02d4fa9dfe820cf07ae50f8695faacc368af84faa2c45eb57a5ef63db',
  scania: '8c966caf7ecb454a5e7a5c5dc99a2828591f7a4666e46d2b47d402dec2d9f7a8',
  sprinter: 'd3305b4552c4044a881d1aa99b18a7823fb5f45d6e04a32b6ea9d629ff2f7c29',
  r34: '5d84aad5531b2a31d8682a105bc39652c87d2d1529fd56dca39eb1d289884116',
  r35: 'a1d229c7da94733fd996176e52eb87612e42c961ec0f03d829a942a66413762a',
  supra: 'f38f916a39e8206c4a729d5631e0ebc5f6d566261cecd7190094640c16fd0757',
  m3gtr: '6c4a9cb801f74323a1b8f4d0532da7359765b8e25b9f63e8f04672f1862fb7c0',
  '350z': 'ab40d72fa94139f601310c03918dd3dd6783642535dd9cd1b8c13d4fc01f6971',
}
const notices = readFileSync('public/cars/NOTICE.txt', 'utf8').split('\n\n')
const selection = process.argv.slice(2)
mkdirSync('.local/cars', { recursive: true })
for (const id of selection.length ? selection : Object.keys(checksums)) {
  const sha = checksums[id]
  if (!sha) throw Error('Use one of ' + Object.keys(checksums).join(', '))
  const source = catalog.find((c) => c[0] === id)[4]
  const path = notices.find((s) => s.startsWith(id + '.glb ')).split('\n')[2]
  if (!/^glbs\/000-\d{3}\/[a-f0-9]{32}\.glb$/.test(path) || !path.includes('/' + source))
    throw Error('Missing archive path for ' + id)
  const file = '.local/cars/' + source + '.glb'
  const cached = existsSync(file)
  let bytes
  if (cached) bytes = readFileSync(file)
  else {
    const response = await fetch('https://huggingface.co/datasets/allenai/objaverse/resolve/main/' + path, {
      signal: AbortSignal.timeout(180000),
    })
    if (!response.ok) throw Error('Download failed ' + response.status + ' for ' + id)
    bytes = Buffer.from(await response.arrayBuffer())
  }
  if (createHash('sha256').update(bytes).digest('hex') !== sha)
    throw Error('Unexpected source version for ' + file)
  if (!cached) writeFileSync(file, bytes, { flag: 'wx' })
  console.log(id, 'verified', file)
}
