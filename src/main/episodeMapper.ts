import { Episode, TmdbEpisodeInfo, TmdbTvSeasonInfo } from '../shared/types'

/** Season number written in a file or folder name, or null. A "Specials" folder is season 0. */
export function seasonFromText(text: string): number | null {
  if (/^\s*specials?\s*$/i.test(text)) return 0
  const patterns: RegExp[] = [
    /\bS(\d{1,2})\s*E\d{1,3}/i, // S02E05
    /(?:^|[^\d])(\d{1,2})x\d{2,3}(?!\d)/i, // 2x05 (not 1920x1080)
    /\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i, // 2nd Season
    // "Season 2" / "Season_2", but not "Season - 05", where 05 is the episode.
    /(?<![a-z])season[\s._]*(\d{1,2})(?!\d)/i,
    /^\s*S(\d{1,2})\b/i, // "S02", "S02 1080p BluRay" as a folder name
    /[\s._-]S(\d{1,2})(?:[\s._-]|$)/i // "Show S02 Complete"
  ]
  for (const re of patterns) {
    const m = re.exec(text)
    if (m) return Number(m[1])
  }
  return null
}

/** Season of a local episode: its file name wins over the folder it is in. */
export function seasonOfEpisode(ep: Pick<Episode, 'fileName' | 'seasonFolder'>): number | null {
  const fromFile = seasonFromText(ep.fileName)
  if (fromFile !== null) return fromFile
  // Only the last folder segment names the season ("Show/Season 2" -> "Season 2").
  const folder = ep.seasonFolder.split(/[\\/]/).filter(Boolean).pop() ?? ''
  return seasonFromText(folder)
}

export interface TmdbPosition {
  season: number
  episode: number
}

/** "Episode 30" of a show with seasons of 12 and 24 episodes is season 3, episode 6... */
export function absoluteToSeasonEpisode(
  absolute: number,
  seasons: TmdbTvSeasonInfo[]
): TmdbPosition | null {
  let remaining = absolute
  for (const s of [...seasons].sort((a, b) => a.seasonNumber - b.seasonNumber)) {
    if (s.seasonNumber < 1) continue
    if (remaining <= s.episodeCount) return { season: s.seasonNumber, episode: remaining }
    remaining -= s.episodeCount
  }
  return null
}

/**
 * Matches local episodes to TMDB (season, episode):
 * - an episode with a season in its file or folder name keeps it, and its number is the episode;
 * - without any season information (one flat folder), numbers that fit in season 1 are season 1,
 *   and bigger numbers are treated as absolute numbering across the seasons ("Episode 30");
 * - episodes without a number (OVA, extras) are left unmatched.
 */
export function mapEpisodes(
  episodes: Array<Pick<Episode, 'id' | 'fileName' | 'seasonFolder' | 'episodeNumber'>>,
  seasons: TmdbTvSeasonInfo[]
): Map<string, TmdbPosition> {
  const result = new Map<string, TmdbPosition>()
  const numbered = episodes.filter((e) => e.episodeNumber !== null)
  const withSeason = numbered.map((e) => ({ e, season: seasonOfEpisode(e) }))

  const anySeason = withSeason.some((x) => x.season !== null)
  const firstSeason = seasons.find((s) => s.seasonNumber === 1)
  const regular = seasons.filter((s) => s.seasonNumber >= 1)

  if (anySeason) {
    for (const { e, season } of withSeason) {
      if (season !== null) result.set(e.id, { season, episode: e.episodeNumber as number })
    }
    return result
  }

  const highest = Math.max(0, ...numbered.map((e) => e.episodeNumber as number))
  const fitsSeasonOne = !firstSeason || highest <= firstSeason.episodeCount || regular.length <= 1
  for (const { e } of withSeason) {
    const n = e.episodeNumber as number
    if (fitsSeasonOne) {
      result.set(e.id, { season: 1, episode: n })
    } else {
      const pos = absoluteToSeasonEpisode(n, seasons)
      if (pos) result.set(e.id, pos)
    }
  }
  return result
}

const keyOf = (season: number, episode: number): string => `${season}:${episode}`

/** Fields set from TMDB; cleared before every re-match so nothing stale stays. */
const TMDB_EPISODE_FIELDS = [
  'tmdbTitle',
  'airDate',
  'overview',
  'stillUrl',
  'seasonNumber',
  'tmdbEpisodeNumber'
] as const

export function clearTmdbEpisodeFields(episodes: Episode[]): void {
  for (const ep of episodes) for (const f of TMDB_EPISODE_FIELDS) delete ep[f]
}

/** Writes TMDB details onto the episodes that were matched. Returns how many got a title. */
export function applyTmdbEpisodes(
  episodes: Episode[],
  positions: Map<string, TmdbPosition>,
  tmdbEpisodes: TmdbEpisodeInfo[]
): number {
  const lookup = new Map(tmdbEpisodes.map((t) => [keyOf(t.seasonNumber, t.episodeNumber), t]))
  clearTmdbEpisodeFields(episodes)
  let titled = 0
  for (const ep of episodes) {
    const pos = positions.get(ep.id)
    if (!pos) continue
    ep.seasonNumber = pos.season
    ep.tmdbEpisodeNumber = pos.episode
    const info = lookup.get(keyOf(pos.season, pos.episode))
    if (!info) continue
    if (info.name) {
      ep.tmdbTitle = info.name
      titled++
    }
    if (info.airDate) ep.airDate = info.airDate
    if (info.overview) ep.overview = info.overview
    if (info.stillUrl) ep.stillUrl = info.stillUrl
  }
  return titled
}
