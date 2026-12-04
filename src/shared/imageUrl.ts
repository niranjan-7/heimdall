/**
 * Artwork shown in the library comes from AniList and TMDB. The app saves a copy on first use
 * (see src/main/imageCache.ts) and serves it through the `heimdall-image` protocol, so the library
 * still has its pictures offline. These helpers are shared by the main and renderer processes.
 */

export const IMAGE_SCHEME = 'heimdall-image'

/** Hosts whose images are cached; anything else is shown from its own URL. */
const IMAGE_HOSTS = ['image.tmdb.org', 'anilist.co']

export function isCacheableImageUrl(url: string | null | undefined): url is string {
  if (!url) return false
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:') return false
    return IMAGE_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))
  } catch {
    return false
  }
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))
}

/** `heimdall-image://i/<encoded original URL>` for a cacheable image, else the URL unchanged. */
export function toLocalImageUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined
  return isCacheableImageUrl(url) ? `${IMAGE_SCHEME}://i/${toBase64Url(url)}` : url
}

/** The original URL inside a `heimdall-image://` URL, or null if it is not one of ours. */
export function originalImageUrl(localUrl: string): string | null {
  try {
    const u = new URL(localUrl)
    if (u.protocol !== `${IMAGE_SCHEME}:`) return null
    const encoded = u.pathname.replace(/^\/+/, '')
    const original = fromBase64Url(encoded)
    return isCacheableImageUrl(original) ? original : null
  } catch {
    return null
  }
}
