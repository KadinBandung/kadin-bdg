import { Router } from 'express'
import { sendCover } from '../article-cover.js'
import { activeLeadership, articleById, publishedArticles } from '../database.js'

export const publicRoutes = Router()

const withExcerpt = (res) => (entry) => {
  const article = res.locals.localizeArticle(entry)
  const lead = article.body.split(/\n\s*\n/, 1)[0].replace(/\s+/g, ' ')
  const excerpt = lead.length <= 180 ? lead : `${lead.slice(0, 180).replace(/\s+\S*$/, '')}…`
  return { ...article, excerpt }
}

publicRoutes.get('/', async (_req, res) => {
  const [leadership, articles] = await Promise.all([activeLeadership(), publishedArticles()])
  const groups = Object.groupBy(leadership.officials, (person) => person.division)
  res.render('home', {
    title: res.locals.t.siteName,
    period: leadership.period,
    groups: res.locals.localizeGroups(groups),
    chair: res.locals.localizeOfficial(leadership.chair),
    articles: articles.slice(0, 3).map(withExcerpt(res)),
  })
})

for (const section of ['tentang', 'kepengurusan', 'keanggotaan', 'kontak']) {
  publicRoutes.get(`/${section}`, (_req, res) => res.redirect(`/#${section}`))
}

publicRoutes.get('/berita', async (_req, res) =>
  res.render('news', {
    title: res.locals.t.news.eyebrow,
    articles: (await publishedArticles()).map(withExcerpt(res)),
  }),
)

publicRoutes.get('/berita/cover/:id', (req, res) => sendCover(req, res, true))

publicRoutes.get('/berita/:id', async (req, res, next) => {
  const raw = await articleById(req.params.id, true)
  if (!raw) return next()
  const article = res.locals.localizeArticle(raw)
  res.render('article', { title: article.title, article, preview: false })
})
