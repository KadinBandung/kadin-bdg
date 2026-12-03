import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { auth, migrateAuth } from '../src/auth.js'
import { postgres } from '../src/config.js'
import { closeDatabase, initialize, one, query, tables } from '../src/database.js'

const input = createInterface({ input: stdin, output: stdout })
try {
  if (postgres) throw new Error('Untuk Supabase, gunakan Authentication → Users dan ikuti langkah penautan admin di README.')
  await initialize(migrateAuth)
  const email = (process.env.ADMIN_EMAIL || (await input.question('Email admin: '))).trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD
  if (!email || !password || password.length < 12)
    throw new Error('Atur ADMIN_PASSWORD dengan minimal 12 karakter sebelum menjalankan perintah.')
  if (await one(`SELECT id FROM ${tables.user} WHERE email = $1`, [email]))
    throw new Error('Email itu sudah terdaftar.')
  const result = await auth.api.signUpEmail({ body: { name: 'Sekretariat KADIN', email, password } })
  await query(`UPDATE ${tables.user} SET role = $1 WHERE id = $2`, ['admin', result.user.id])
  stdout.write('Akun admin sudah dibuat.\n')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  input.close()
  await closeDatabase()
}
