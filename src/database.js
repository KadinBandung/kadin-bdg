import { readFile } from 'node:fs/promises'
import { getCACertificates } from 'node:tls'
import { createClient } from '@libsql/client'
import { LibsqlDialect } from '@libsql/kysely-libsql'
import { PostgresDialect } from 'kysely'
import pg from 'pg'
import { databaseUrl, postgres } from './config.js'
import { chairInstagram, initialArticles } from './content.js'

const postgresUrl = postgres ? new URL(databaseUrl) : null
const remotePostgres = postgresUrl && !['localhost', '127.0.0.1', '[::1]'].includes(postgresUrl.hostname)
const certificate = process.env.SUPABASE_DB_CA?.replaceAll('\\n', '\n')
if (remotePostgres) {
  for (const option of ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey']) {
    postgresUrl.searchParams.delete(option)
  }
}
const pool = postgresUrl && new pg.Pool({
  connectionString: postgresUrl.href,
  ssl: remotePostgres ? {
    rejectUnauthorized: true,
    ca: certificate ? [...getCACertificates('default'), certificate] : undefined,
  } : undefined,
  max: process.env.VERCEL ? 1 : 4,
  idleTimeoutMillis: 5000,
  connectionTimeoutMillis: 5000,
})
pool?.on('error', (error) => console.error('Koneksi PostgreSQL:', error.code ?? error.name))
const sqlite = postgres ? null : createClient({ url: databaseUrl, authToken: process.env.DATABASE_AUTH_TOKEN })
const namespace = postgres ? 'kadin' : 'main'
const seededArticlesKey = 'initial_articles_seeded'

export const authDatabase = postgres
  ? { dialect: new PostgresDialect({ pool }), type: 'postgres', schemaName: namespace }
  : { dialect: new LibsqlDialect({ client: sqlite }), type: 'sqlite' }

export const tables = Object.freeze({
  user: `${namespace}."user"`,
  settings: `${namespace}.settings`,
  periods: `${namespace}.periods`,
  officials: `${namespace}.officials`,
  articles: `${namespace}.articles`,
  articleCovers: `${namespace}.article_covers`,
  coverUploads: `${namespace}.article_cover_uploads`,
  applications: `${namespace}.applications`,
  applicationTactlinkQrs: `${namespace}.application_tactlink_qrs`,
})

export async function query(sql, args = []) {
  return pool ? pool.query(sql, args) : sqlite.execute({ sql, args })
}

export async function writeBatch(statements) {
  if (!pool) return sqlite.batch(statements, 'write')
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    for (const { sql, args } of statements) await client.query(sql, args)
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    client.release(error)
    throw error
  }
  client.release()
}

export async function closeDatabase() {
  if (pool) await pool.end()
  else sqlite.close()
}

export async function rows(sql, args) {
  return (await query(sql, args)).rows
}

export async function one(sql, args) {
  return (await rows(sql, args))[0]
}

export async function initialize(migrateAuth) {
  if (pool) {
    await pool.query(await readFile(new URL('../database/supabase.sql', import.meta.url), 'utf8'))
  } else {
    await migrateAuth()
    await sqlite.executeMultiple(await readFile(new URL('../database/schema.sql', import.meta.url), 'utf8'))
    const migration = await sqlite.transaction('write')
    try {
      const columns = await migration.execute('PRAGMA table_info(applications)')
      if (!columns.rows.some(({ name }) => name === 'decision')) {
        await migration.execute("ALTER TABLE applications ADD COLUMN decision TEXT CHECK (decision IN ('Disetujui', 'Ditolak'))")
      }
      await migration.commit()
    } finally {
      migration.close()
    }
  }
  await writeBatch([
    { sql: `INSERT INTO ${tables.settings} (key, value) VALUES ($1, $2) ON CONFLICT DO NOTHING`, args: ['tactlink', '1'] },
    { sql: `INSERT INTO ${tables.periods} (id, start_year, end_year) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, args: ['2026-2031', 2026, 2031] },
    { sql: `INSERT INTO ${tables.settings} (key, value) VALUES ($1, $2) ON CONFLICT DO NOTHING`, args: ['active_period', '2026-2031'] },
    {
      sql: `INSERT INTO ${tables.officials} (id, period_id, name, title, division, instagram) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
      args: ['herwin-muchtar', '2026-2031', 'Herwin Muchtar', 'Ketua Umum', 'Ketua Umum', chairInstagram],
    },
    {
      sql: `INSERT INTO ${tables.settings} (key, value) VALUES ($1, '0') ON CONFLICT DO NOTHING`,
      args: [seededArticlesKey],
    },
    ...initialArticles.map((article) => ({
      sql: `INSERT INTO ${tables.articles} (id, title, body, media_url, featured_style, published_at)
            SELECT $1, $2, $3, $4, $5, $6
            WHERE EXISTS (SELECT 1 FROM ${tables.settings} WHERE key = $7 AND value = '0')
            ON CONFLICT DO NOTHING`,
      args: [article.id, article.title, article.body, article.url, article.style, `${article.date}T12:00:00+07:00`, seededArticlesKey],
    })),
    {
      sql: `UPDATE ${tables.settings} SET value = '1' WHERE key = $1 AND value = '0'`,
      args: [seededArticlesKey],
    },
  ])
}

export async function activeLeadership() {
  const period = await one(
    `SELECT p.* FROM ${tables.periods} p JOIN ${tables.settings} s ON s.value = p.id WHERE s.key = 'active_period'`,
  )
  const officials = period
    ? await rows(`SELECT * FROM ${tables.officials} WHERE period_id = $1 ORDER BY division, name`, [period.id])
    : []
  return {
    period,
    officials,
    chair: officials.find((person) => person.title.toLowerCase() === 'ketua umum'),
  }
}

const coverSelect = `COALESCE('/berita/cover/' || uploads.article_id, covers.url) AS cover_url`
const coverJoins = `LEFT JOIN ${tables.articleCovers} covers ON covers.article_id = articles.id
                    LEFT JOIN ${tables.coverUploads} uploads ON uploads.article_id = articles.id`

export async function publishedArticles() {
  return rows(
    `SELECT articles.*, ${coverSelect}
     FROM ${tables.articles} ${coverJoins}
     WHERE published_at IS NOT NULL ORDER BY published_at DESC, articles.id`,
  )
}

export async function articleById(id, publishedOnly = false) {
  return one(
    `SELECT articles.*, ${coverSelect}, covers.url AS external_cover_url, uploads.article_id IS NOT NULL AS has_cover_upload
     FROM ${tables.articles} ${coverJoins}
     WHERE articles.id = $1 AND ($2 = 0 OR articles.published_at IS NOT NULL)`,
    [id, publishedOnly ? 1 : 0],
  )
}

export async function uploadedCover(id, publishedOnly) {
  return one(
    `SELECT uploads.image FROM ${tables.coverUploads} uploads
     JOIN ${tables.articles} articles ON articles.id = uploads.article_id
     WHERE uploads.article_id = $1 AND ($2 = 0 OR articles.published_at IS NOT NULL)`,
    [id, publishedOnly ? 1 : 0],
  )
}

export async function deleteArticle(id) {
  const remove = { sql: `DELETE FROM ${tables.articles} WHERE id = $1`, args: [id] }
  if (!initialArticles.some((article) => article.id === id)) return query(remove.sql, remove.args)
  return writeBatch([
    { sql: `INSERT INTO ${tables.settings} (key, value) VALUES ($1, '1') ON CONFLICT DO NOTHING`, args: [seededArticlesKey] },
    remove,
  ])
}
