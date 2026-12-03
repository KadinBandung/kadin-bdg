export const types = ['UMKM', 'Perusahaan', 'Asosiasi', 'Lainnya']
export const styles = ['fasad', 'kemasan', 'potongan', 'prototipe', 'meja', 'kios']
export const postLimits = Object.freeze({ title: 120, body: 10_000 })
export const localTime = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'long',
  timeZone: 'Asia/Jakarta',
})

export function field(body, name, max) {
  const value = typeof body?.[name] === 'string' ? body[name].trim() : ''
  return value.length <= max ? value : ''
}

export function memberFields(body) {
  return {
    type: field(body, 'type', 20),
    fullName: field(body, 'fullName', 120),
    phone: field(body, 'phone', 30),
    email: field(body, 'email', 254).toLowerCase(),
  }
}

export function validateMember({ type, fullName, phone, email }) {
  return (
    types.includes(type) &&
    fullName.length >= 2 &&
    /^\+?[0-9 ()-]{8,24}$/.test(phone) &&
    phone.replace(/\D/g, '').length >= 8 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
}

export function coverUrl(value) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    return url.href
  } catch {
    return null
  }
}

export function embed(value) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const host = url.hostname.replace(/^www\./, '')
    if (host === 'instagram.com') {
      const post = url.pathname.match(/^\/(?:[a-z0-9._]+\/)?(p|reel)\/([a-zA-Z0-9_-]{5,40})\/?$/)
      if (!post) return null
      const source = `https://www.instagram.com/${post[1]}/${post[2]}/`
      return { source, src: `${source}embed/`, name: 'Instagram' }
    }
    const id =
      host === 'youtu.be'
        ? url.pathname.slice(1)
        : host === 'youtube.com'
          ? url.pathname === '/watch'
            ? url.searchParams.get('v')
            : url.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{11})\/?$/)?.[1]
          : null
    if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return null
    return {
      source: `https://youtu.be/${id}`,
      src: `https://www.youtube-nocookie.com/embed/${id}`,
      name: 'YouTube',
    }
  } catch {
    return null
  }
}

export function instagramProfile(value) {
  const match = value.match(/^https:\/\/(?:www\.)?instagram\.com\/([a-zA-Z0-9._]{1,30})\/?$/)
  return match ? `https://www.instagram.com/${match[1]}/` : ''
}
