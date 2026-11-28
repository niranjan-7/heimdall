import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  TmdbService,
  mapSeasonEpisodes,
  mapTvDetails,
  mapTvSearchResult
} from '../src/main/tmdbService'

const SEARCH_ROW = {
  id: 1396,
  name: 'Breaking Bad',
  original_name: 'Breaking Bad',
  first_air_date: '2008-01-20',
  poster_path: '/poster.jpg',
  backdrop_path: '/back.jpg',
  overview: 'A chemistry teacher...',
  vote_average: 8.9123,
  genre_ids: [18, 80],
  origin_country: ['US'],
  popularity: 123.4
}

const DETAILS = {
  id: 1396,
  name: 'Breaking Bad',
  original_name: 'Breaking Bad',
  first_air_date: '2008-01-20',
  overview: 'A chemistry teacher...',
  genres: [
    { id: 18, name: 'Drama' },
    { id: 80, name: 'Crime' }
  ],
  networks: [{ name: 'AMC' }],
  status: 'Ended',
  poster_path: '/poster.jpg',
  backdrop_path: null,
  seasons: [
    { season_number: 0, episode_count: 11, name: 'Specials' },
    { season_number: 1, episode_count: 7, name: 'Season 1' }
  ],
  external_ids: { imdb_id: 'tt0903747', tvdb_id: 81189 }
}

describe('reading TMDB responses', () => {
  it('maps a search result', () => {
    expect(mapTvSearchResult(SEARCH_ROW)).toEqual({
      id: 1396,
      name: 'Breaking Bad',
      originalName: 'Breaking Bad',
      firstAirYear: 2008,
      posterUrl: 'https://image.tmdb.org/t/p/w500/poster.jpg',
      backdropUrl: 'https://image.tmdb.org/t/p/w1280/back.jpg',
      overview: 'A chemistry teacher...',
      voteAverage: 8.9,
      genreIds: [18, 80],
      originCountry: ['US'],
      popularity: 123.4
    })
  })

  it('copes with a sparse search result', () => {
    const r = mapTvSearchResult({ id: 5, name: 'X' })
    expect(r).toMatchObject({ id: 5, name: 'X', genreIds: [], originCountry: [], popularity: 0 })
    expect(r.firstAirYear).toBeUndefined()
    expect(r.posterUrl).toBeUndefined()
  })

  it('maps show details', () => {
    expect(mapTvDetails(DETAILS)).toMatchObject({
      id: 1396,
      name: 'Breaking Bad',
      firstAirYear: 2008,
      genres: ['Drama', 'Crime'],
      network: 'AMC',
      status: 'Ended',
      posterUrl: 'https://image.tmdb.org/t/p/w500/poster.jpg',
      seasons: [
        { seasonNumber: 0, episodeCount: 11, name: 'Specials' },
        { seasonNumber: 1, episodeCount: 7, name: 'Season 1' }
      ],
      imdbId: 'tt0903747',
      tvdbId: 81189
    })
    expect(mapTvDetails(DETAILS).backdropUrl).toBeUndefined()
  })

  it('maps the episodes of a season', () => {
    const eps = mapSeasonEpisodes(
      {
        episodes: [
          {
            episode_number: 1,
            name: 'Pilot',
            air_date: '2008-01-20',
            overview: 'x',
            still_path: '/s.jpg',
            runtime: 58
          },
          { episode_number: 2, name: 'Cat', air_date: null, still_path: null }
        ]
      },
      1
    )
    expect(eps[0]).toEqual({
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'Pilot',
      airDate: '2008-01-20',
      overview: 'x',
      stillUrl: 'https://image.tmdb.org/t/p/w300/s.jpg',
      runtimeMinutes: 58
    })
    expect(eps[1].airDate).toBeUndefined()
    expect(eps[1].stillUrl).toBeUndefined()
  })
})

describe('asking TMDB', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
    new Response(JSON.stringify(body), { status, headers })

  it('sends the key, the query and the year', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ results: [SEARCH_ROW] }))
    const results = await new TmdbService().searchTv('Breaking Bad', 2008, 'MYKEY')
    expect(results).toHaveLength(1)
    const url = new URL(String(spy.mock.calls[0][0]))
    expect(url.pathname).toBe('/3/search/tv')
    expect(url.searchParams.get('api_key')).toBe('MYKEY')
    expect(url.searchParams.get('query')).toBe('Breaking Bad')
    expect(url.searchParams.get('first_air_date_year')).toBe('2008')
  })

  it('asks for external ids with the show details', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(DETAILS))
    const details = await new TmdbService().getTv(1396)
    expect(details?.imdbId).toBe('tt0903747')
    expect(new URL(String(spy.mock.calls[0][0])).searchParams.get('append_to_response')).toBe(
      'external_ids'
    )
  })

  it('waits and tries once more when TMDB says slow down', async () => {
    vi.useFakeTimers()
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({}, 429, { 'retry-after': '2' }))
      .mockResolvedValueOnce(json({ episodes: [{ episode_number: 1, name: 'Pilot' }] }))
    const pending = new TmdbService().getSeason(1396, 1)
    await vi.advanceTimersByTimeAsync(2000)
    expect(await pending).toHaveLength(1)
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('gives up after one retry', async () => {
    vi.useFakeTimers()
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({}, 429))
    const pending = new TmdbService().getSeason(1396, 1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(await pending).toEqual([])
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('returns nothing when offline or the show is unknown', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))
    expect(await new TmdbService().searchTv('x')).toEqual([])
    expect(await new TmdbService().getTv(1)).toBeNull()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({}, 404))
    expect(await new TmdbService().getTv(1)).toBeNull()
  })
})
