import { migrateAuth } from '../src/auth.js'
import { closeDatabase, initialize } from '../src/database.js'

try {
  await initialize(migrateAuth)
  process.stdout.write('Schema dan data awal siap.\n')
} catch (error) {
  console.error(error.code ?? error.name)
  process.exitCode = 1
} finally {
  await closeDatabase()
}
