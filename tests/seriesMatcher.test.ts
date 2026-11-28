import { describe, expect, it } from 'vitest'
import { AniListMediaInfo, TmdbTvSearchResult } from '../src/shared/types'
import {
  chooseSource,
  looksLikeAnime,
  titleVariants,
  yearFromName
} from '../src/main/seriesMatcher'

const al = (
  id: number,
  english: string | null,
  romaji: string,
  seasonYear?: number
): AniListMediaInfo => ({
  id,
  title: { english: english ?? undefined, romaji },
  seasonYear
})

const tm = (
  id: number,
  name: string,
  firstAirYear?: number,
  opts: { anime?: boolean; originalName?: string } = {}
): TmdbTvSearchResult => ({
  id,
  name,
  originalName: opts.originalName,
  firstAirYear,
  genreIds: opts.anime ? [16, 10759] : [18],
  originCountry: opts.anime ? ['JP'] : ['US'],
  popularity: 10
})

const SCENE = (show: string): string[] =>
  [1, 2, 3, 4].map((n) => `${show.replace(/ /g, '.')}.S01E0${n}.1080p.WEB-DL.x265-GRP.mkv`)
const FANSUB = (show: string): string[] =>
  [1, 2, 3, 4].map((n) => `[SubsPlease] ${show} - 0${n} (1080p) [ABCD1234].mkv`)

interface Case {
  name: string
  folder: string
  files: string[]
  anilist: AniListMediaInfo[]
  tmdb: TmdbTvSearchResult[]
  expect: { source: 'anilist' | 'tmdb' | 'none'; id?: number }
}

// A wrong anime that an AniList search returns for a Western title (the old code linked it blindly).
const JUNK_ANIME = [al(900, 'Bad Boys High', 'Bad Boys High'), al(901, null, 'Breaking Dawn')]

const CASES: Case[] = [
  // --- Western TV: TMDB, even though AniList returns something ---
  {
    name: 'Breaking Bad',
    folder: 'Breaking Bad',
    files: SCENE('Breaking Bad'),
    anilist: JUNK_ANIME,
    tmdb: [tm(1396, 'Breaking Bad', 2008)],
    expect: { source: 'tmdb', id: 1396 }
  },
  {
    name: 'Game of Thrones',
    folder: 'Game of Thrones',
    files: SCENE('Game of Thrones'),
    anilist: [al(902, 'Game', 'Game')],
    tmdb: [tm(1399, 'Game of Thrones', 2011)],
    expect: { source: 'tmdb', id: 1399 }
  },
  {
    name: 'Stranger Things',
    folder: 'Stranger Things',
    files: SCENE('Stranger Things'),
    anilist: [],
    tmdb: [tm(66732, 'Stranger Things', 2016)],
    expect: { source: 'tmdb', id: 66732 }
  },
  {
    name: 'The Wire',
    folder: 'The Wire',
    files: SCENE('The Wire'),
    anilist: [al(903, null, 'Wire')],
    tmdb: [tm(1438, 'The Wire', 2002)],
    expect: { source: 'tmdb', id: 1438 }
  },
  {
    name: 'Better Call Saul with a year',
    folder: 'Better Call Saul (2015)',
    files: SCENE('Better Call Saul'),
    anilist: [],
    tmdb: [tm(60059, 'Better Call Saul', 2015)],
    expect: { source: 'tmdb', id: 60059 }
  },
  {
    name: 'The Office (US) picks the US show by year',
    folder: 'The Office (2005)',
    files: SCENE('The Office'),
    anilist: [],
    tmdb: [tm(2316, 'The Office', 2005), tm(2996, 'The Office', 2001)],
    expect: { source: 'tmdb', id: 2316 }
  },
  {
    name: 'The Office (UK) picks the UK show by year',
    folder: 'The Office (2001)',
    files: SCENE('The Office'),
    anilist: [],
    tmdb: [tm(2316, 'The Office', 2005), tm(2996, 'The Office', 2001)],
    expect: { source: 'tmdb', id: 2996 }
  },
  {
    name: 'Severance',
    folder: 'Severance',
    files: SCENE('Severance'),
    anilist: [],
    tmdb: [tm(95396, 'Severance', 2022)],
    expect: { source: 'tmdb', id: 95396 }
  },
  {
    name: 'Chernobyl (limited series)',
    folder: 'Chernobyl',
    files: SCENE('Chernobyl'),
    anilist: [al(904, null, 'Chernobyl no Hana')],
    tmdb: [tm(87108, 'Chernobyl', 2019)],
    expect: { source: 'tmdb', id: 87108 }
  },
  {
    name: 'Dark (German, original title differs)',
    folder: 'Dark',
    files: SCENE('Dark'),
    anilist: [al(905, 'Dark Gathering', 'Dark Gathering')],
    tmdb: [tm(70523, 'Dark', 2017, { originalName: 'Dark' })],
    expect: { source: 'tmdb', id: 70523 }
  },
  {
    name: 'The Mandalorian',
    folder: 'The Mandalorian',
    files: SCENE('The Mandalorian'),
    anilist: [],
    tmdb: [tm(82856, 'The Mandalorian', 2019)],
    expect: { source: 'tmdb', id: 82856 }
  },
  {
    name: 'Season marker in the folder name',
    folder: 'Succession Season 2',
    files: SCENE('Succession'),
    anilist: [],
    tmdb: [tm(76331, 'Succession', 2018)],
    expect: { source: 'tmdb', id: 76331 }
  },
  // --- Western animation: TMDB (not Japanese) ---
  {
    name: 'Arcane',
    folder: 'Arcane',
    files: SCENE('Arcane'),
    anilist: [al(906, 'Arcane Wars', 'Arcane Wars')],
    tmdb: [tm(94605, 'Arcane', 2021)],
    expect: { source: 'tmdb', id: 94605 }
  },
  {
    name: 'Avatar: The Last Airbender',
    folder: 'Avatar The Last Airbender',
    files: SCENE('Avatar The Last Airbender'),
    anilist: [al(907, 'Avatar', 'Avatar')],
    tmdb: [tm(246, 'Avatar: The Last Airbender', 2005)],
    expect: { source: 'tmdb', id: 246 }
  },
  // --- Anime: AniList, even though TMDB also has it ---
  {
    name: 'Attack on Titan (fansub)',
    folder: 'Attack on Titan',
    files: FANSUB('Shingeki no Kyojin'),
    anilist: [al(16498, 'Attack on Titan', 'Shingeki no Kyojin', 2013)],
    tmdb: [tm(1429, 'Attack on Titan', 2013, { anime: true, originalName: '進撃の巨人' })],
    expect: { source: 'anilist', id: 16498 }
  },
  {
    name: "Frieren: Beyond Journey's End",
    folder: "Frieren - Beyond Journey's End",
    files: FANSUB('Sousou no Frieren'),
    anilist: [al(154587, "Frieren: Beyond Journey's End", 'Sousou no Frieren', 2023)],
    tmdb: [tm(209867, "Frieren: Beyond Journey's End", 2023, { anime: true })],
    expect: { source: 'anilist', id: 154587 }
  },
  {
    name: 'One Piece with absolute numbering',
    folder: 'One Piece',
    files: [
      '[SubsPlease] One Piece - 1047 (1080p) [AAAA1111].mkv',
      '[SubsPlease] One Piece - 1048 (1080p) [BBBB2222].mkv'
    ],
    anilist: [al(21, 'ONE PIECE', 'ONE PIECE', 1999)],
    tmdb: [tm(37854, 'One Piece', 1999, { anime: true })],
    expect: { source: 'anilist', id: 21 }
  },
  {
    name: 'Mob Psycho 100',
    folder: 'Mob Psycho 100',
    files: FANSUB('Mob Psycho 100'),
    anilist: [al(21507, 'Mob Psycho 100', 'Mob Psycho 100', 2016)],
    tmdb: [tm(65942, 'Mob Psycho 100', 2016, { anime: true })],
    expect: { source: 'anilist', id: 21507 }
  },
  {
    name: 'Demon Slayer',
    folder: 'Demon Slayer',
    files: FANSUB('Kimetsu no Yaiba'),
    anilist: [al(101922, 'Demon Slayer: Kimetsu no Yaiba', 'Kimetsu no Yaiba', 2019)],
    tmdb: [tm(85937, 'Demon Slayer: Kimetsu no Yaiba', 2019, { anime: true })],
    expect: { source: 'anilist', id: 101922 }
  },
  {
    name: 'Jujutsu Kaisen Season 2',
    folder: 'Jujutsu Kaisen Season 2',
    files: FANSUB('Jujutsu Kaisen'),
    anilist: [
      al(145064, 'JUJUTSU KAISEN Season 2', 'Jujutsu Kaisen 2nd Season', 2023),
      al(113415, 'JUJUTSU KAISEN', 'Jujutsu Kaisen', 2020)
    ],
    tmdb: [tm(95479, 'Jujutsu Kaisen', 2020, { anime: true })],
    expect: { source: 'anilist' }
  },
  {
    name: 'Death Note (scene names, anime in TMDB)',
    folder: 'Death Note',
    files: SCENE('Death Note'),
    anilist: [al(1535, 'Death Note', 'Death Note', 2006)],
    tmdb: [tm(13916, 'Death Note', 2006, { anime: true })],
    expect: { source: 'anilist', id: 1535 }
  },
  {
    name: 'Steins;Gate punctuation',
    folder: 'Steins Gate',
    files: FANSUB('Steins;Gate'),
    anilist: [al(9253, 'Steins;Gate', 'Steins;Gate', 2011)],
    tmdb: [tm(42509, 'Steins;Gate', 2011, { anime: true })],
    expect: { source: 'anilist', id: 9253 }
  },
  {
    name: 'Fullmetal Alchemist: Brotherhood',
    folder: 'Fullmetal Alchemist Brotherhood',
    files: FANSUB('Fullmetal Alchemist Brotherhood'),
    anilist: [
      al(
        5114,
        'Fullmetal Alchemist: Brotherhood',
        'Hagane no Renkinjutsushi: FULLMETAL ALCHEMIST',
        2009
      )
    ],
    tmdb: [tm(31911, 'Fullmetal Alchemist: Brotherhood', 2009, { anime: true })],
    expect: { source: 'anilist', id: 5114 }
  },
  {
    name: 'Japanese folder name',
    folder: '進撃の巨人',
    files: [],
    anilist: [al(16498, 'Attack on Titan', 'Shingeki no Kyojin', 2013)],
    tmdb: [],
    expect: { source: 'none' }
  },
  {
    name: 'Anime only on TMDB',
    folder: 'Little Witch Show',
    files: FANSUB('Little Witch Show'),
    anilist: [],
    tmdb: [tm(5, 'Little Witch Show', 2020, { anime: true })],
    expect: { source: 'tmdb', id: 5 }
  },
  // --- Same title in both worlds: the files decide ---
  {
    name: 'Cowboy Bebop (anime, fansub files)',
    folder: 'Cowboy Bebop',
    files: FANSUB('Cowboy Bebop'),
    anilist: [al(1, 'Cowboy Bebop', 'Cowboy Bebop', 1998)],
    tmdb: [tm(30991, 'Cowboy Bebop', 1998, { anime: true }), tm(71912, 'Cowboy Bebop', 2021)],
    expect: { source: 'anilist', id: 1 }
  },
  {
    name: 'Cowboy Bebop (2021 live action)',
    folder: 'Cowboy Bebop (2021)',
    files: SCENE('Cowboy Bebop'),
    anilist: [al(1, 'Cowboy Bebop', 'Cowboy Bebop', 1998)],
    tmdb: [tm(30991, 'Cowboy Bebop', 1998, { anime: true }), tm(71912, 'Cowboy Bebop', 2021)],
    expect: { source: 'tmdb', id: 71912 }
  },
  // --- Nothing good: link nothing instead of the nearest sound-alike ---
  {
    name: 'Home videos',
    folder: 'Family Videos 2019',
    files: ['IMG_0001.mp4', 'IMG_0002.mp4'],
    anilist: [al(908, 'Family Guy', 'Family Guy')],
    tmdb: [tm(1434, 'Family Guy', 1999)],
    expect: { source: 'none' }
  },
  {
    name: 'Search returned nothing',
    folder: 'Some Obscure Show',
    files: SCENE('Some Obscure Show'),
    anilist: [],
    tmdb: [],
    expect: { source: 'none' }
  },
  {
    name: 'Only a similar-sounding title exists',
    folder: 'Breaking Bad',
    files: SCENE('Breaking Bad'),
    anilist: [al(909, 'Breaking Dawn', 'Breaking Dawn')],
    tmdb: [tm(2000, 'Baking Bad Habits', 2010)],
    expect: { source: 'none' }
  }
]

describe('choosing AniList or TMDB for a new series', () => {
  it.each(CASES)('$name', (c) => {
    const decision = chooseSource(
      { title: c.folder, folderName: c.folder, fileNames: c.files },
      c.anilist,
      c.tmdb
    )
    expect(decision.source).toBe(c.expect.source)
    if (c.expect.id !== undefined && decision.source === 'anilist') {
      expect(decision.media.id).toBe(c.expect.id)
    }
    if (c.expect.id !== undefined && decision.source === 'tmdb') {
      expect(decision.result.id).toBe(c.expect.id)
    }
  })

  it('has at least 30 cases', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(30)
  })
})

describe('clues from the local files', () => {
  it('reads a year from the folder name', () => {
    expect(yearFromName('Better Call Saul (2015)')).toBe(2015)
    expect(yearFromName('Show [2008] 1080p')).toBe(2008)
    expect(yearFromName('Show.2010')).toBe(2010)
    expect(yearFromName('Blade Runner 2049')).toBe(2049)
    expect(yearFromName('Show 1080p')).toBeNull()
  })

  it('recognises anime-style and scene-style file names', () => {
    expect(looksLikeAnime({ title: 'x', folderName: 'x', fileNames: FANSUB('Show') })).toBe(true)
    expect(looksLikeAnime({ title: 'x', folderName: 'x', fileNames: SCENE('Show') })).toBe(false)
    expect(looksLikeAnime({ title: 'ワンピース', folderName: 'x', fileNames: [] })).toBe(true)
    expect(
      looksLikeAnime({ title: 'x', folderName: 'x', fileNames: ['Show - 05.mkv', 'Show - 06.mkv'] })
    ).toBe(true)
    expect(looksLikeAnime({ title: 'x', folderName: 'x', fileNames: [] })).toBe(false)
  })

  it('tries the title with brackets, year and season marker removed', () => {
    const v = titleVariants('Succession (2018) Season 2')
    expect(v).toContain('succession')
    expect(v).toContain('succession 2018 season 2')
  })
})
