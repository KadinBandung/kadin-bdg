import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer as createHttpServer } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { test } from 'node:test'
import { BarcodeFormat, QRCodeWriter } from '@zxing/library'
import pg from 'pg'
import sharp from 'sharp'
import { embed, postLimits } from '../src/forms.js'

test('Embed accepts supported public media and rejects other URLs', () => {
  assert.equal(
    embed('https://www.instagram.com/kadin.kota.bandung/reel/DgK22kNS1-W/').src,
    'https://www.instagram.com/reel/DgK22kNS1-W/embed/',
  )
  assert.equal(embed('https://youtu.be/jY7Se5ecsKM').name, 'YouTube')
  assert.equal(embed('https://www.youtube.com/shorts/jY7Se5ecsKM').source, 'https://youtu.be/jY7Se5ecsKM')
  assert.equal(embed('https://other.example/video'), null)
  assert.equal(embed('https://www.instagram.com/'), null)
})

test('Member review, news publishing, leadership switch and TACTLINK persistence', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'kadin-test-'))
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  await new Promise((resolveClose) => probe.close(resolveClose))
  const base = `http://127.0.0.1:${port}`
  const adminEmail = 'sekretariat@example.invalid'
  const password = randomBytes(20).toString('hex')
  const postgresUrl = process.env.KADIN_TEST_POSTGRES_URL
  if (postgresUrl) assert.equal(new URL(postgresUrl).hostname, '127.0.0.1')
  const env = {
    ...process.env,
    VERCEL: '',
    PORT: String(port),
    APP_URL: base,
    DATABASE_AUTH_TOKEN: '',
    BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
    DATABASE_URL: postgresUrl || `file:${join(directory, 'test.db').replaceAll('\\', '/')}`,
  }
  let child
  let logs = ''

  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return
    const closed = once(child, 'exit')
    child.kill()
    await closed
  }

  t.after(async () => {
    await stop()
    assert.equal(dirname(resolve(directory)), resolve(tmpdir()))
    assert.match(basename(directory), /^kadin-test-[A-Za-z0-9]+$/)
    await rm(directory, { recursive: true, force: true })
  })

  if (!postgresUrl) {
    const seeded = spawnSync(process.execPath, ['scripts/create-admin.js'], {
      env: { ...env, ADMIN_EMAIL: adminEmail, ADMIN_PASSWORD: password },
      encoding: 'utf8',
      timeout: 10000,
    })
    assert.equal(seeded.status, 0, seeded.stderr)
  }

  const adminUid = randomUUID()
  let authUid = adminUid
  let database
  if (postgresUrl) {
    database = new pg.Pool({ connectionString: postgresUrl })
    t.after(() => database.end())
    const mockAuth = createHttpServer(async (req, res) => {
      let body = ''
      for await (const chunk of req) body += chunk
      const credentials = JSON.parse(body)
      if (req.method !== 'POST' || req.url !== '/auth/v1/token?grant_type=password' ||
        req.headers.apikey !== 'test-key' || credentials.email !== adminEmail || credentials.password !== password) {
        return res.writeHead(400).end()
      }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
        user: { id: authUid, email: adminEmail, email_confirmed_at: new Date().toISOString() },
      }))
    }).listen(0, '127.0.0.1')
    t.after(() => new Promise((resolveClose) => mockAuth.close(resolveClose)))
    await once(mockAuth, 'listening')
    env.SUPABASE_URL = `http://127.0.0.1:${mockAuth.address().port}`
    env.SUPABASE_PUBLISHABLE_KEY = 'test-key'
  }

  async function start() {
    child = spawn(process.execPath, ['src/server.js'], { env, stdio: ['ignore', 'ignore', 'pipe'] })
    child.stderr.on('data', (chunk) => {
      logs += chunk.toString()
    })
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        if ((await fetch(base)).ok) return
      } catch {}
      if (child.exitCode !== null) break
      await setTimeout(100)
    }
    assert.fail(logs || 'Server did not start')
  }

  function browser() {
    const cookies = new Map()
    return async (path, body, origin = base, accept) => {
      const headers = { cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join('; ') }
      if (body) headers.origin = origin
      if (accept) headers.accept = accept
      const response = await fetch(base + path, {
        method: body ? 'POST' : 'GET',
        body: body instanceof FormData ? body : body ? new URLSearchParams(body) : undefined,
        headers,
        redirect: 'manual',
      })
      for (const cookie of response.headers.getSetCookie()) {
        const [key, value] = cookie.split(';', 1)[0].split('=')
        if (value) cookies.set(key, value)
        else cookies.delete(key)
      }
      const result = {
        status: response.status,
        location: response.headers.get('location'),
      }
      if (response.headers.get('content-type') === 'image/webp') {
        return { ...result, image: Buffer.from(await response.arrayBuffer()) }
      }
      return { ...result, html: await response.text() }
    }
  }

  await start()
  if (database) {
    await database.query(
      `INSERT INTO kadin."user" (id, email, name, "emailVerified", role, supabase_user_id) VALUES ($1, $2, $3, true, 'admin', $4)`,
      [randomUUID(), adminEmail, 'Sekretariat KADIN', adminUid],
    )
  }
  const publicVisit = browser()
  const operator = browser()
  const member = browser()
  const home = await publicVisit('/')
  assert.match(home.html, /<h1 id="hero-title">[\s\S]*?Bandung[\s\S]*?Sedang <span data-rough="underline">Mengusahakan\.<\/span>/)
  assert.match(home.html, /src="\/assets\/media\/herwin-muchtar-nobg\.png"[^>]+alt="Herwin Muchtar"/)
  assert.doesNotMatch(home.html, /href="\/admin/)
  assert.doesNotMatch(home.html, /data-page-back/)
  for (const section of ['tentang', 'kepengurusan', 'keanggotaan', 'kontak']) {
    assert.ok(home.html.includes(`id="${section}"`))
    assert.ok(home.html.includes(`href="#${section}"`))
    assert.equal((await publicVisit(`/${section}`)).location, `/#${section}`)
  }
  assert.match(home.html, /id="keanggotaan"[\s\S]*?href="\/cek-pengajuan"[^>]*data-member-check>[\s\S]*?<span>Cek Pengajuan<\/span>/)
  assert.match(home.html, /<dialog[^>]+id="member-check-dialog"/)
  assert.doesNotMatch(home.html, /Masuk Akun|Masuk Anggota|href="\/masuk"/)
  assert.match(home.html, /href="\/daftar">Daftar Anggota<\/a>/)
  assert.equal((home.html.match(/dock-register" href="\/daftar"/g) ?? []).length, 2)
  const register = await publicVisit('/daftar')
  assert.match(register.html, /href="\/#keanggotaan" data-page-back="public"/)
  assert.doesNotMatch(register.html, /dock-register|href="\/masuk"|Sudah punya akun anggota/)
  assert.match((await publicVisit('/berita')).html, /href="\/#tentang"/)
  const publicArticle = '/berita/umkm-gathering-universitas-satu'
  assert.match((await publicVisit(publicArticle)).html, /href="\/berita" data-page-back="public"/)
  assert.equal((await publicVisit(`/berita/${encodeURIComponent("catatan-o'connor")}`)).status, 404)
  const fromLanding = await fetch(base + publicArticle, { headers: { referer: base + '/' } })
  assert.match(await fromLanding.text(), /href="\/#berita" data-page-back="public" rel="noreferrer"/)
  const newsFromLanding = await fetch(`${base}/berita`, { headers: { referer: `${base}/` } })
  assert.match(await newsFromLanding.text(), /href="\/#berita" data-page-back="public" rel="noreferrer"/)
  const fromAdmin = await fetch(base + publicArticle, { headers: { referer: base + '/admin/berita' } })
  assert.match(await fromAdmin.text(), /href="\/berita" data-page-back="public"/)
  assert.equal((await publicVisit('/admin')).location, '/admin/masuk')
  const adminLogin = await publicVisit('/admin/masuk')
  assert.match(adminLogin.html, /action="\/admin\/masuk"/)
  assert.match(adminLogin.html, /class="site-header site-header--admin"/)
  assert.doesNotMatch(adminLogin.html, /href="\/daftar"/)
  assert.doesNotMatch(adminLogin.html, /admin-menu-toggle|data-rough/)
  assert.equal((await operator('/masuk', { email: adminEmail, password })).status, 401)
  if (database) {
    authUid = randomUUID()
    assert.equal((await operator('/admin/masuk', { email: adminEmail, password })).status, 401)
    authUid = adminUid
  }
  assert.equal((await operator('/admin/masuk', { email: adminEmail, password })).location, '/admin')
  const emptyOverview = await operator('/admin')
  assert.match(emptyOverview.html, /<h1>Ringkasan<\/h1>/)
  assert.match(emptyOverview.html, /<dt>Menunggu<\/dt><dd>0<\/dd>/)
  assert.doesNotMatch((await operator('/')).html, /href="\/admin/)
  assert.equal((await operator('/masuk')).location, '/cek-pengajuan')
  assert.match((await publicVisit('/cek-pengajuan')).html, /<h1>Cek Pengajuan<\/h1>/)
  assert.equal((await operator('/daftar')).status, 200)
  const values = {
    type: 'UMKM',
    fullName: "Dina O'Connor",
    phone: '081234567890',
    email: 'anggota@example.invalid',
    password,
    confirmPassword: password,
    consent: 'yes',
  }
  const adminRegistration = await publicVisit('/daftar', { ...values, email: adminEmail })
  assert.equal(adminRegistration.status, 409)
  assert.match(adminRegistration.html, /akun sekretariat, daftar dengan email lain/)
  assert.equal((await member('/daftar', values, 'https://other.example')).status, 403)
  assert.equal((await operator('/daftar', values)).location, '/akun')
  assert.equal((await operator('/daftar', values)).location, '/akun')
  assert.match((await operator('/akun')).html, /Menunggu pemeriksaan/)
  assert.equal((await operator('/admin')).status, 200)
  assert.equal((await member('/cek-pengajuan', { email: values.email, password })).location, '/akun')
  assert.match((await member('/akun')).html, /Menunggu pemeriksaan/)
  const memberSignIn = browser()
  const checked = await memberSignIn('/cek-pengajuan', { email: values.email, password }, base, 'application/json')
  assert.equal(checked.status, 204)
  assert.match((await memberSignIn('/akun')).html, /Menunggu pemeriksaan/)
  assert.equal((await member('/admin')).location, '/admin/masuk')
  assert.equal((await member('/admin/masuk', { email: values.email, password })).status, 401)
  const overview = await operator('/admin')
  assert.match(overview.html, /<dt>Menunggu<\/dt><dd>1<\/dd>/)
  assert.doesNotMatch(overview.html, /Dina O&#39;Connor|class="overview-items"/)
  assert.match(overview.html, /class="overview-panel overview-panel--news"[\s\S]*?href="\/admin\/berita"[\s\S]*?class="facade-mark"/)
  assert.equal((overview.html.match(/<section class="overview-panel/g) ?? []).length, 2)
  assert.match(overview.html, /<header[^>]*>[\s\S]*?class="head-start">\s*<button[^>]*class="admin-menu-toggle"[\s\S]*?<dialog[^>]*id="admin-navigation"[\s\S]*?href="\/admin" aria-current="page">[\s\S]*?action="\/admin\/keluar"[\s\S]*?<\/dialog>\s*<a class="brand"[\s\S]*?<\/header>/)
  const queue = await operator('/admin/pengajuan')
  assert.match(queue.html, /Dina O&#39;Connor/)
  assert.match(queue.html, />Setujui<\/button>[\s\S]*?>Tolak<\/button>[\s\S]*?data-application-detail>Detail<\/a>/)
  assert.doesNotMatch(queue.html, /081234567890|anggota@example\.invalid/)
  assert.match(queue.html, /href="\/admin\/pengajuan" aria-current="page">/)
  assert.doesNotMatch(queue.html, /class="admin-nav"|data-rough/)
  assert.doesNotMatch(queue.html, /href="\/daftar"/)
  assert.doesNotMatch(queue.html, /data-page-back/)
  assert.doesNotMatch((await operator('/admin/berita')).html, /data-page-back/)
  const reviews = [...queue.html.matchAll(/href="(\/admin\/pengajuan\/[^\"]+)"/g)]
  assert.equal(reviews.length, 1)
  const review = reviews[0][1]
  assert.equal((await member(`${review}?dialog=1`)).location, '/admin/masuk')
  const detail = await operator(`${review}?dialog=1`)
  assert.match(detail.html, /Dina O&#39;Connor[\s\S]*?UMKM[\s\S]*?081234567890[\s\S]*?anggota@example\.invalid/)
  assert.match(detail.html, /Persetujuan data dan privasi[\s\S]*?Hapus Data/)
  assert.ok(!detail.html.includes(password))
  assert.equal(
    (await operator(review, { status: 'Perlu Perbaikan', note: 'Mohon perbarui nomor kontak.' })).status,
    303,
  )
  assert.match((await member('/akun')).html, /Mohon perbarui nomor kontak/)
  assert.equal((await member('/akun/perbaiki', { ...values, phone: '081234567899' })).status, 303)
  assert.match((await member('/akun')).html, /Menunggu pemeriksaan/)
  const reviewPage = await operator(review)
  assert.match(reviewPage.html, /081234567899/)
  assert.match(reviewPage.html, /href="\/admin\/pengajuan" aria-current="location">/)
  assert.equal((await operator(review, { status: 'Pemeriksaan Selesai', note: '' })).status, 303)
  assert.match((await member('/akun')).html, /Pemeriksaan Selesai/)
  assert.equal((await member(`${review}/keputusan`, { decision: 'Disetujui' })).location, '/admin/masuk')
  assert.equal((await operator(`${review}/keputusan`, { decision: 'Disetujui' })).location, '/admin/pengajuan')
  assert.match((await operator('/admin')).html, /<dt>Disetujui<\/dt><dd>1<\/dd>/)
  const approvedQueue = await operator('/admin/pengajuan')
  assert.match(approvedQueue.html, /class="admin-list-status application-decision" data-status="Disetujui">Disetujui<\/span>/)
  const approvedMatch = await operator(`/admin/pengajuan?${new URLSearchParams({ q: "DINA O'CON", status: 'Disetujui' })}`)
  assert.ok(approvedMatch.html.includes(`href="${review}"`))
  assert.match((await operator('/admin/pengajuan?status=Ditolak')).html, /Tidak ada hasil/)
  assert.match(approvedQueue.html, /data-application-detail>Detail<\/a>/)
  assert.doesNotMatch(approvedQueue.html, /name="decision"/)
  assert.equal((await operator(`${review}/keputusan`, { decision: 'Ditolak' })).status, 303)
  assert.match((await member('/akun')).html, /Disetujui/)
  assert.equal((await operator(`${review}/hapus`, {})).status, 400)
  assert.equal((await operator(`${review}/hapus`, { confirmation: 'delete' })).location, '/admin/pengajuan')
  assert.equal((await operator(review)).status, 404)
  const noApplication = await member('/akun')
  assert.equal(noApplication.status, 200)
  assert.match(noApplication.html, /Belum ada pengajuan untuk akun ini\./)
  const signedInHome = await member('/')
  assert.match(signedInHome.html, /href="\/cek-pengajuan"[^>]*data-member-check>/)
  assert.match(signedInHome.html, /<dialog[^>]+id="member-check-dialog"[\s\S]*?<input[^>]+type="password"/)
  const signedInCheck = await member('/cek-pengajuan')
  assert.equal(signedInCheck.status, 200)
  assert.match(signedInCheck.html, /<h1>Cek Pengajuan<\/h1>/)
  assert.equal((await member('/daftar', values)).location, '/akun')
  const reapplied = (await operator('/admin/pengajuan')).html.match(/href="(\/admin\/pengajuan\/[^"]+)"/)[1]
  assert.notEqual(reapplied, review)
  assert.equal((await operator(`${reapplied}/keputusan`, { decision: 'Ditolak' })).location, '/admin/pengajuan')
  assert.match((await member('/akun')).html, /Ditolak/)
  assert.match((await operator('/admin')).html, /<dt>Ditolak<\/dt><dd>1<\/dd>/)
  const rejectedQueue = await operator('/admin/pengajuan')
  assert.match(rejectedQueue.html, /application-decision" data-status="Ditolak">Ditolak<\/span>/)
  assert.doesNotMatch(rejectedQueue.html, /name="decision"/)

  const draftFields = {
    title: 'Berita pengujian lokal',
    body: "Catatan usaha Dina O'Connor.",
    style: 'prototipe',
    media: 'https://youtu.be/jY7Se5ecsKM',
    cover: 'https://media.example.test/cover-kadin.webp',
  }
  assert.match((await operator('/admin/berita/baru')).html, /href="\/admin\/berita" data-page-back="admin"/)
  const overTitle = await operator('/admin/berita/baru', { ...draftFields, title: 'A'.repeat(postLimits.title + 1) })
  assert.equal(overTitle.status, 422)
  assert.match(overTitle.html, /post-title-count" data-over-limit/)
  const overBody = await operator('/admin/berita/baru', { ...draftFields, body: 'B'.repeat(postLimits.body + 1) })
  assert.equal(overBody.status, 422)
  assert.match(overBody.html, /post-body-count" data-over-limit/)
  assert.equal((await operator('/admin/berita/baru', { ...draftFields, cover: 'http://media.example.test/cover.webp' })).status, 422)
  const draft = await operator('/admin/berita/baru', draftFields)
  assert.equal(draft.status, 303)
  assert.ok((await operator('/admin/berita?q=PENGUJIAN&status=draft')).html.includes(`href="${draft.location}"`))
  assert.doesNotMatch((await operator('/admin/berita?status=published')).html, /Berita pengujian lokal/)
  assert.match((await operator('/admin/berita?q=%25')).html, /Tidak ada hasil/)
  assert.match((await operator('/admin')).html, /<dt>Draf<\/dt><dd>1<\/dd>/)
  const article = draft.location.replace('/admin', '')
  assert.equal((await publicVisit(article)).status, 404)
  assert.doesNotMatch((await publicVisit('/')).html, /Berita pengujian lokal/)
  const editor = await operator(draft.location)
  assert.match(editor.html, /href="\/admin\/berita" data-page-back="admin"/)
  assert.ok(editor.html.includes(`action="${draft.location}/hapus" method="post"`))
  assert.match(editor.html, /name="cover"[^>]+value="https:\/\/media\.example\.test\/cover-kadin\.webp"/)
  const preview = await operator(`${draft.location}/pratinjau`)
  assert.match(preview.html, /Pratinjau admin/)
  assert.doesNotMatch(preview.html, /data-rough/)
  assert.match(preview.html, /class="article-cover" data-article-cover src="https:\/\/media\.example\.test\/cover-kadin\.webp"/)
  assert.ok(preview.html.includes(`href="${draft.location}" data-page-back="admin"`))
  assert.equal((await operator(`${draft.location}/terbit`, { publish: 'yes' })).status, 303)
  assert.match((await operator('/admin')).html, /<dt>Draf<\/dt><dd>0<\/dd>/)
  const publishedHome = await publicVisit('/')
  assert.match(publishedHome.html, /Berita pengujian lokal/)
  assert.match(publishedHome.html, /class="story-cover" data-article-cover src="https:\/\/media\.example\.test\/cover-kadin\.webp"/)
  assert.match(publishedHome.html, /class="story-excerpt">Catatan usaha Dina O&#39;Connor\.<\/p>/)
  assert.match(publishedHome.html, /data-media="https:\/\/www\.youtube-nocookie\.com\/embed\/jY7Se5ecsKM"/)
  assert.match((await publicVisit('/berita')).html, /Berita pengujian lokal/)
  assert.match((await publicVisit(article)).html, /cover-kadin\.webp/)
  const editedFields = { ...draftFields, body: 'Narasi terbaru.', cover: '', media: 'https://www.instagram.com/reel/DgK22kNS1-W/' }
  assert.equal((await operator(draft.location, editedFields)).status, 303)
  const editedArticle = (await publicVisit(article)).html
  assert.match(editedArticle, /Narasi terbaru\./)
  assert.doesNotMatch(editedArticle, /cover-kadin\.webp/)
  assert.match(editedArticle, /data-media="https:\/\/www\.instagram\.com\/reel\/DgK22kNS1-W\/embed\//)

  function withUpload(image) {
    const form = new FormData()
    for (const [key, value] of Object.entries({ ...draftFields, cover: '' })) form.set(key, value)
    form.set('cover_file', new Blob([image], { type: 'image/png' }), 'cover.png')
    return form
  }
  const oversized = await operator('/admin/berita/baru', withUpload(Buffer.alloc(1_000_001)))
  assert.equal(oversized.status, 413)
  assert.match(oversized.html, /Ukuran gambar melebihi 1 MB/)
  assert.equal((await operator('/admin/berita/baru', withUpload('invalid image'))).status, 422)

  const portrait = await sharp({ create: { width: 1440, height: 1920, channels: 3, background: '#155e96' } }).png().toBuffer()
  const maxLengthDraft = withUpload(portrait)
  maxLengthDraft.set('title', 'A'.repeat(postLimits.title))
  maxLengthDraft.set('body', 'B'.repeat(postLimits.body - 2) + '\nZ')
  const uploadedDraft = await operator('/admin/berita/baru', maxLengthDraft)
  assert.equal(uploadedDraft.status, 303)
  const privateCover = `${uploadedDraft.location}/cover`
  const publicCover = `/berita/cover/${uploadedDraft.location.split('/').at(-1)}`
  assert.equal((await publicVisit(publicCover)).status, 404)
  assert.equal((await member(privateCover)).location, '/admin/masuk')
  assert.ok((await operator(`${uploadedDraft.location}/pratinjau`)).html.includes(`src="${privateCover}"`))
  assert.equal((await operator(uploadedDraft.location, { ...draftFields, cover: '' })).status, 303)
  assert.equal((await operator(`${uploadedDraft.location}/terbit`, {})).status, 303)
  const liveCover = await publicVisit(publicCover)
  assert.equal(liveCover.status, 200)
  const { width, height, format } = await sharp(liveCover.image).metadata()
  assert.deepEqual({ width, height, format }, { width: 675, height: 900, format: 'webp' })
  assert.ok((await publicVisit(uploadedDraft.location.replace('/admin', ''))).html.includes(`src="${publicCover}"`))
  assert.equal((await operator(uploadedDraft.location, { ...draftFields, cover: '', remove_cover: 'yes' })).status, 303)
  assert.equal((await publicVisit(publicCover)).status, 404)
  assert.equal((await operator(uploadedDraft.location, withUpload(portrait))).status, 303)
  const removePost = `${uploadedDraft.location}/hapus`
  assert.equal((await member(removePost, { confirmation: 'delete' })).location, '/admin/masuk')
  assert.equal((await operator(removePost, {})).status, 400)
  assert.equal((await publicVisit(publicCover)).status, 200)
  assert.equal((await operator(removePost, { confirmation: 'delete' })).location, '/admin/berita')
  assert.equal((await operator(uploadedDraft.location)).status, 404)
  assert.equal((await publicVisit(uploadedDraft.location.replace('/admin', ''))).status, 404)
  assert.equal((await publicVisit(publicCover)).status, 404)

  assert.equal((await operator('/admin/pengurus/periode', { start: '2031', end: '2036' })).status, 303)
  assert.equal(
    (
      await operator('/admin/pengurus/orang', {
        period: '2031-2036',
        name: 'Ketua Pengujian',
        title: 'Ketua Umum',
        division: 'Ketua Umum',
        instagram: '',
      })
    ).status,
    303,
  )
  assert.equal((await operator('/admin/pengurus/aktif', { period: '2031-2036' })).status, 303)
  const nextLeadership = await publicVisit('/')
  assert.match(nextLeadership.html, /Ketua Pengujian/)
  assert.match(nextLeadership.html, /<span>Masa bakti<\/span><strong><span data-rough="underline">2031–2036<\/span><\/strong>/)
  assert.doesNotMatch(nextLeadership.html, /herwin-muchtar/)

  assert.equal((await operator('/admin/pengaturan', {})).status, 303)
  const uncreditedHome = (await publicVisit('/')).html
  assert.doesNotMatch(uncreditedHome, /Powered by|class="tactlink-card"/)
  assert.match(uncreditedHome, /&copy; 2026 KADIN Kota Bandung/)
  assert.match(uncreditedHome, /class="footer-developer"[^>]+>Muhammad Irsyad Andika<\/a>/)
  assert.equal((await operator(`/admin${publicArticle}/hapus`, { confirmation: 'delete' })).location, '/admin/berita')
  await stop()
  await start()
  assert.equal((await publicVisit(publicArticle)).status, 404)
  assert.doesNotMatch((await publicVisit('/')).html, /Powered by|class="tactlink-card"/)
  assert.doesNotMatch((await publicVisit('/daftar')).html, /name="tactlinkQr"/)
  assert.equal((await operator('/admin/pengaturan', { tactlink_registration: 'on' })).status, 303)
  assert.match((await operator('/admin/pengaturan')).html, /name="tactlink_registration"[^>]+checked/)
  const tactlinkRegistration = (await publicVisit('/daftar')).html
  assert.match(tactlinkRegistration, /enctype="multipart\/form-data"/)
  assert.match(tactlinkRegistration, /name="tactlinkQr"[^>]+required/)
  assert.doesNotMatch(tactlinkRegistration, /class="tactlink-card"/)
  const qrMember = browser()
  const qrValues = { ...values, email: 'tactlink@example.invalid' }
  assert.equal((await qrMember('/daftar', qrValues)).status, 422)
  const withQr = (image) => {
    const form = new FormData()
    for (const [name, value] of Object.entries(qrValues)) form.set(name, value)
    form.set('tactlinkQr', new Blob([image], { type: 'image/png' }), 'tactlink.png')
    return form
  }
  const unreadable = await sharp({ create: { width: 250, height: 250, channels: 3, background: 'white' } }).png().toBuffer()
  assert.equal((await qrMember('/daftar', withQr(unreadable))).status, 422)
  assert.equal((await qrMember('/daftar', withQr(Buffer.alloc(2 * 1024 * 1024 + 1)))).status, 422)
  const matrix = new QRCodeWriter().encode('https://www.tactlink.com/id', BarcodeFormat.QR_CODE, 240, 240, new Map())
  const pixels = Buffer.alloc(240 * 240, 255)
  for (let y = 0; y < 240; y++) {
    for (let x = 0; x < 240; x++) {
      if (matrix.get(x, y)) pixels[y * 240 + x] = 0
    }
  }
  const qrPng = await sharp(pixels, { raw: { width: 240, height: 240, channels: 1 } }).png().toBuffer()
  assert.equal((await qrMember('/daftar', withQr(qrPng))).location, '/akun')
  const qrQueue = await operator('/admin/pengajuan?status=Menunggu')
  const qrDetail = qrQueue.html.match(/href="(\/admin\/pengajuan\/[^"/]+)"/)[1]
  const qrPath = `${qrDetail}/tactlink-qr`
  assert.ok((await operator(`${qrDetail}?dialog=1`)).html.includes(`href="${qrPath}"`))
  assert.ok((await operator(qrPath)).image.length > 0)
  assert.equal((await qrMember(qrPath)).location, '/admin/masuk')
  assert.equal((await operator('/admin/pengaturan', { tactlink: 'on' })).status, 303)
  assert.doesNotMatch((await publicVisit('/daftar')).html, /name="tactlinkQr"/)
  assert.equal((await operator(qrPath)).status, 200)
  assert.equal((await operator(`${qrDetail}/hapus`, { confirmation: 'delete' })).location, '/admin/pengajuan')
  assert.equal((await operator(qrPath)).status, 404)
  const creditedHome = (await publicVisit('/')).html
  assert.match(creditedHome, /class="tactlink-band"[\s\S]*?<footer class="site-footer"/)
  assert.match(creditedHome, /Powered by/)
  assert.match(creditedHome, /class="footer-powered"[\s\S]*?<img[^>]+alt="TACTLINK"/)
  assert.equal((await operator('/keluar', {})).location, '/')
  assert.equal((await operator('/akun')).location, '/cek-pengajuan')
  assert.equal((await operator('/admin')).status, 200)
  assert.equal((await operator('/masuk', { email: values.email, password })).location, '/akun')
  assert.equal((await operator('/admin/keluar', {})).location, '/admin/masuk')
  assert.equal((await operator('/admin')).location, '/admin/masuk')
  assert.equal((await operator('/akun')).status, 200)
  const registerAgain = await operator('/daftar')
  assert.equal(registerAgain.status, 200)
  assert.match(registerAgain.html, /name="email"[^>]+value=""/)
  assert.doesNotMatch(registerAgain.html, /name="email"[^>]+readonly/)
  assert.match(registerAgain.html, /name="password" type="password"/)
  const secondEmail = 'anggota-baru@example.invalid'
  assert.equal((await operator('/daftar', { ...values, email: secondEmail })).location, '/akun')
  const newApplication = await operator('/akun')
  assert.ok(newApplication.html.includes(secondEmail))
  assert.doesNotMatch(newApplication.html, /anggota@example\.invalid/)
  const previousApplication = await member('/akun')
  assert.ok(previousApplication.html.includes(values.email))
  assert.match(previousApplication.html, /Ditolak/)
  if (database) {
    assert.equal((await operator('/admin/masuk', { email: adminEmail, password })).location, '/admin')
    await database.query('UPDATE kadin."user" SET supabase_user_id = NULL WHERE email = $1', [adminEmail])
    assert.equal((await operator('/admin')).location, '/admin/masuk')
  }
})
