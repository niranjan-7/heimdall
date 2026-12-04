import { describe, expect, it, vi } from 'vitest'
import { Episode, Series, TmdbEpisodeInfo, TmdbTvDetails } from '../src/shared/types'
import {
  MetadataDeps,
  SeriesMetadataService,
  clearAniListFields,
  clearTmdbFields,
  sourceOf,
  tmdbQueryFor
} from '../src/main/seriesMetadata'

const episode = (id: string, fileName: string, n: number, folder = 'Season 1'): Episode => ({
  id,
  filePath: `/tv/${fileName}`,
  fileName,
  title: id,
  seasonName: folder,
  seasonFolder: folder,
  episodeNumber: n,
  timeSec: 0,
  durationSec: 0,
  completed: false,
  lastWatchedAt: null
})

const series = (over: Partial<Series> = {}): Series => ({
  id: 's1',
  title: 'Breaking Bad',
  rootPath: '/tv/Breaking Bad (2008)',
  additionalPaths: [],
  episodes: [
    episode('e1', 'Breaking.Bad.S01E01.mkv', 1),
    episode('e2', 'Breaking.Bad.S01E02.mkv', 2),
    episode('e3', 'Breaking.Bad.S02E01.mkv', 1, 'Season 2')
  ],
  lastActiveEpisodeId: null,
  createdAt: 0,
  updatedAt: 0,
  ...over
})

const DETAILS: TmdbTvDetails = {
  id: 1396,
  name: 'Breaking Bad',
  firstAirYear: 2008,
  overview: 'A chemistry teacher...',
  genres: ['Drama', 'Crime'],
  network: 'AMC',
  posterUrl: 'https://image.tmdb.org/t/p/w500/poster.jpg',
  backdropUrl: 'https://image.tmdb.org/t/p/w1280/back.jpg',
  seasons: [
    { seasonNumber: 1, episodeCount: 7 },
    { seasonNumber: 2, episodeCount: 13 }
  ]
}

const SEASON_1: TmdbEpisodeInfo[] = [
  { seasonNumber: 1, episodeNumber: 1, name: 'Pilot', airDate: '2008-01-20' },
  { seasonNumber: 1, episodeNumber: 2, name: "Cat's in the Bag...", airDate: '2008-01-27' }
]
const SEASON_2: TmdbEpisodeInfo[] = [
  { seasonNumber: 2, episodeNumber: 1, name: 'Seven Thirty-Seven' }
]

function deps(over: Partial<MetadataDeps> = {}): MetadataDeps {
  return {
    searchAniList: vi.fn(async () => []),
    searchTv: vi.fn(async () => []),
    getTv: vi.fn(async () => DETAILS),
    getSeason: vi.fn(async (_id: number, n: number) => (n === 1 ? SEASON_1 : SEASON_2)),
    ...over
  }
}

describe('building the TMDB query', () => {
  it('drops years, brackets and season markers', () => {
    expect(tmdbQueryFor('Breaking Bad (2008)')).toBe('Breaking Bad')
    expect(tmdbQueryFor('Succession Season 2')).toBe('Succession')
    expect(tmdbQueryFor('[Group] Show 2019')).toBe('Show')
  })
})

describe('where a series gets its details from', () => {
  it('counts a series with an AniList id but no source as AniList', () => {
    expect(sourceOf({ aniListId: 5 })).toBe('anilist')
    expect(sourceOf({ aniListId: null })).toBeNull()
    expect(sourceOf({ metadataSource: 'tmdb', aniListId: null })).toBe('tmdb')
  })
})

describe('deciding for a new series', () => {
  it('picks TMDB for a western show even though AniList returns something', async () => {
    const d = deps({
      searchAniList: async () => [{ id: 7, title: { romaji: 'Bad Boys High' } }],
      searchTv: vi.fn(async () => [
        {
          id: 1396,
          name: 'Breaking Bad',
          firstAirYear: 2008,
          genreIds: [18],
          originCountry: ['US'],
          popularity: 90
        }
      ])
    })
    const decision = await new SeriesMetadataService(d).decide(series())
    expect(decision.source).toBe('tmdb')
    expect(d.searchTv).toHaveBeenCalledWith('Breaking Bad')
  })

  it('links nothing when offline', async () => {
    const d = deps({
      searchAniList: async () => {
        throw new Error('offline')
      },
      searchTv: async () => {
        throw new Error('offline')
      }
    })
    expect((await new SeriesMetadataService(d).decide(series())).source).toBe('none')
  })
})

describe('linking a TMDB show', () => {
  it('fills in the series and its episodes, and drops the AniList link', async () => {
    const s = series({
      aniListId: 42,
      aniListTitle: 'Wrong',
      aniListProgress: 3,
      metadataSource: 'anilist'
    })
    await new SeriesMetadataService(deps()).linkTmdb(s, 1396)

    expect(s).toMatchObject({
      metadataSource: 'tmdb',
      tmdbId: 1396,
      title: 'Breaking Bad',
      coverImage: DETAILS.posterUrl,
      bannerImage: DETAILS.backdropUrl,
      overview: 'A chemistry teacher...',
      genres: ['Drama', 'Crime'],
      network: 'AMC',
      firstAirYear: 2008,
      aniListId: null,
      aniListTitle: null,
      aniListProgress: null
    })
    expect(s.episodes.map((e) => e.tmdbTitle)).toEqual([
      'Pilot',
      "Cat's in the Bag...",
      'Seven Thirty-Seven'
    ])
    expect(s.episodes[2]).toMatchObject({ seasonNumber: 2, tmdbEpisodeNumber: 1 })
  })

  it('fetches only the seasons the files fall in', async () => {
    const d = deps()
    const s = series({ episodes: [episode('e1', 'Breaking.Bad.S02E01.mkv', 1, 'Season 2')] })
    await new SeriesMetadataService(d).linkTmdb(s, 1396)
    expect(d.getSeason).toHaveBeenCalledTimes(1)
    expect(d.getSeason).toHaveBeenCalledWith(1396, 2)
  })

  it('throws, and changes nothing, when TMDB cannot be reached', async () => {
    const s = series({ aniListId: 42, metadataSource: 'anilist' })
    const service = new SeriesMetadataService(deps({ getTv: async () => null }))
    await expect(service.linkTmdb(s, 1396)).rejects.toThrow(/Could not load/)
    expect(s.aniListId).toBe(42)
    expect(s.metadataSource).toBe('anilist')
  })

  it('reuses the show details for a few minutes', async () => {
    const d = deps()
    const service = new SeriesMetadataService(d)
    await service.linkTmdb(series(), 1396)
    await service.refreshEpisodes(
      Object.assign(series(), { metadataSource: 'tmdb' as const, tmdbId: 1396 })
    )
    expect(d.getTv).toHaveBeenCalledTimes(1)
  })
})

describe('refreshing episodes after a rescan', () => {
  it('maps new files and keeps working when only some seasons load', async () => {
    const s = series()
    const service = new SeriesMetadataService(deps())
    await service.linkTmdb(s, 1396)
    s.episodes.push(episode('e4', 'Breaking.Bad.S01E03.mkv', 3))
    expect(await service.refreshEpisodes(s)).toBe(true)
    expect(s.episodes[3]).toMatchObject({ seasonNumber: 1, tmdbEpisodeNumber: 3 })
    expect(s.episodes[0].tmdbTitle).toBe('Pilot')
  })

  it('keeps saved details when TMDB is unreachable', async () => {
    const s = series()
    await new SeriesMetadataService(deps()).linkTmdb(s, 1396)
    const offline = new SeriesMetadataService(deps({ getTv: async () => null }))
    expect(await offline.refreshEpisodes(s)).toBe(false)
    expect(s.episodes[0].tmdbTitle).toBe('Pilot')
  })

  it('keeps saved details when every season request fails', async () => {
    const s = series()
    await new SeriesMetadataService(deps()).linkTmdb(s, 1396)
    const flaky = new SeriesMetadataService(deps({ getSeason: async () => [] }))
    expect(await flaky.refreshEpisodes(s)).toBe(false)
    expect(s.episodes[0].tmdbTitle).toBe('Pilot')
  })

  it('does nothing for a series that is not matched to TMDB', async () => {
    expect(await new SeriesMetadataService(deps()).refreshEpisodes(series())).toBe(false)
  })
})

describe('clearing a link', () => {
  it('removes TMDB details from the series and its episodes', async () => {
    const s = series()
    await new SeriesMetadataService(deps()).linkTmdb(s, 1396)
    clearTmdbFields(s)
    expect(s.metadataSource).toBeNull()
    expect(s.tmdbId).toBeNull()
    expect(s.genres).toBeUndefined()
    expect(s.episodes.every((e) => e.tmdbTitle === undefined && e.seasonNumber === undefined)).toBe(
      true
    )
  })

  it('removes the AniList link and progress', () => {
    const s = series({
      aniListId: 1,
      aniListTitle: 'x',
      aniListTotalEpisodes: 12,
      aniListProgress: 3,
      aniListStatus: 'FINISHED'
    })
    clearAniListFields(s)
    expect(s).toMatchObject({
      aniListId: null,
      aniListTitle: null,
      aniListTotalEpisodes: null,
      aniListProgress: null,
      aniListStatus: null
    })
  })
})
