import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../', import.meta.url))
export const port = Number(process.env.PORT || 3000)
export const appUrl = new URL(process.env.APP_URL || `http://127.0.0.1:${port}`).origin
const local = resolve(root, '.local')
const hosted = Boolean(process.env.VERCEL)
export const databaseUrl =
  process.env.DATABASE_URL || `file:${resolve(local, 'kadin.db').replaceAll('\\', '/')}`
export const postgres = /^postgres(?:ql)?:\/\//i.test(databaseUrl)

if (hosted && (!postgres || !process.env.BETTER_AUTH_SECRET || !process.env.APP_URL)) {
  throw new Error('Vercel requires a PostgreSQL DATABASE_URL, APP_URL, and BETTER_AUTH_SECRET.')
}

if (!hosted) mkdirSync(local, { recursive: true })

function localSecret() {
  const path = resolve(local, 'auth-secret')
  try {
    writeFileSync(path, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  return readFileSync(path, 'utf8')
}

export const secret = process.env.BETTER_AUTH_SECRET || localSecret()
