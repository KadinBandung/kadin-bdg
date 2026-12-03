const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

export async function verifySupabasePassword(email, password) {
  if (!url || !publishableKey) throw new Error('Supabase Auth is not configured.')

  const origin = new URL(url)
  const isSupabase = origin.protocol === 'https:' && !origin.port && /^[a-z0-9-]+\.supabase\.co$/.test(origin.hostname)
  const isLocal = !process.env.VERCEL && origin.protocol === 'http:' && origin.hostname === '127.0.0.1'
  if (!(isSupabase || isLocal) || origin.username || origin.password) throw new Error('Invalid Supabase Auth URL.')

  const response = await fetch(new URL('/auth/v1/token?grant_type=password', origin), {
    method: 'POST',
    headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  })
  if ([400, 401, 403].includes(response.status)) return null
  if (!response.ok) throw new Error('Supabase Auth is unavailable.')

  const { user } = await response.json()
  if (!user?.email_confirmed_at || typeof user.id !== 'string' || user.email?.toLowerCase() !== email ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(user.id)) return null
  return user.id
}
