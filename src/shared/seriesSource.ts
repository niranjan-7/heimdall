import { MetadataSource, Series } from './types'

/** Series linked before `metadataSource` existed still count as AniList. */
export function sourceOf(
  series: Pick<Series, 'metadataSource' | 'aniListId'>
): MetadataSource | null {
  return series.metadataSource ?? (series.aniListId ? 'anilist' : null)
}
