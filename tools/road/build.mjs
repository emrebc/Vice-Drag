import { deck } from './deck.mjs'
import { mkdir } from 'node:fs/promises'
await mkdir('public/road', { recursive: true })
const build = process.argv.slice(2)
if (!build.length || build.includes('deck')) {
  const g = await deck()
  await g.export('public/road/deck.glb')
}
for (let i = 0; i < 6; i++) {
  if (build.length && !build.includes(i.toString())) continue
  const { landmark } = await import('./landmark.mjs')
  const g = await landmark(i)
  await g.export('public/road/' + i + '.glb')
}
