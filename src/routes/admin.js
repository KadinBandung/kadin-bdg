import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import multer from 'multer'
import { coverUploadLimit, resizeCover, sendCover } from '../article-cover.js'
import { account, limitAuth, signIn } from '../auth.js'
import { articleById, deleteArticle, one, query, rows, tables, writeBatch } from '../database.js'
import { coverUrl, embed, field, instagramProfile, postLimits, styles } from '../forms.js'

export const adminRoutes = Router()
const plans = ['Perlu Perbaikan', 'Pemeriksaan Selesai']
const decisions = ['Disetujui', 'Ditolak']
const searchLimit = 120

function listFilters(req, statuses) {
  const search = field(req.query, 'q', searchLimit)
  const status = field(req.query, 'status', 20)
  return { search, status: Object.hasOwn(statuses, status) ? status : '', statuses, searchLimit }
}

function searchPattern(search) {
  return `%${search.replace(/[!%_]/g, '!$&')}%`
}

const readCoverUpload = multer({
  limits: { fileSize: coverUploadLimit + 1, files: 1, fields: 6, fieldSize: 64 * 1024, parts: 8 },
}).single('cover_file')

function renderEditor(res, title, article, error = '', status = 200) {
  return res.status(status).render('admin/editor', { title, article, styles, postLimits, coverUploadLimit, error })
}

adminRoutes.get('/masuk', (_req, res) => {
  if (res.locals.user?.role === 'admin') return res.redirect('/admin')
  res.render('login', { title: res.locals.t.forms.loginAdminTitle, email: '', error: '' })
})

adminRoutes.post('/masuk', limitAuth, (req, res) => signIn(req, res, 'admin'))

adminRoutes.use((_req, res, next) => {
  if (!res.locals.user) return res.redirect(303, '/admin/masuk')
  if (res.locals.user.role !== 'admin') return res.sendStatus(403)
  next()
})

adminRoutes.post('/keluar', async (req, res) => {
  await account(req, res, 'signOut', {})
  res.redirect(303, '/admin/masuk')
})

adminRoutes.get('/', async (_req, res) => {
  const [applicationTotals, newsTotals] = await Promise.all([
    rows(`SELECT COALESCE(decision, 'Menunggu') AS status, COUNT(*) AS total FROM ${tables.applications} GROUP BY decision`),
    one(`SELECT COUNT(published_at) AS published, COUNT(*) - COUNT(published_at) AS draft FROM ${tables.articles}`),
  ])
  res.render('admin/overview', {
    title: res.locals.t.admin.nav.overview,
    applicationCounts: Object.fromEntries(applicationTotals.map(({ status, total }) => [status, total])),
    newsTotals,
  })
})

adminRoutes.get('/pengajuan', async (req, res) => {
  const filters = listFilters(req, res.locals.t.admin.overviewStatuses)
  res.render('admin/applications', {
    title: res.locals.t.admin.nav.apps,
    filters,
    listFragment: req.get('x-kadin-list') === 'results',
    applications: await rows(
      `SELECT id, full_name, decision FROM ${tables.applications}
       WHERE LOWER(full_name) LIKE LOWER($1) ESCAPE '!' AND ($2 = '' OR COALESCE(decision, 'Menunggu') = $2)
       ORDER BY decision IS NOT NULL, updated_at DESC, id`,
      [searchPattern(filters.search), filters.status],
    ),
  })
})

const applicationDetails = (id) => one(
  `SELECT a.*, EXISTS (SELECT 1 FROM ${tables.applicationTactlinkQrs} WHERE application_id = a.id) AS has_tactlink_qr
   FROM ${tables.applications} AS a WHERE a.id = $1`, [id],
)

adminRoutes.get('/pengajuan/:id', async (req, res, next) => {
  const application = await applicationDetails(req.params.id)
  if (!application) return next()
  const view = req.query.dialog === '1' ? 'partials/application-detail' : 'admin/review'
  res.render(view, { title: res.locals.t.admin.detailTitle, application, error: '' })
})

adminRoutes.get('/pengajuan/:id/tactlink-qr', async (req, res) => {
  const qr = await one(`SELECT image FROM ${tables.applicationTactlinkQrs} WHERE application_id = $1`, [req.params.id])
  if (!qr) return res.sendStatus(404)
  res.set('Cache-Control', 'private, no-store').type('image/webp').send(Buffer.from(qr.image))
})

adminRoutes.post('/pengajuan/:id/keputusan', async (req, res) => {
  const decision = field(req.body, 'decision', 20)
  if (!decisions.includes(decision)) return res.sendStatus(400)
  await query(
    `UPDATE ${tables.applications} SET decision = $1, updated_at = $2 WHERE id = $3 AND decision IS NULL`,
    [decision, new Date().toISOString(), req.params.id],
  )
  res.redirect(303, '/admin/pengajuan')
})

adminRoutes.post('/pengajuan/:id/hapus', async (req, res) => {
  if (req.body?.confirmation !== 'delete') return res.sendStatus(400)
  await query(`DELETE FROM ${tables.applications} WHERE id = $1`, [req.params.id])
  res.redirect(303, '/admin/pengajuan')
})

adminRoutes.post('/pengajuan/:id', async (req, res, next) => {
  const application = await applicationDetails(req.params.id)
  if (!application) return next()
  const status = field(req.body, 'status', 30)
  const note = field(req.body, 'note', 2000)
  if (!plans.includes(status) || (status === 'Perlu Perbaikan' && !note)) {
    return res
      .status(422)
      .render('admin/review', {
        title: res.locals.t.admin.detailTitle,
        application,
        error:
          res.locals.lang === 'en'
            ? 'Choose a review outcome and enter a note when revision is needed.'
            : 'Pilih status dan isi catatan jika ada data yang perlu diperbaiki.',
      })
  }
  await query(
    `UPDATE ${tables.applications} SET status = $1, review_note = $2, updated_at = $3
     WHERE id = $4 AND status = 'Diterima' AND decision IS NULL`,
    [status, note, new Date().toISOString(), application.id],
  )
  res.redirect(303, `/admin/pengajuan/${application.id}`)
})

adminRoutes.get('/berita', async (req, res) => {
  const { published, draft } = res.locals.t.admin
  const filters = listFilters(req, { draft, published })
  res.render('admin/posts', {
    title: res.locals.t.admin.nav.news,
    filters,
    listFragment: req.get('x-kadin-list') === 'results',
    articles: await rows(
      `SELECT id, title, published_at FROM ${tables.articles}
       WHERE LOWER(title) LIKE LOWER($1) ESCAPE '!'
         AND ($2 = '' OR CASE WHEN published_at IS NULL THEN 'draft' ELSE 'published' END = $2)
       ORDER BY published_at IS NOT NULL, published_at DESC, title`,
      [searchPattern(filters.search), filters.status],
    ),
  })
})

adminRoutes.get('/berita/baru', (_req, res) =>
  renderEditor(res, res.locals.t.admin.newPostTitle, {}),
)

adminRoutes.get('/berita/:id', async (req, res, next) => {
  const article = await articleById(req.params.id)
  if (!article) return next()
  renderEditor(res, res.locals.t.admin.editPostTitle, article)
})

adminRoutes.post('/berita/:id', (req, res, next) => {
  readCoverUpload(req, res, (error) => {
    req.coverUploadError = error
    next()
  })
}, async (req, res, next) => {
  const creating = req.params.id === 'baru'
  const existing = creating ? null : await articleById(req.params.id)
  if (!creating && !existing) return next()
  const fieldsFromForm = req.body ?? {}
  const titleInput = typeof fieldsFromForm.title === 'string' ? fieldsFromForm.title : ''
  const bodyInput = typeof fieldsFromForm.body === 'string' ? fieldsFromForm.body.replace(/\r\n?/g, '\n') : ''
  const title = titleInput.trim()
  const body = bodyInput.trim()
  const rawMedia = field(fieldsFromForm, 'media', 450)
  const media = rawMedia ? embed(rawMedia) : null
  const rawCover = field(fieldsFromForm, 'cover', 2048)
  const cover = rawCover ? coverUrl(rawCover) : null
  const style = field(fieldsFromForm, 'style', 20)
  const copy = res.locals.t.admin
  const tooLarge = req.coverUploadError?.code === 'LIMIT_FILE_SIZE' || req.file?.size > coverUploadLimit
  const editorTitle = creating ? copy.newPostTitle : copy.editPostTitle
  let error = ''
  let upload
  if (tooLarge) error = copy.postUploadSizeError
  else if (req.coverUploadError) error = copy.postUploadFormatError
  else if (titleInput.length > postLimits.title || bodyInput.length > postLimits.body) error = copy.postLengthError
  else if (!title || !body || !styles.includes(style)) error = copy.postFieldsError
  else if (fieldsFromForm.media && !media) error = copy.postMediaError
  else if (req.file) {
    try {
      upload = await resizeCover(req.file.buffer)
    } catch {}
    if (!upload) error = copy.postUploadFormatError
  } else if (fieldsFromForm.cover && !cover) error = copy.postCoverError

  if (error) {
    return renderEditor(res, editorTitle, {
      ...existing,
      title: titleInput,
      body: bodyInput,
      media_url: rawMedia,
      external_cover_url: fieldsFromForm.cover === undefined ? existing?.external_cover_url : rawCover,
      featured_style: style,
    }, error, tooLarge ? 413 : 422)
  }
  const id = existing?.id ?? randomUUID()
  const fields = [title, body, media?.source ?? null, style]
  const writes = [creating
    ? { sql: `INSERT INTO ${tables.articles} (id, title, body, media_url, featured_style) VALUES ($1, $2, $3, $4, $5)`, args: [id, ...fields] }
    : { sql: `UPDATE ${tables.articles} SET title = $1, body = $2, media_url = $3, featured_style = $4 WHERE id = $5`, args: [...fields, id] }]
  if (upload) {
    writes.push(
      { sql: `DELETE FROM ${tables.articleCovers} WHERE article_id = $1`, args: [id] },
      { sql: `INSERT INTO ${tables.coverUploads} (article_id, image) VALUES ($1, $2) ON CONFLICT(article_id) DO UPDATE SET image = excluded.image`, args: [id, upload] },
    )
  } else {
    if (fieldsFromForm.cover !== undefined) {
      writes.push(cover
        ? { sql: `INSERT INTO ${tables.articleCovers} (article_id, url) VALUES ($1, $2) ON CONFLICT(article_id) DO UPDATE SET url = excluded.url`, args: [id, cover] }
        : { sql: `DELETE FROM ${tables.articleCovers} WHERE article_id = $1`, args: [id] })
    }
    if (cover || fieldsFromForm.remove_cover === 'yes') {
      writes.push({ sql: `DELETE FROM ${tables.coverUploads} WHERE article_id = $1`, args: [id] })
    }
  }
  await writeBatch(writes)
  res.redirect(303, `/admin/berita/${id}`)
})

adminRoutes.get('/berita/:id/pratinjau', async (req, res, next) => {
  const article = await articleById(req.params.id)
  if (!article) return next()
  if (article.has_cover_upload) article.cover_url = `/admin/berita/${article.id}/cover`
  res.render('article', { title: article.title, article, preview: true })
})

adminRoutes.get('/berita/:id/cover', (req, res) => sendCover(req, res, false))

adminRoutes.post('/berita/:id/terbit', async (req, res, next) => {
  if (!(await one(`SELECT id FROM ${tables.articles} WHERE id = $1`, [req.params.id]))) return next()
  await query(`UPDATE ${tables.articles} SET published_at = $1 WHERE id = $2 AND published_at IS NULL`, [
    new Date().toISOString(),
    req.params.id,
  ])
  res.redirect(303, '/admin/berita')
})

adminRoutes.post('/berita/:id/hapus', async (req, res) => {
  if (req.body?.confirmation !== 'delete') return res.sendStatus(400)
  await deleteArticle(req.params.id)
  res.redirect(303, '/admin/berita')
})

adminRoutes.get('/pengurus', async (_req, res) => {
  const [periods, officials, active] = await Promise.all([
    rows(`SELECT * FROM ${tables.periods} ORDER BY start_year DESC`),
    rows(`SELECT * FROM ${tables.officials} ORDER BY division, name`),
    one(`SELECT value FROM ${tables.settings} WHERE key = 'active_period'`),
  ])
  res.render('admin/officials', {
    title: res.locals.t.admin.nav.leadership,
    periods,
    officials,
    active: active?.value,
  })
})

adminRoutes.post('/pengurus/periode', async (req, res) => {
  const start = Number(field(req.body, 'start', 4))
  const end = Number(field(req.body, 'end', 4))
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1900 || end > 2200 || end < start) {
    return res
      .status(422)
      .render('message', {
        title: 'Periksa masa bakti',
        message: 'Masukkan tahun awal dan akhir yang valid.',
      })
  }
  await query(`INSERT INTO ${tables.periods} (id, start_year, end_year) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [`${start}-${end}`, start, end])
  res.redirect(303, '/admin/pengurus')
})

adminRoutes.post('/pengurus/aktif', async (req, res) => {
  const id = field(req.body, 'period', 16)
  if (!(await one(`SELECT id FROM ${tables.periods} WHERE id = $1`, [id]))) return res.sendStatus(404)
  await query(`UPDATE ${tables.settings} SET value = $1 WHERE key = 'active_period'`, [id])
  res.redirect(303, '/admin/pengurus')
})

adminRoutes.post('/pengurus/orang', async (req, res) => {
  const id = field(req.body, 'id', 80)
  const period = field(req.body, 'period', 16)
  const name = field(req.body, 'name', 100)
  const title = field(req.body, 'title', 100)
  const division = field(req.body, 'division', 100)
  const source = field(req.body, 'instagram', 300)
  const instagram = instagramProfile(source)
  if (
    !name ||
    !title ||
    !division ||
    (req.body.instagram && !instagram) ||
    !(await one(`SELECT id FROM ${tables.periods} WHERE id = $1`, [period]))
  ) {
    return res
      .status(422)
      .render('message', {
        title: 'Periksa data pengurus',
        message: 'Isi nama, jabatan, dan bidang. Isi tautan profil Instagram jika tersedia.',
      })
  }
  const duplicate = await one(
    `SELECT id FROM ${tables.officials} WHERE period_id = $1 AND name = $2 AND title = $3 AND id <> $4`,
    [period, name, title, id],
  )
  if (duplicate)
    return res
      .status(409)
      .render('message', {
        title: 'Pengurus sudah tercatat',
        message: 'Sunting data yang sudah ada dari daftar pengurus.',
      })
  if (id)
    await query(
      `UPDATE ${tables.officials} SET name = $1, title = $2, division = $3, instagram = $4 WHERE id = $5 AND period_id = $6`,
      [name, title, division, instagram || null, id, period],
    )
  else
    await query(`INSERT INTO ${tables.officials} (id, period_id, name, title, division, instagram) VALUES ($1, $2, $3, $4, $5, $6)`, [
      randomUUID(),
      period,
      name,
      title,
      division,
      instagram || null,
    ])
  res.redirect(303, '/admin/pengurus')
})

adminRoutes.get('/pengaturan', (_req, res) =>
  res.render('admin/settings', { title: res.locals.t.admin.nav.settings }),
)
adminRoutes.post('/pengaturan', async (req, res) => {
  await query(
    `INSERT INTO ${tables.settings} (key, value) VALUES ('tactlink', $1), ('tactlink_registration', $2)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [req.body?.tactlink === 'on' ? '1' : '0', req.body?.tactlink_registration === 'on' ? '1' : '0'],
  )
  res.redirect(303, '/admin/pengaturan')
})
