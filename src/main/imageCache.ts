import { createHash } from 'crypto'
import * as fs from 'fs'
import { join } from 'path'
import { isCacheableImageUrl } from '../shared/imageUrl'

const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}

/** File extension taken from the URL path (".jpg" if it has none we know). */
export function extensionFor(url: string): string {
  try {
    const m = /\.[a-z0-9]+$/i.exec(new URL(url).pathname)
    const ext = m ? m[0].toLowerCase() : ''
    return ext in MIME_BY_EXT ? ext : '.jpg'
  } catch {
    return '.jpg'
  }
}

export function mimeTypeFor(filePath: string): string {
  const m = /\.[a-z0-9]+$/i.exec(filePath)
  return (m && MIME_BY_EXT[m[0].toLowerCase()]) || 'image/jpeg'
}

/**
 * Saves artwork from AniList and TMDB on first use and serves it from disk afterwards, so the
 * library keeps its pictures offline and does not ask the image servers again on every launch.
 */
export class ImageCache {
  private dir: string
  private fetcher: typeof fetch
  private inflight = new Map<string, Promise<string | null>>()

  constructor(dir: string, fetcher: typeof fetch = fetch) {
    this.dir = dir
    this.fetcher = fetcher
  }

  public fileFor(url: string): string {
    const key = createHash('sha1').update(url).digest('hex')
    return join(this.dir, key + extensionFor(url))
  }

  /** Path of the saved image, downloading it first if needed. Null if it can't be had. */
  public get(url: string): Promise<string | null> {
    if (!isCacheableImageUrl(url)) return Promise.resolve(null)
    const file = this.fileFor(url)
    if (fs.existsSync(file)) return Promise.resolve(file)

    const pending = this.inflight.get(file)
    if (pending) return pending
    const job = this.download(url, file).finally(() => this.inflight.delete(file))
    this.inflight.set(file, job)
    return job
  }

  private async download(url: string, file: string): Promise<string | null> {
    try {
      const res = await this.fetcher(url, { signal: AbortSignal.timeout(10_000) })
      if (!res.ok) return null
      const type = res.headers.get('content-type') || ''
      if (!type.startsWith('image/')) return null
      const bytes = Buffer.from(await res.arrayBuffer())
      if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return null

      fs.mkdirSync(this.dir, { recursive: true })
      const partial = `${file}.partial`
      fs.writeFileSync(partial, bytes)
      fs.renameSync(partial, file)
      return file
    } catch {
      return null
    }
  }
}
