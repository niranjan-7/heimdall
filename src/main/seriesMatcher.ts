import { AniListMediaInfo, MetadataSource, TmdbTvSearchResult } from '../shared/types'
import { normalizeTitle, stripSeasonMarkers, titleSimilarity } from './fillerMatcher'

/** A candidate must score at least this to be picked automatically; otherwise nothing is linked. */
export const MATCH_THRESHOLD = 0.8
/** Two candidates this close are treated as a tie between AniList and TMDB. */
const TIE_MARGIN = 0.03
/** TMDB's genre id for "Animation". */
const ANIMATION_GENRE_ID = 16

export interface LocalSeriesHints {
  /** Title the folder scanner produced. */
  title: string
  /** Name of the series' root folder. */
  folderName: string
  /** A sample of the video file names. */
  fileNames: string[]
}

/** A year written in a folder name: "Show (2008)", "Show [2008]" or "Show.2008". */
export function yearFromName(name: string): number | null {
  const m = /[([.\s]((?:19|20)\d\d)(?:[)\].\s]|$)/.exec(name)
  return m ? Number(m[1]) : null
}

const CJK = /[぀-ヿ㐀-鿿가-힯]/
const FANSUB_GROUP = /^\s*\[[^\]]+\]/
const SCENE_EPISODE = /\bS\d{1,2}\s*E\d{1,3}\b|\b\d{1,2}x\d{2,3}\b/i
const DASH_NUMBER = /\s-\s*\d{1,4}(?:v\d)?(?:\s|\.|\[|\(|$)/

/**
 * Whether the files look like an anime library: fansub groups in brackets, Japanese or Korean
 * characters, or "Title - 05" numbering without any SxxEyy. Used only to break ties.
 */
export function looksLikeAnime(hints: LocalSeriesHints): boolean {
  if (CJK.test(hints.title) || CJK.test(hints.folderName)) return true
  const names = hints.fileNames
  if (names.length === 0) return false
  const share = (re: RegExp): number => names.filter((n) => re.test(n)).length / names.length
  if (share(FANSUB_GROUP) >= 0.5) return true
  if (share(SCENE_EPISODE) > 0) return false
  return share(DASH_NUMBER) >= 0.6
}

/** The ways the local title is tried: as is, without (…), without a season marker, without a year. */
export function titleVariants(title: string): string[] {
  const noParens = title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
  const noYear = noParens.replace(/\b(?:19|20)\d\d\b/g, ' ')
  const out = new Set<string>()
  for (const t of [title, noParens, stripSeasonMarkers(noParens), stripSeasonMarkers(noYear)]) {
    const n = normalizeTitle(t)
    if (n) out.add(n)
  }
  return [...out]
}

/** "Demon Slayer: Kimetsu no Yaiba" -> "Demon Slayer" (the part before a colon or " - "). */
function beforeSubtitle(title: string): string {
  return title.split(/\s*[:：]\s*|\s+-\s+/)[0]
}

/** Weight for a match that only works after dropping the subtitle of a title. */
const SUBTITLE_WEIGHT = 0.97

function bestSimilarity(queries: string[], titles: Array<string | null | undefined>): number {
  let best = 0
  for (const raw of titles) {
    if (!raw) continue
    const full = normalizeTitle(raw)
    if (!full) continue
    const short = normalizeTitle(beforeSubtitle(raw))
    for (const q of queries) {
      best = Math.max(best, titleSimilarity(q, full))
      // A folder named "Demon Slayer" for "Demon Slayer: Kimetsu no Yaiba", or the reverse.
      if (short && short !== full)
        best = Math.max(best, SUBTITLE_WEIGHT * titleSimilarity(q, short))
    }
  }
  return best
}

function yearAdjustment(local: number | null, candidate: number | undefined): number {
  if (!local || !candidate) return 0
  const diff = Math.abs(local - candidate)
  if (diff === 0) return 0.08
  if (diff === 1) return 0.04
  return -0.08
}

export interface ScoredCandidate {
  source: MetadataSource
  score: number
  similarity: number
  /** TMDB entry that is Japanese animation (AniList probably knows it too). */
  animeLike?: boolean
}

/** Anime context moves the score a little towards AniList; anything else towards TMDB. */
const ANIME_BIAS = { anilist: [0.05, -0.05], tmdb: [-0.03, 0.05] } as const
const biasFor = (source: MetadataSource, anime: boolean): number =>
  ANIME_BIAS[source][anime ? 0 : 1]

export function scoreAniList(
  media: AniListMediaInfo,
  queries: string[],
  localYear: number | null,
  anime: boolean
): ScoredCandidate {
  const similarity = bestSimilarity(queries, [
    media.title.english,
    media.title.romaji,
    media.title.native
  ])
  const score = similarity + yearAdjustment(localYear, media.seasonYear) + biasFor('anilist', anime)
  return { source: 'anilist', score, similarity }
}

export function scoreTmdb(
  result: TmdbTvSearchResult,
  queries: string[],
  localYear: number | null,
  anime: boolean
): ScoredCandidate {
  const similarity = bestSimilarity(queries, [result.name, result.originalName])
  const animeLike =
    result.genreIds.includes(ANIMATION_GENRE_ID) && result.originCountry.includes('JP')
  const score = similarity + yearAdjustment(localYear, result.firstAirYear) + biasFor('tmdb', anime)
  return { source: 'tmdb', score, similarity, animeLike }
}

export type MatchDecision =
  | { source: 'anilist'; media: AniListMediaInfo; score: number }
  | { source: 'tmdb'; result: TmdbTvSearchResult; score: number }
  | { source: 'none' }

/**
 * Picks where a newly added series gets its details from.
 *
 * Every AniList and TMDB result is scored on title similarity (best of English / romaji / original
 * names against the folder title), the year in the folder name, and whether the files look like
 * anime. Nothing below MATCH_THRESHOLD is linked, so a Western show is no longer attached to the
 * nearest-sounding anime. When both sources have a good match, AniList wins for anime (it tracks
 * progress) and TMDB for everything else.
 */
export function chooseSource(
  hints: LocalSeriesHints,
  anilist: AniListMediaInfo[],
  tmdb: TmdbTvSearchResult[]
): MatchDecision {
  const queries = [...new Set([...titleVariants(hints.title), ...titleVariants(hints.folderName)])]
  const localYear = yearFromName(hints.folderName) ?? yearFromName(hints.title)

  const best = <T>(items: T[], score: (item: T) => ScoredCandidate) =>
    items
      .map((item) => ({ item, scored: score(item) }))
      .sort((a, b) => b.scored.score - a.scored.score)[0]

  // Files that look like anime, or TMDB's own best entry being Japanese animation, put the
  // decision in an anime context. Scene-style names ("Death Note S01E01") are not enough alone.
  const topTmdb = best(tmdb, (r) => scoreTmdb(r, queries, localYear, false))
  const anime =
    looksLikeAnime(hints) ||
    (!!topTmdb && !!topTmdb.scored.animeLike && topTmdb.scored.similarity >= 0.9)

  const a = best(anilist, (m) => scoreAniList(m, queries, localYear, anime))
  const t = best(tmdb, (r) => scoreTmdb(r, queries, localYear, anime))

  const aOk = !!a && a.scored.score >= MATCH_THRESHOLD
  const tOk = !!t && t.scored.score >= MATCH_THRESHOLD
  if (!aOk && !tOk) return { source: 'none' }

  if (aOk && tOk) {
    const gap = a.scored.score - t.scored.score
    const preferAniList = anime || t.scored.animeLike
    if (Math.abs(gap) <= TIE_MARGIN) {
      return preferAniList
        ? { source: 'anilist', media: a.item, score: a.scored.score }
        : { source: 'tmdb', result: t.item, score: t.scored.score }
    }
    return gap > 0
      ? { source: 'anilist', media: a.item, score: a.scored.score }
      : { source: 'tmdb', result: t.item, score: t.scored.score }
  }
  return aOk
    ? { source: 'anilist', media: a.item, score: a.scored.score }
    : {
        source: 'tmdb',
        result: (t as NonNullable<typeof t>).item,
        score: (t as NonNullable<typeof t>).scored.score
      }
}
