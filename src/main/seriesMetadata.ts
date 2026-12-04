import { basename } from 'path'
import {
  AniListMediaInfo,
  Series,
  TmdbEpisodeInfo,
  TmdbTvDetails,
  TmdbTvSearchResult
} from '../shared/types'
import { applyTmdbEpisodes, clearTmdbEpisodeFields, mapEpisodes } from './episodeMapper'
import { stripSeasonMarkers } from './fillerMatcher'
import { sourceOf } from '../shared/seriesSource'
import { MatchDecision, chooseSource } from './seriesMatcher'

/** What the metadata service needs from the outside; tests pass fakes. */
export interface MetadataDeps {
  searchAniList(query: string): Promise<AniListMediaInfo[]>
  searchTv(query: string): Promise<TmdbTvSearchResult[]>
  getTv(tmdbId: number): Promise<TmdbTvDetails | null>
  getSeason(tmdbId: number, seasonNumber: number): Promise<TmdbEpisodeInfo[]>
}

const DETAILS_TTL_MS = 10 * 60 * 1000
const SEASON_FETCH_LIMIT = 3

export { sourceOf }

/** Removes everything that came from TMDB (series and episodes). */
export function clearTmdbFields(series: Series): void {
  if (series.metadataSource === 'tmdb') series.metadataSource = null
  series.tmdbId = null
  series.overview = null
  series.genres = undefined
  series.network = null
  series.firstAirYear = null
  clearTmdbEpisodeFields(series.episodes)
}

/** Removes the AniList link and its progress, e.g. when the series is matched to TMDB instead. */
export function clearAniListFields(series: Series): void {
  series.aniListId = null
  series.aniListTitle = null
  series.aniListTotalEpisodes = null
  series.aniListProgress = null
  series.aniListStatus = null
}

/** The query sent to TMDB: no year, brackets or season markers. */
export function tmdbQueryFor(title: string): string {
  const cleaned = title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\b(?:19|20)\d\d\b/g, ' ')
  return stripSeasonMarkers(cleaned).replace(/\s+/g, ' ').trim() || title
}

export class SeriesMetadataService {
  private deps: MetadataDeps
  private detailsCache = new Map<number, { at: number; details: TmdbTvDetails }>()

  constructor(deps: MetadataDeps) {
    this.deps = deps
  }

  /** Searches AniList and TMDB for a new series and says which one (if any) fits. */
  public async decide(series: Series): Promise<MatchDecision> {
    const query = tmdbQueryFor(series.title)
    const [anilist, tmdb] = await Promise.all([
      this.deps.searchAniList(series.title).catch(() => [] as AniListMediaInfo[]),
      this.deps.searchTv(query).catch(() => [] as TmdbTvSearchResult[])
    ])
    return chooseSource(
      {
        title: series.title,
        folderName: basename(series.rootPath),
        fileNames: series.episodes.slice(0, 40).map((e) => e.fileName)
      },
      anilist,
      tmdb
    )
  }

  private async details(tmdbId: number): Promise<TmdbTvDetails | null> {
    const cached = this.detailsCache.get(tmdbId)
    if (cached && Date.now() - cached.at < DETAILS_TTL_MS) return cached.details
    const details = await this.deps.getTv(tmdbId)
    if (details) this.detailsCache.set(tmdbId, { at: Date.now(), details })
    return details
  }

  /**
   * Matches the series to a TMDB show: title, artwork, summary, genres and, for every local
   * episode that can be placed, its TMDB title, air date, summary and still. Throws if TMDB can't
   * be reached, so the caller can tell the user instead of half-linking.
   */
  public async linkTmdb(series: Series, tmdbId: number): Promise<void> {
    const details = await this.details(tmdbId)
    if (!details) {
      throw new Error('Could not load this show from TMDB. Check your connection or API key.')
    }
    clearAniListFields(series)
    series.metadataSource = 'tmdb'
    series.tmdbId = details.id
    series.title = details.name
    series.coverImage = details.posterUrl ?? null
    series.bannerImage = details.backdropUrl ?? null
    series.overview = details.overview ?? null
    series.genres = details.genres
    series.network = details.network ?? null
    series.firstAirYear = details.firstAirYear ?? null
    series.updatedAt = Date.now()
    await this.refreshEpisodes(series)
  }

  /**
   * Fetches the seasons the local files fall in and fills in the episodes. Safe to call again after
   * a rescan; offline, the details already saved on the episodes are left alone.
   * Returns false when TMDB could not be reached.
   */
  public async refreshEpisodes(series: Series): Promise<boolean> {
    if (series.metadataSource !== 'tmdb' || !series.tmdbId) return false
    const details = await this.details(series.tmdbId)
    if (!details) return false

    const positions = mapEpisodes(series.episodes, details.seasons)
    const seasons = [...new Set([...positions.values()].map((p) => p.season))].sort((a, b) => a - b)

    const fetched: TmdbEpisodeInfo[] = []
    for (let i = 0; i < seasons.length; i += SEASON_FETCH_LIMIT) {
      const batch = seasons.slice(i, i + SEASON_FETCH_LIMIT)
      const results = await Promise.all(
        batch.map((n) => this.deps.getSeason(series.tmdbId as number, n).catch(() => []))
      )
      fetched.push(...results.flat())
    }
    // A failed season request must not wipe what is already saved: keep old fields if nothing came.
    if (seasons.length > 0 && fetched.length === 0) return false

    applyTmdbEpisodes(series.episodes, positions, fetched)
    series.updatedAt = Date.now()
    return true
  }
}
