import { resolve } from 'node:path'
import express from 'express'
import helmet from 'helmet'
import { toNodeHandler } from 'better-auth/node'
import { appUrl, port, postgres, root } from './config.js'
import { account, auth, migrateAuth, session } from './auth.js'
import { initialize, rows, tables } from './database.js'
import { instagram, instagramIndo, instagramJabar, privacy, profileVideo } from './content.js'
import { embed, localTime } from './forms.js'
import {
  formatDate,
  getCopy,
  getLang,
  localizeArticle,
  localizeGroups,
  localizeOfficial,
  translateTitle,
} from './i18n.js'
import { publicRoutes } from './routes/public.js'
import { memberRoutes } from './routes/member.js'
import { adminRoutes } from './routes/admin.js'

if (!process.env.VERCEL) await initialize(migrateAuth)

function parentPage(path) {
  const [area, section] = path.split('/').filter(Boolean)
  if (!area) return null
  if (area.toLowerCase() === 'berita' && section) return '/berita'
  return /^(daftar|cek-pengajuan|masuk|akun)$/i.test(area) ? '/#keanggotaan' : '/'
}

function backPage(path, referrer) {
  const fallback = parentPage(path)
  if (!fallback || !referrer) return fallback

  let previous
  try {
    previous = new URL(referrer)
  } catch {
    return fallback
  }

  const route = path.toLowerCase().replace(/\/$/, '')
  const previousRoute = previous.pathname.toLowerCase().replace(/\/$/, '')
  const previousIsAdmin = /^\/admin(?:\/|$)/.test(previousRoute)
  const fromForm = route === '/akun' && /^\/(daftar|cek-pengajuan|masuk)$/.test(previousRoute)
  if (
    previous.origin !== appUrl ||
    previous.pathname.startsWith('//') ||
    previousIsAdmin ||
    previousRoute === route ||
    (fallback === '/#keanggotaan' && !previousRoute) ||
    fromForm
  ) {
    return fallback
  }

  if (!previousRoute && /^\/berita(?:\/|$)/.test(route)) return '/#berita'
  return previous.pathname + previous.search
}

export const app = express()
const roughNotationKeyframes = "'sha256-a2IHEXu1qFG5AB5vTDZCiFizZFFc0ZNcwdq6s6vt3Og='"
app.disable('x-powered-by')
app.set('view engine', 'ejs')
app.set('views', resolve(root, 'src/views'))
app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: {
      directives: {
        connectSrc: ["'self'", 'https://vitals.vercel-insights.com'],
        frameSrc: ['https://www.instagram.com', 'https://www.youtube-nocookie.com'],
        imgSrc: ["'self'", 'data:', 'https:'],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", roughNotationKeyframes],
        upgradeInsecureRequests: appUrl.startsWith('https:') ? [] : null,
      },
    },
  }),
)
app.use(
  '/assets',
  express.static(resolve(root, 'public/assets'), {
    maxAge: '1h',
    setHeaders(response, file) {
      if (/\.(css|js)$/.test(file)) response.setHeader('Cache-Control', 'no-cache')
    },
  }),
)

for (const name of ['dm-sans', 'newsreader']) {
  app.use(
    `/fonts/${name}`,
    express.static(resolve(root, `node_modules/@fontsource-variable/${name}/files`), {
      maxAge: '30d',
      fallthrough: false,
    }),
  )
}

app.get('/lenis.js', (_req, res) => res.sendFile(resolve(root, 'node_modules/lenis/dist/lenis.mjs')))
app.get('/lenis.css', (_req, res) => res.sendFile(resolve(root, 'node_modules/lenis/dist/lenis.css')))
app.get('/rough-notation.js', (_req, res) => res.sendFile(resolve(root, 'node_modules/rough-notation/lib/rough-notation.esm.js')))
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.get('origin') !== appUrl) {
    return res.status(403).send('Permintaan harus berasal dari situs ini.')
  }
  next()
})
app.all(['/api/auth/sign-up/email', '/api/auth/sign-in/email'], (_req, res) => res.sendStatus(404))
app.all('/api/auth/*path', toNodeHandler(auth))
app.use(express.urlencoded({ extended: false, limit: '64kb' }))
app.use(async (req, res, next) => {
  const adminPage = /^\/admin(?:\/|$)/i.test(req.path)
  const current = await session(req, adminPage)
  const settings = await rows(`SELECT key, value FROM ${tables.settings} WHERE key IN ('tactlink', 'tactlink_registration')`)
  const lang = getLang(req)
  const t = getCopy(lang)
  res.locals = {
    ...res.locals,
    path: req.path,
    adminPage,
    lang,
    t,
    translateTitle: (value) => translateTitle(value, lang),
    localizeArticle: (article) => localizeArticle(article, lang),
    localizeOfficial: (person) => localizeOfficial(person, lang),
    localizeGroups: (groups) => localizeGroups(groups, lang),
    backHref: adminPage ? null : backPage(req.path, req.get('referer')),
    user: current?.user,
    credit: settings.some(({ key, value }) => key === 'tactlink' && value === '1'),
    registrationTactlink: settings.some(({ key, value }) => key === 'tactlink_registration' && value === '1'),
    vercelAnalytics: Boolean(process.env.VERCEL),
    instagram,
    instagramJabar,
    instagramIndo,
    privacy,
    profileVideo,
    embed,
    date: (value) => formatDate(value, lang, localTime),
  }
  if (current || /^\/(admin|akun|masuk|daftar|cek-pengajuan)/.test(req.path)) res.set('Cache-Control', 'no-store')
  next()
})
app.get('/bahasa', (req, res) => {
  const lang = req.query.lang === 'en' ? 'en' : 'id'
  const rawNext = typeof req.query.next === 'string' ? req.query.next : '/'
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/'
  res.setHeader('Set-Cookie', `kadin_lang=${lang}; Path=/; Max-Age=31536000; SameSite=Lax`)
  res.redirect(303, safeNext)
})
app.use(publicRoutes, memberRoutes)
app.use('/admin', adminRoutes)
app.post('/keluar', async (req, res) => {
  if (res.locals.user) await account(req, res, 'signOut', {})
  res.redirect(303, '/')
})
app.use((req, res) => {
  const t = res.locals.t || getCopy(getLang(req))
  res
    .status(404)
    .render('message', {
      title: t.messages.notFoundTitle,
      message: t.messages.notFoundBody,
    })
})
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  const t = res.locals.t || getCopy(getLang(req))
  const status = [400, 413].includes(error.status) ? error.status : 500
  if (status === 500) console.error('Kesalahan server:', error.name, error.code ?? '')
  res
    .status(status)
    .render('message', { title: t.messages.serverErrorTitle, message: t.messages.serverErrorBody })
})

if (!process.env.VERCEL) {
  app.listen(port, '127.0.0.1', () => {
    console.log(`KADIN Kota Bandung · ${appUrl} · ${postgres ? 'PostgreSQL' : 'SQLite lokal'}`)
  })
}

export default app
