// Use the pinned RaySynapse importer before shipping. Its pack contains
// the rig, UVs, material slots and decoded maps. No geometry is simplified.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { createServer } from 'vite'
import { createHash } from 'node:crypto'
const data = JSON.parse(readFileSync('public/cars/manifest.json'))
const files = [...data.players, ...data.traffic]
  .map((c) => c.file)
  .concat(data.traffic.map((c) => c.id + '-far.glb'))
const version = JSON.parse(readFileSync('node_modules/raysynapse/package.json')).version
const dst = 'public/fleet/'
mkdirSync(dst, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 5295, strictPort: true, hmr: false, watch: null },
})
await server.listen()
const b = await chromium.launch({ channel: 'chrome' })
try {
  const subset = process.argv.slice(2)
  const listing = subset.length ? JSON.parse(readFileSync(dst + 'index.json')) : { version, assets: {} }
  if (version !== listing.version) throw Error('RaySynapse changed. Rebuild all models.')
  if (subset.some((id) => !files.includes(id + '.glb'))) throw Error('Unknown vehicle ID')
  for (const name of files) {
    if (!subset.length || subset.includes(name.slice(0, -4))) continue
    const hash = createHash('sha256')
      .update(readFileSync('public/cars/' + name))
      .digest('hex')
    if (hash !== listing.assets[name]?.sha256) throw Error('Repack ' + name + ' too')
  }
  const page = await b.newPage()
  await page.goto('http://127.0.0.1:5295/cars/manifest.json')
  await page.route('**/store-fleet/*', async (route) => {
    const req = route.request(),
      name = req.url().split('/').pop(),
      bytes = req.postDataBuffer()
    if (!files.includes(name) || !['SKIN', 'SCEN'].includes(bytes.subarray(0, 4).toString()))
      return route.abort()
    const slug = name.replace('.glb', '.rsbin')
    const archive = gzipSync(bytes, { level: 3 })
    writeFileSync(dst + slug + '.tmp', archive)
    renameSync(dst + slug + '.tmp', dst + slug)
    listing.assets[name] = {
      file: slug,
      size: archive.length,
      sha256: createHash('sha256')
        .update(readFileSync('public/cars/' + name))
        .digest('hex'),
    }
    console.log(name, bytes.length, archive.length)
    await route.fulfill({ status: 200, body: 'ok' })
  })
  for (const name of files.filter((f) => !subset.length || subset.includes(f.slice(0, -4))))
    await page.evaluate(async (name) => {
      const { importModel } = await import('/engine/importer.js')
      const res = await fetch('/cars/' + name)
      const { bytes } = await importModel(
        new Uint8Array(await res.arrayBuffer()),
        name,
        res.url,
        undefined,
        [],
      )
      await fetch('/store-fleet/' + name, { method: 'POST', body: bytes })
    }, name)
  writeFileSync(dst + 'index.json', JSON.stringify(listing, null, 2))
} finally {
  await b.close()
  await server.close()
}
