// Obtain the original CC0 asphalt scans at build time only. Source pages are in docs/ROAD.md.
import { mkdir, stat, rename } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
const exec = promisify(execFile)
export const sources = fileURLToPath(new URL('../../.local/road/source/', import.meta.url))
const kinds = {
  asphalt_04: ['Diffuse', 'nor_gl', 'Rough', 'Displacement'],
  aerial_asphalt_01: ['Diffuse', 'Rough'],
  bitumen: ['Diffuse'],
  concrete_layers_02: ['Diffuse', 'Rough', 'nor_gl'],
}
async function load(key) {
  const data = JSON.parse(
    (await exec('curl', ['-fsSL', 'https://api.polyhaven.com/files/' + key], { maxBuffer: 2e6 })).stdout,
  )
  return Promise.all(
    kinds[key].map(async (map) => {
      const m = data[map]['4k'].jpg
      const dest = join(sources, key + '_' + map + '.jpg')
      if ((await stat(dest).catch(() => null))?.size !== m.size) {
        if (!m.url.startsWith('https://dl.polyhaven.org/file/ph-assets/')) throw Error('Unexpected scan location')
        await exec('curl', ['-fsSL', '--retry', '3', '--max-time', '150', m.url, '-o', dest + '.part'])
        if ((await stat(dest + '.part')).size !== m.size) throw Error('Short file ' + dest)
        await rename(dest + '.part', dest)
      }
      console.log(key, map, m.size)
    }),
  )
}
await mkdir(sources, { recursive: true })
await Promise.all(Object.keys(kinds).map(load))
