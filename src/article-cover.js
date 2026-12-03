import sharp from 'sharp'
import { uploadedCover } from './database.js'

export const coverUploadLimit = 1_000_000

export async function resizeCover(buffer) {
  const jpeg = buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
  const png = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  const webp = buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
  if (!(jpeg || png || webp)) return null

  const image = sharp(buffer, { autoOrient: true, limitInputPixels: 25_000_000 })
  const { format, pages } = await image.metadata()
  if (!['jpeg', 'png', 'webp'].includes(format) || pages > 1) return null
  const resized = await image
    .resize({ width: 1600, height: 900, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer()
  return resized.length <= coverUploadLimit ? resized : null
}

export async function sendCover(req, res, publishedOnly) {
  const cover = await uploadedCover(req.params.id, publishedOnly)
  if (!cover) return res.sendStatus(404)
  res.set('Cache-Control', publishedOnly ? 'public, no-cache' : 'private, no-store')
  res.type('image/webp').send(Buffer.from(cover.image))
}
