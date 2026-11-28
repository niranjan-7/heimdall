import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import { join } from 'path'
import { ImageCache, extensionFor, mimeTypeFor } from '../src/main/imageCache'
import {
  IMAGE_SCHEME,
  isCacheableImageUrl,
  originalImageUrl,
  toLocalImageUrl
} from '../src/shared/imageUrl'

const TMDB = 'https://image.tmdb.org/t/p/w500/poster.jpg'
const ANILIST = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx16498.jpg'

describe('which images are cached', () => {
  it('accepts https images from TMDB and AniList', () => {
    expect(isCacheableImageUrl(TMDB)).toBe(true)
    expect(isCacheableImageUrl(ANILIST)).toBe(true)
    expect(isCacheableImageUrl('https://anilist.co/img/x.png')).toBe(true)
  })

  it.each([
    'http://image.tmdb.org/t/p/w500/poster.jpg',
    'https://image.tmdb.org.evil.com/poster.jpg',
    'https://evilimage.tmdb.org/poster.jpg',
    'https://example.com/poster.jpg',
    'file:///etc/passwd',
    'not a url',
    ''
  ])('rejects %s', (url) => {
    expect(isCacheableImageUrl(url)).toBe(false)
  })
})

describe('local image URLs', () => {
  it('round-trips a cacheable URL', () => {
    const local = toLocalImageUrl(TMDB) as string
    expect(local.startsWith(`${IMAGE_SCHEME}://i/`)).toBe(true)
    expect(originalImageUrl(local)).toBe(TMDB)
    expect(originalImageUrl(toLocalImageUrl(ANILIST) as string)).toBe(ANILIST)
  })

  it('leaves other URLs and empty values alone', () => {
    expect(toLocalImageUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg')
    expect(toLocalImageUrl(null)).toBeUndefined()
    expect(toLocalImageUrl(undefined)).toBeUndefined()
  })

  it('refuses to decode anything that is not a cacheable image', () => {
    const forged = `${IMAGE_SCHEME}://i/${Buffer.from('https://example.com/x.jpg').toString('base64url')}`
    expect(originalImageUrl(forged)).toBeNull()
    expect(originalImageUrl('https://image.tmdb.org/a.jpg')).toBeNull()
    expect(originalImageUrl(`${IMAGE_SCHEME}://i/%%%`)).toBeNull()
  })
})

describe('file names', () => {
  it('uses the URL extension when known', () => {
    expect(extensionFor('https://image.tmdb.org/t/p/w500/a.PNG')).toBe('.png')
    expect(extensionFor('https://image.tmdb.org/t/p/w500/a.webp')).toBe('.webp')
    expect(extensionFor('https://image.tmdb.org/t/p/w500/a')).toBe('.jpg')
    expect(extensionFor('https://image.tmdb.org/t/p/w500/a.exe')).toBe('.jpg')
  })

  it('reports the type from the file', () => {
    expect(mimeTypeFor('/x/abc.png')).toBe('image/png')
    expect(mimeTypeFor('/x/abc.jpg')).toBe('image/jpeg')
    expect(mimeTypeFor('/x/abc')).toBe('image/jpeg')
  })
})

describe('the cache', () => {
  let dir = ''
  beforeEach(() => {
    dir = fs.mkdtempSync(join(os.tmpdir(), 'heimdall-img-'))
  })
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  const imageResponse = (bytes = 'IMG', type = 'image/jpeg'): Response =>
    new Response(bytes, { headers: { 'content-type': type } })

  it('downloads once, then serves the saved file', async () => {
    const fetcher = vi.fn(async () => imageResponse('PIXELS'))
    const cache = new ImageCache(join(dir, 'images'), fetcher as unknown as typeof fetch)
    const first = await cache.get(TMDB)
    const second = await cache.get(TMDB)
    expect(first).toBe(second)
    expect(fs.readFileSync(first as string, 'utf8')).toBe('PIXELS')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('shares one download between simultaneous requests', async () => {
    const fetcher = vi.fn(async () => imageResponse())
    const cache = new ImageCache(dir, fetcher as unknown as typeof fetch)
    await Promise.all([cache.get(TMDB), cache.get(TMDB), cache.get(TMDB)])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('still serves a saved image when offline', async () => {
    const online = new ImageCache(dir, (async () => imageResponse('A')) as unknown as typeof fetch)
    const file = await online.get(TMDB)
    const offline = new ImageCache(dir, (async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch)
    expect(await offline.get(TMDB)).toBe(file)
  })

  it('returns null, and saves nothing, when it cannot download', async () => {
    const offline = new ImageCache(dir, (async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch)
    expect(await offline.get(TMDB)).toBeNull()
    expect(fs.readdirSync(dir)).toEqual([])
  })

  it.each([
    [
      'an error page',
      () => new Response('nope', { status: 404, headers: { 'content-type': 'image/jpeg' } })
    ],
    ['something that is not an image', () => imageResponse('<html>', 'text/html')],
    ['an empty file', () => imageResponse('')],
    ['a huge file', () => imageResponse('x'.repeat(9 * 1024 * 1024))]
  ])('does not save %s', async (_name, make) => {
    const cache = new ImageCache(dir, (async () => make()) as unknown as typeof fetch)
    expect(await cache.get(TMDB)).toBeNull()
    expect(fs.readdirSync(dir).filter((f) => !f.endsWith('.partial'))).toEqual([])
  })

  it('never fetches an address outside the allowed hosts', async () => {
    const fetcher = vi.fn()
    const cache = new ImageCache(dir, fetcher as unknown as typeof fetch)
    expect(await cache.get('https://example.com/a.jpg')).toBeNull()
    expect(await cache.get('http://image.tmdb.org/a.jpg')).toBeNull()
    expect(fetcher).not.toHaveBeenCalled()
  })
})
