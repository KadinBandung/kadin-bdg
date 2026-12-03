import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import multer from 'multer'
import { account, limitAuth, signIn } from '../auth.js'
import { one, query, tables, writeBatch } from '../database.js'
import { memberFields, types, validateMember } from '../forms.js'
import { readRegistrationQr, registrationQrLimit } from '../registration-qr.js'

export const memberRoutes = Router()

const findApplication = (id) => one(`SELECT * FROM ${tables.applications} WHERE user_id = $1`, [id])
const readQrUpload = multer({
  limits: { fileSize: registrationQrLimit + 1, files: 1, fields: 7, fieldSize: 2048, parts: 9 },
}).single('tactlinkQr')
const formView = (res, options = {}) =>
  res.render('register', {
    title: res.locals.t.forms.registerTitle,
    types,
    registrationQrLimit,
    error: '',
    values: {},
    ...options,
  })

memberRoutes.get('/daftar', (_req, res) => formView(res))

memberRoutes.post('/daftar', limitAuth, (req, res, next) => {
  readQrUpload(req, res, (error) => {
    if (error) {
      return formView(res.status(422), {
        values: memberFields(req.body),
        error: res.locals.t.forms.tactlink.invalidQr,
      })
    }
    next()
  })
}, async (req, res) => {
  const body = req.body ?? {}
  const values = memberFields(body)
  let current = res.locals.user?.email === values.email ? res.locals.user : null
  if (current && (await findApplication(current.id))) return res.redirect(303, '/akun')
  const password = body.password
  const errors = res.locals.t.forms.errors
  if (!validateMember(values) || body.consent !== 'yes') {
    return formView(res.status(422), {
      values,
      error: errors.completeData,
    })
  }
  if (!current && (
    typeof password !== 'string' ||
    password.length < 12 ||
    password.length > 128 ||
    password !== body.confirmPassword
  )) return formView(res.status(422), { values, error: errors.passwordRange })

  const qr = res.locals.registrationTactlink ? await readRegistrationQr(req.file?.buffer) : null
  if (res.locals.registrationTactlink && !qr) {
    return formView(res.status(422), { values, error: res.locals.t.forms.tactlink.invalidQr })
  }
  if (!current) {
    const created = await account(req, res, 'signUpEmail', {
      name: values.fullName,
      email: values.email,
      password,
    })
    if (!created?.user)
      return formView(res.status(409), {
        values,
        error: errors.accountExists,
      })
    current = created.user
  }
  const id = randomUUID()
  const now = new Date().toISOString()
  const application = {
    sql: `INSERT INTO ${tables.applications} (id, user_id, type, full_name, phone, email, consent_at, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT(user_id) DO NOTHING`,
    args: [id, current.id, values.type, values.fullName, values.phone, values.email, now, now],
  }
  if (qr) {
    await writeBatch([application, {
      sql: `INSERT INTO ${tables.applicationTactlinkQrs} (application_id, image)
            SELECT id, $1 FROM ${tables.applications} WHERE id = $2`,
      args: [qr, id],
    }])
  } else {
    await query(application.sql, application.args)
  }
  res.redirect(303, '/akun')
})

memberRoutes.get('/masuk', (_req, res) => res.redirect('/cek-pengajuan'))

memberRoutes.get('/cek-pengajuan', (_req, res) => {
  res.render('check-application', { title: res.locals.t.info.checkStatus, email: '', error: '' })
})

memberRoutes.post(['/cek-pengajuan', '/masuk'], limitAuth, (req, res) => signIn(req, res, 'member'))

memberRoutes.get('/akun', async (_req, res) => {
  if (!res.locals.user) return res.redirect('/cek-pengajuan')
  const application = await findApplication(res.locals.user.id)
  res.render('member', { title: res.locals.t.forms.myAppTitle, application, types, error: '' })
})

memberRoutes.post('/akun/perbaiki', async (req, res) => {
  if (!res.locals.user) return res.redirect(303, '/cek-pengajuan')
  const application = await findApplication(res.locals.user.id)
  if (application?.status !== 'Perlu Perbaikan' || application.decision) return res.redirect(303, '/akun')
  const values = memberFields({ ...req.body, email: application.email })
  if (!validateMember(values))
    return res
      .status(422)
      .render('member', {
        title: res.locals.t.forms.myAppTitle,
        application,
        types,
        error: res.locals.t.forms.errors.fixCheck,
      })
  await query(
    `UPDATE ${tables.applications} SET type = $1, full_name = $2, phone = $3, status = 'Diterima', updated_at = $4
     WHERE user_id = $5 AND status = 'Perlu Perbaikan' AND decision IS NULL`,
    [values.type, values.fullName, values.phone, new Date().toISOString(), res.locals.user.id],
  )
  res.redirect(303, '/akun')
})
