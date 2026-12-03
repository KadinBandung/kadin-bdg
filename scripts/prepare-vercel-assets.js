import { copyFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const assets = {
  'lenis.js': 'lenis/dist/lenis.mjs',
  'lenis.css': 'lenis/dist/lenis.css',
  'rough-notation.js': 'rough-notation/lib/rough-notation.esm.js',
  'fonts/dm-sans/dm-sans-latin-wght-normal.woff2': '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  'fonts/newsreader/newsreader-latin-wght-italic.woff2': '@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2',
}

await Promise.all(Object.entries(assets).map(async ([path, source]) => {
  const target = fileURLToPath(new URL(`../public/${path}`, import.meta.url))
  await mkdir(dirname(target), { recursive: true })
  await copyFile(new URL(`../node_modules/${source}`, import.meta.url), target)
}))
