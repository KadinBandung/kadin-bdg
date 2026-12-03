import { betterAuth } from 'better-auth'
import { createAuthEndpoint } from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'
import { getMigrations } from 'better-auth/db/migration'
import { fromNodeHeaders } from 'better-auth/node'
import { appUrl, postgres, secret } from './config.js'
import { authDatabase, one, tables } from './database.js'
import { field } from './forms.js'
import { verifySupabasePassword } from './supabase-auth.js'

const attempts = new Map()
const adminSessionAge = 8 * 60 * 60 * 1000

const supabaseAdmin = {
  id: 'supabase-admin',
  endpoints: {
    createSupabaseAdminSession: createAuthEndpoint.serverOnly({ method: 'POST' }, async (ctx) => {
      const { email, supabaseUserId } = ctx.body
      const admin = await one(
        `SELECT id FROM ${tables.user} WHERE email = $1 AND supabase_user_id = $2 AND role = 'admin'`,
        [email, supabaseUserId],
      )
      const user = admin && await ctx.context.internalAdapter.findUserById(admin.id)
      if (user?.role !== 'admin') return ctx.json({ signedIn: false })

      const session = await ctx.context.internalAdapter.createSession(user.id, true, { supabaseAdminId: supabaseUserId })
      if (!session) return ctx.json({ signedIn: false })
      await setSessionCookie(ctx, { session, user }, true)
      return ctx.json({ signedIn: true })
    }),
  },
}

const authOptions = {
  appName: 'KADIN Kota Bandung',
  baseURL: appUrl,
  secret,
  database: authDatabase,
  emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
  user: {
    additionalFields: { role: { type: 'string', input: false, defaultValue: 'member', required: true } },
  },
  ...(postgres && {
    session: {
      additionalFields: { supabaseAdminId: { type: 'string', fieldName: 'supabase_admin_id', input: false, required: false } },
    },
  }),
  rateLimit: { enabled: true, window: 60, max: 30 },
  advanced: { useSecureCookies: appUrl.startsWith('https:') },
}

export const auth = betterAuth(authOptions)
const adminAuth = betterAuth({
  ...authOptions,
  ...(postgres && { plugins: [supabaseAdmin] }),
  advanced: {
    ...authOptions.advanced,
    cookiePrefix: 'kadin-admin',
    defaultCookieAttributes: { path: '/admin' },
  },
})

export async function migrateAuth() {
  const migrations = await getMigrations(auth.options)
  await migrations.runMigrations()
}

export async function session(req, adminPage) {
  const identity = adminPage ? adminAuth : auth
  const current = await identity.api.getSession({ headers: fromNodeHeaders(req.headers) })
  if (current?.user.role !== (adminPage ? 'admin' : 'member')) return null
  if (!adminPage || !postgres) return current

  const { supabaseAdminId, createdAt } = current.session
  if (!supabaseAdminId || !(Date.now() - new Date(createdAt).getTime() < adminSessionAge)) return null

  const linked = await one(
    `SELECT id FROM ${tables.user} WHERE id = $1 AND supabase_user_id = $2 AND role = 'admin'`,
    [current.user.id, supabaseAdminId],
  )
  return linked ? current : null
}

export async function account(req, res, action, body) {
  const identity = res.locals.adminPage ? adminAuth : auth
  const response = await identity.api[action]({
    body,
    headers: fromNodeHeaders(req.headers),
    asResponse: true,
  })
  if (!response.ok) return null
  for (const cookie of response.headers.getSetCookie()) res.append('Set-Cookie', cookie)
  return response.json()
}

export function limitAuth(req, res, next) {
  const now = Date.now()
  for (const [address, record] of attempts) if (record.expires <= now) attempts.delete(address)
  const record = attempts.get(req.ip) ?? { count: 0, expires: now + 60_000 }
  if (record.count >= 10)
    return res.status(429).render('message', {
      title: res.locals.lang === 'en' ? 'Please wait a moment' : 'Coba lagi sebentar',
      message:
        res.locals.lang === 'en'
          ? 'Too many attempts. Please wait one minute before trying again.'
          : 'Terlalu banyak percobaan. Tunggu satu menit sebelum mencoba lagi.',
    })
  record.count++
  attempts.set(req.ip, record)
  next()
}

export async function signIn(req, res, role) {
  const email = field(req.body, 'email', 254).toLowerCase()
  const password = req.body?.password
  const t = res.locals.t
  const isAdmin = role === 'admin'
  const title = isAdmin ? t.forms.loginAdminTitle : t.info.checkStatus
  const isCheckDialog = !isAdmin && req.get('accept') === 'application/json'
  if (email && typeof password === 'string' && password.length > 0 && password.length <= 128) {
    if (isAdmin && postgres) {
      let supabaseUserId
      try {
        supabaseUserId = await verifySupabasePassword(email, password)
      } catch {
        return res.status(503).render('login', { title, email, error: t.forms.errors.adminAuthUnavailable })
      }
      if (supabaseUserId && (await account(req, res, 'createSupabaseAdminSession', { email, supabaseUserId }))?.signedIn) {
        return res.redirect(303, '/admin')
      }
    } else {
      const user = await one(`SELECT role FROM ${tables.user} WHERE email = $1`, [email])
      if (user?.role === role && (await account(req, res, 'signInEmail', { email, password }))) {
        if (isCheckDialog) return res.status(204).end()
        return res.redirect(303, isAdmin ? '/admin' : '/akun')
      }
    }
  }
  const error = t.forms.errors.authInvalid
  if (isCheckDialog) return res.status(401).json({ error })
  res.status(401).render(isAdmin ? 'login' : 'check-application', { title, email, error })
}
