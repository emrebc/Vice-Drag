import { defineConfig } from 'vite'
import { cpSync } from 'node:fs'
// Keep the WebAssembly runtime, its worker, importers and shader packs together.
const source = 'node_modules/raysynapse/'
cpSync(source + 'dist', 'public/engine', { recursive: true })
for (const file of ['LICENSE', 'NOTICES.md', 'licenses'])
  cpSync(source + file, 'public/engine/' + file, { recursive: true })
export default defineConfig({
  base: './',
  optimizeDeps: { exclude: ['raysynapse'] },
  server: { watch: { ignored: ['**/.local/**', '**/public/engine/**'] } },
})
