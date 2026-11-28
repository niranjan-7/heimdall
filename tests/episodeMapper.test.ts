import { describe, expect, it } from 'vitest'
import { Episode, TmdbEpisodeInfo, TmdbTvSeasonInfo } from '../src/shared/types'
import {
  absoluteToSeasonEpisode,
  applyTmdbEpisodes,
  mapEpisodes,
  seasonFromText,
  seasonOfEpisode
} from '../src/main/episodeMapper'

type Local = Pick<Episode, 'id' | 'fileName' | 'seasonFolder' | 'episodeNumber'>
const local = (id: string, fileName: string, seasonFolder: string, n: number | null): Local => ({
  id,
  fileName,
  seasonFolder,
  episodeNumber: n
})

const SEASONS: TmdbTvSeasonInfo[] = [
  { seasonNumber: 0, episodeCount: 3 },
  { seasonNumber: 1, episodeCount: 12 },
  { seasonNumber: 2, episodeCount: 24 },
  { seasonNumber: 3, episodeCount: 10 }
]

describe('season numbers in names', () => {
  it.each([
    ['Show.S02E05.1080p.WEB-DL.mkv', 2],
    ['Show - s1e09 - Title.mkv', 1],
    ['Show 3x07.avi', 3],
    ['Show Season 4 - 05.mkv', 4],
    ['Show Season_3_05.mkv', 3],
    ['Show 2nd Season - 05.mkv', 2],
    ['Specials', 0],
    ['Season 2', 2],
    ['S03 1080p BluRay', 3],
    ['Show S05 Complete', 5]
  ])('%s -> %s', (text, expected) => {
    expect(seasonFromText(text)).toBe(expected)
  })

  it.each([
    'Show 1920x1080.mkv',
    'Show - 05.mkv',
    'Show Season - 05.mkv',
    'Extras',
    'Breaking Bad',
    '[Group] Show - 12 (1080p).mkv'
  ])('finds no season in %s', (text) => {
    expect(seasonFromText(text)).toBeNull()
  })

  it('prefers the file name over the folder, and uses only the last folder segment', () => {
    expect(seasonOfEpisode({ fileName: 'Show.S02E01.mkv', seasonFolder: 'Season 1' })).toBe(2)
    expect(seasonOfEpisode({ fileName: '05.mkv', seasonFolder: 'Show 2008/Season 3' })).toBe(3)
    expect(seasonOfEpisode({ fileName: '05.mkv', seasonFolder: 'Season 3/Extras' })).toBeNull()
  })
})

describe('absolute numbering', () => {
  it('walks through the seasons', () => {
    expect(absoluteToSeasonEpisode(1, SEASONS)).toEqual({ season: 1, episode: 1 })
    expect(absoluteToSeasonEpisode(12, SEASONS)).toEqual({ season: 1, episode: 12 })
    expect(absoluteToSeasonEpisode(13, SEASONS)).toEqual({ season: 2, episode: 1 })
    expect(absoluteToSeasonEpisode(36, SEASONS)).toEqual({ season: 2, episode: 24 })
    expect(absoluteToSeasonEpisode(46, SEASONS)).toEqual({ season: 3, episode: 10 })
    expect(absoluteToSeasonEpisode(47, SEASONS)).toBeNull()
  })
})

describe('matching local files to TMDB', () => {
  it('uses the season in the file name', () => {
    const map = mapEpisodes(
      [local('a', 'Show.S01E01.mkv', 'Season 1', 1), local('b', 'Show.S02E05.mkv', 'Season 2', 5)],
      SEASONS
    )
    expect(map.get('a')).toEqual({ season: 1, episode: 1 })
    expect(map.get('b')).toEqual({ season: 2, episode: 5 })
  })

  it('uses the season folder when file names have only an episode number', () => {
    const map = mapEpisodes(
      [local('a', 'Episode 03.mkv', 'Season 2', 3), local('b', 'Episode 04.mkv', 'Season 2', 4)],
      SEASONS
    )
    expect(map.get('a')).toEqual({ season: 2, episode: 3 })
    expect(map.get('b')).toEqual({ season: 2, episode: 4 })
  })

  it('maps specials to season 0', () => {
    const map = mapEpisodes([local('a', 'Behind the scenes 01.mkv', 'Specials', 1)], SEASONS)
    expect(map.get('a')).toEqual({ season: 0, episode: 1 })
  })

  it('treats numbers that fit in season 1 as season 1 when nothing says otherwise', () => {
    const map = mapEpisodes(
      [
        local('a', 'Show - 01.mkv', 'All Episodes', 1),
        local('b', 'Show - 12.mkv', 'All Episodes', 12)
      ],
      SEASONS
    )
    expect(map.get('a')).toEqual({ season: 1, episode: 1 })
    expect(map.get('b')).toEqual({ season: 1, episode: 12 })
  })

  it('treats bigger numbers in a flat folder as absolute numbering', () => {
    const map = mapEpisodes(
      [
        local('a', 'Show - 01.mkv', 'All Episodes', 1),
        local('b', 'Show - 30.mkv', 'All Episodes', 30)
      ],
      SEASONS
    )
    expect(map.get('a')).toEqual({ season: 1, episode: 1 })
    expect(map.get('b')).toEqual({ season: 2, episode: 18 })
  })

  it('leaves extras without a number unmatched', () => {
    const map = mapEpisodes(
      [
        local('a', 'Show - NCOP.mkv', 'All Episodes', null),
        local('b', 'Show - 01.mkv', 'All Episodes', 1)
      ],
      SEASONS
    )
    expect(map.has('a')).toBe(false)
    expect(map.has('b')).toBe(true)
  })

  it('falls back to season 1 when TMDB lists no seasons', () => {
    expect(mapEpisodes([local('a', 'Show - 99.mkv', 'All Episodes', 99)], [])).toEqual(
      new Map([['a', { season: 1, episode: 99 }]])
    )
  })
})

describe('writing TMDB details onto episodes', () => {
  const ep = (id: string, extra: Partial<Episode> = {}): Episode => ({
    id,
    filePath: `/v/${id}.mkv`,
    fileName: `${id}.mkv`,
    title: id,
    seasonName: 'Season 1',
    seasonFolder: 'Season 1',
    episodeNumber: 1,
    timeSec: 0,
    durationSec: 0,
    completed: false,
    lastWatchedAt: null,
    ...extra
  })
  const info: TmdbEpisodeInfo = {
    seasonNumber: 1,
    episodeNumber: 1,
    name: 'Pilot',
    airDate: '2008-01-20',
    overview: 'A teacher...',
    stillUrl: 'https://image.tmdb.org/t/p/w300/a.jpg'
  }

  it('sets title, date, summary, still and position', () => {
    const episodes = [ep('a')]
    const titled = applyTmdbEpisodes(episodes, new Map([['a', { season: 1, episode: 1 }]]), [info])
    expect(titled).toBe(1)
    expect(episodes[0]).toMatchObject({
      tmdbTitle: 'Pilot',
      airDate: '2008-01-20',
      overview: 'A teacher...',
      stillUrl: 'https://image.tmdb.org/t/p/w300/a.jpg',
      seasonNumber: 1,
      tmdbEpisodeNumber: 1
    })
  })

  it('keeps the position when TMDB has no entry, and clears older details first', () => {
    const episodes = [ep('a', { tmdbTitle: 'Old', overview: 'Old text', seasonNumber: 9 })]
    applyTmdbEpisodes(episodes, new Map([['a', { season: 1, episode: 7 }]]), [info])
    expect(episodes[0].tmdbTitle).toBeUndefined()
    expect(episodes[0].overview).toBeUndefined()
    expect(episodes[0]).toMatchObject({ seasonNumber: 1, tmdbEpisodeNumber: 7 })
  })

  it('clears unmatched episodes', () => {
    const episodes = [ep('a', { tmdbTitle: 'Old', seasonNumber: 1, tmdbEpisodeNumber: 1 })]
    applyTmdbEpisodes(episodes, new Map(), [info])
    expect(episodes[0].tmdbTitle).toBeUndefined()
    expect(episodes[0].seasonNumber).toBeUndefined()
  })
})
