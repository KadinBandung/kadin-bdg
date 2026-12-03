import * as zxing from '@zxing/library'
import sharp from 'sharp'

const { BinaryBitmap, DecodeHintType, HybridBinarizer, QRCodeReader, RGBLuminanceSource } = zxing
export const registrationQrLimit = 2 * 1024 * 1024

export async function readRegistrationQr(buffer) {
  if (!buffer || buffer.length < 8 || buffer.length > registrationQrLimit) return null
  const jpeg = buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
  const png = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  if (!jpeg && !png) return null

  try {
    const image = sharp(buffer, { autoOrient: true, limitInputPixels: 25_000_000 })
    const { format, pages } = await image.metadata()
    if (!['jpeg', 'png'].includes(format) || pages > 1) return null

    const webp = await image
      .flatten({ background: '#fff' })
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer()
    if (webp.length > registrationQrLimit) return null

    const { data, info } = await sharp(webp).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true })
    const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength)
    const luminance = new RGBLuminanceSource(pixels, info.width, info.height)
    const reader = new QRCodeReader()
    const hints = new Map([[DecodeHintType.TRY_HARDER, true]])
    for (const source of [luminance, luminance.invert()]) {
      try {
        if (reader.decode(new BinaryBitmap(new HybridBinarizer(source)), hints).getText().trim()) return webp
      } catch {}
    }
  } catch {}
  return null
}
