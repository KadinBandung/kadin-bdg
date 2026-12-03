import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'

for (const path of ['.env', '.env.local']) {
  if (existsSync(path)) loadEnvFile(path)
}
