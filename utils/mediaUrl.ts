// utils/mediaUrl.ts
// The database stores object KEYS for files in the private Neon bucket (e.g. "uploads/<user>/<uuid>.jpg").
// Clients can't display a key, so every API response is passed through resolveMediaDeep(), which swaps
// keys for presigned GET URLs. Legacy absolute URLs (Cloudinary, Supabase, etc.) are left untouched.
import { getPresignedUrl } from './s3'

// Fields that may hold a storage key.
const MEDIA_FIELDS = new Set([
  'photo_url',
  'video_url',
  'avatar_url',
  'image_url',
  'media_url',
  'thumbnail_url',
  'cover_url',
  'banner_url',
  'avatar',
  'postPhoto',
])

// Key prefixes we are willing to sign (what upload routes actually write).
const KEY_PREFIXES = ['avatars/', 'uploads/', 'posts/', 'adverts/', 'events/', 'media/']

// Signed URLs are made stable for a whole window so the app's image cache keeps working
// (a new signature on every request would change the URL and defeat caching).
const WINDOW_MS = 24 * 60 * 60 * 1000 // signing date is snapped to the start of the day
const EXPIRES_IN = 3 * 24 * 60 * 60 // valid ≥ 2 days after any request in the window

const cache = new Map<string, { url: string; window: number }>()

export const isAbsoluteUrl = (v: string) => /^(https?:|data:|file:|blob:|content:)/i.test(v)

export const isStorageKey = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.length > 0 &&
  !isAbsoluteUrl(v) &&
  KEY_PREFIXES.some((p) => v.replace(/^\/+/, '').startsWith(p))

export async function signKey(rawKey: string): Promise<string> {
  const key = rawKey.replace(/^\/+/, '')
  const win = Math.floor(Date.now() / WINDOW_MS)
  const hit = cache.get(key)
  if (hit && hit.window === win) return hit.url

  const url = await getPresignedUrl(key, EXPIRES_IN, new Date(win * WINDOW_MS))
  cache.set(key, { url, window: win })
  if (cache.size > 5000) {
    // simple bound: drop the oldest entries
    for (const k of Array.from(cache.keys()).slice(0, 1000)) cache.delete(k)
  }
  return url
}

/**
 * Walk any JSON-able value and replace storage keys in known media fields with signed URLs.
 * Never throws: if signing fails the original value is kept.
 */
export async function resolveMediaDeep<T = any>(value: T, depth = 0): Promise<T> {
  if (value === null || value === undefined || depth > 8) return value
  if (Array.isArray(value)) {
    return (await Promise.all(value.map((v) => resolveMediaDeep(v, depth + 1)))) as any
  }
  if (typeof value !== 'object') return value
  if (value instanceof Date || Buffer.isBuffer(value)) return value

  const src: any = typeof (value as any).toJSON === 'function' ? (value as any).toJSON() : value
  if (src === null || typeof src !== 'object') return src
  const out: any = Array.isArray(src) ? [] : {}
  await Promise.all(
    Object.keys(src).map(async (k) => {
      const v = src[k]
      if (MEDIA_FIELDS.has(k) && isStorageKey(v)) {
        try {
          out[k] = await signKey(v)
        } catch (e) {
          console.warn('signKey failed for', v, (e as Error).message)
          out[k] = v
        }
      } else {
        out[k] = await resolveMediaDeep(v, depth + 1)
      }
    })
  )
  return out
}
