import {
  TmdbEpisodeInfo,
  TmdbMovieSearchResult,
  TmdbTvDetails,
  TmdbTvSearchResult
} from '../shared/types'

// Default fallback key for public movie metadata queries
const DEFAULT_TMDB_API_KEY = '20d774a3e2003c40fa978a3f81e35d21'

const API_BASE = 'https://api.themoviedb.org/3'
const IMAGE_BASE = 'https://image.tmdb.org/t/p'

const imageUrl = (size: string, path: unknown): string | undefined =>
  typeof path === 'string' && path ? `${IMAGE_BASE}/${size}${path}` : undefined

/** "2008-01-20" -> 2008 */
const yearOf = (date: unknown): number | undefined => {
  if (typeof date !== 'string') return undefined
  const year = parseInt(date.split('-')[0], 10)
  return Number.isNaN(year) ? undefined : year
}

const round1 = (n: unknown): number | undefined =>
  typeof n === 'number' && n > 0 ? Math.round(n * 10) / 10 : undefined

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapTvSearchResult(raw: any): TmdbTvSearchResult {
  return {
    id: raw.id,
    name: raw.name ?? '',
    originalName: raw.original_name || undefined,
    firstAirYear: yearOf(raw.first_air_date),
    posterUrl: imageUrl('w500', raw.poster_path),
    backdropUrl: imageUrl('w1280', raw.backdrop_path),
    overview: raw.overview || undefined,
    voteAverage: round1(raw.vote_average),
    genreIds: Array.isArray(raw.genre_ids) ? raw.genre_ids : [],
    originCountry: Array.isArray(raw.origin_country) ? raw.origin_country : [],
    popularity: typeof raw.popularity === 'number' ? raw.popularity : 0
  }
}

export function mapTvDetails(raw: any): TmdbTvDetails {
  return {
    id: raw.id,
    name: raw.name ?? '',
    originalName: raw.original_name || undefined,
    firstAirYear: yearOf(raw.first_air_date),
    overview: raw.overview || undefined,
    genres: (raw.genres || []).map((g: any) => g.name).filter(Boolean),
    network: raw.networks?.[0]?.name || undefined,
    status: raw.status || undefined,
    posterUrl: imageUrl('w500', raw.poster_path),
    backdropUrl: imageUrl('w1280', raw.backdrop_path),
    seasons: (raw.seasons || []).map((x: any) => ({
      seasonNumber: x.season_number,
      episodeCount: x.episode_count ?? 0,
      name: x.name || undefined
    })),
    imdbId: raw.external_ids?.imdb_id || undefined,
    tvdbId: raw.external_ids?.tvdb_id || undefined
  }
}

export function mapSeasonEpisodes(raw: any, seasonNumber: number): TmdbEpisodeInfo[] {
  return (raw?.episodes || []).map((e: any) => ({
    seasonNumber,
    episodeNumber: e.episode_number,
    name: e.name ?? '',
    airDate: e.air_date || undefined,
    overview: e.overview || undefined,
    stillUrl: imageUrl('w300', e.still_path),
    runtimeMinutes: typeof e.runtime === 'number' ? e.runtime : undefined
  }))
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export class TmdbService {
  private getApiKey(customKey?: string): string {
    return customKey && customKey.trim() ? customKey.trim() : DEFAULT_TMDB_API_KEY
  }

  /**
   * GET a TMDB v3 endpoint as JSON. If TMDB answers "too many requests" it waits (at most 5 s) and
   * tries once more. Returns null when offline, on other errors, or for an unknown id.
   */
  private async getJson(
    path: string,
    params: Record<string, string>,
    customApiKey?: string
  ): Promise<any | null> {
    const query = new URLSearchParams({ api_key: this.getApiKey(customApiKey), ...params })
    const url = `${API_BASE}${path}?${query.toString()}`
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8000)
        })
        if (res.status === 429 && attempt === 0) {
          const wait = Math.min(5, Number(res.headers.get('retry-after')) || 1)
          await new Promise((r) => setTimeout(r, wait * 1000))
          continue
        }
        return res.ok ? await res.json() : null
      } catch {
        return null
      }
    }
    return null
  }

  public async searchTv(
    query: string,
    year?: number | null,
    customApiKey?: string
  ): Promise<TmdbTvSearchResult[]> {
    const params: Record<string, string> = { query, include_adult: 'false' }
    if (year) params.first_air_date_year = String(year)
    const json = await this.getJson('/search/tv', params, customApiKey)
    return (json?.results || []).map(mapTvSearchResult)
  }

  public async getTv(tmdbId: number, customApiKey?: string): Promise<TmdbTvDetails | null> {
    const json = await this.getJson(
      `/tv/${tmdbId}`,
      { append_to_response: 'external_ids' },
      customApiKey
    )
    return json ? mapTvDetails(json) : null
  }

  public async getSeason(
    tmdbId: number,
    seasonNumber: number,
    customApiKey?: string
  ): Promise<TmdbEpisodeInfo[]> {
    const json = await this.getJson(`/tv/${tmdbId}/season/${seasonNumber}`, {}, customApiKey)
    return json ? mapSeasonEpisodes(json, seasonNumber) : []
  }

  public async searchMovie(
    query: string,
    year?: number | null,
    customApiKey?: string
  ): Promise<TmdbMovieSearchResult[]> {
    const apiKey = this.getApiKey(customApiKey)
    let url = `https://api.themoviedb.org/3/search/movie?api_key=${apiKey}&query=${encodeURIComponent(query)}&include_adult=false`
    if (year) {
      url += `&year=${year}`
    }

    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000)
      })

      if (!response.ok) {
        return []
      }

      const json = await response.json()
      const results: TmdbMovieSearchResult[] = (json.results || []).map((m: any) => {
        let releaseYear: number | undefined
        if (m.release_date) {
          const parsedYear = parseInt(m.release_date.split('-')[0], 10)
          if (!isNaN(parsedYear)) releaseYear = parsedYear
        }

        return {
          id: m.id,
          title: m.title,
          original_title: m.original_title,
          release_date: m.release_date,
          year: releaseYear,
          poster_path: m.poster_path
            ? `https://image.tmdb.org/t/p/w500${m.poster_path}`
            : undefined,
          backdrop_path: m.backdrop_path
            ? `https://image.tmdb.org/t/p/w1280${m.backdrop_path}`
            : undefined,
          overview: m.overview,
          vote_average: m.vote_average ? Math.round(m.vote_average * 10) / 10 : undefined,
          genre_ids: m.genre_ids
        }
      })

      return results
    } catch {
      return []
    }
  }

  public async getMovieDetails(tmdbId: number, customApiKey?: string): Promise<any> {
    const apiKey = this.getApiKey(customApiKey)
    const url = `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${apiKey}&append_to_response=credits`

    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000)
      })

      if (!response.ok) return null
      const m = await response.json()

      let releaseYear: number | undefined
      if (m.release_date) {
        const parsedYear = parseInt(m.release_date.split('-')[0], 10)
        if (!isNaN(parsedYear)) releaseYear = parsedYear
      }

      // Extract director from crew
      let director: string | undefined
      if (m.credits && m.credits.crew) {
        const d = m.credits.crew.find((c: any) => c.job === 'Director')
        if (d) director = d.name
      }

      return {
        id: m.id,
        title: m.title,
        year: releaseYear,
        poster_path: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : undefined,
        backdrop_path: m.backdrop_path
          ? `https://image.tmdb.org/t/p/w1280${m.backdrop_path}`
          : undefined,
        overview: m.overview,
        vote_average: m.vote_average ? Math.round(m.vote_average * 10) / 10 : undefined,
        genres: (m.genres || []).map((g: any) => g.name),
        director
      }
    } catch {
      return null
    }
  }
}
