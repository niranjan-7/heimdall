import { toLocalImageUrl } from '../../../shared/imageUrl'

const inElectron = typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron')

/**
 * Where to load library artwork from. In the app, AniList and TMDB images go through the local
 * cache (saved on first use, so they also show offline); in a plain browser the URL is used as is.
 */
export function imageSrc(url: string | null | undefined): string | undefined {
  if (!url) return undefined
  return inElectron ? toLocalImageUrl(url) : url
}
