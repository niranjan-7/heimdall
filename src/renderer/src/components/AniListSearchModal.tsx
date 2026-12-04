import React, { useEffect, useState } from 'react'
import { AniListMediaInfo, Series, TmdbTvSearchResult } from '../../../shared/types'
import { sourceOf } from '../../../shared/seriesSource'
import { Search, Sparkles, X, Check, Film, Tv } from 'lucide-react'

interface AniListSearchModalProps {
  isOpen: boolean
  series: Series
  onClose: () => void
  onLinked: (updatedSeries: Series) => void
}

type Tab = 'anilist' | 'tmdb'

const TABS: { id: Tab; label: string; hint: string }[] = [
  {
    id: 'anilist',
    label: 'AniList',
    hint: 'Anime: cover art, episode counts and progress tracking'
  },
  {
    id: 'tmdb',
    label: 'TMDB',
    hint: 'Other TV shows: posters, episode titles, air dates and summaries'
  }
]

const Poster: React.FC<{ src?: string; alt: string }> = ({ src, alt }) =>
  src ? (
    <img
      src={src}
      alt={alt}
      className="w-12 h-16 object-cover rounded-lg shrink-0 border border-zinc-800"
    />
  ) : (
    <div className="w-12 h-16 bg-zinc-800 rounded-lg shrink-0 flex items-center justify-center">
      <Film className="w-5 h-5 text-zinc-600" />
    </div>
  )

const LinkedBadge: React.FC = () => (
  <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-xs font-bold flex items-center gap-1">
    <Check className="w-3.5 h-3.5" />
    Linked
  </span>
)

const SelectButton: React.FC<{ busy: boolean; onClick: () => void }> = ({ busy, onClick }) => (
  <button
    type="button"
    disabled={busy}
    onClick={onClick}
    className="px-4 py-1.5 rounded-lg bg-bifrost-amber hover:bg-bifrost-glow text-zinc-950 font-bold text-xs transition-colors shadow-sm disabled:opacity-50"
  >
    {busy ? 'Linking...' : 'Select'}
  </button>
)

/** Fix match: choose where a series' title, artwork and episode details come from. */
export const AniListSearchModal: React.FC<AniListSearchModalProps> = ({
  isOpen,
  series,
  onClose,
  onLinked
}) => {
  const linkedSource = sourceOf(series)
  const [tab, setTab] = useState<Tab>(linkedSource === 'tmdb' ? 'tmdb' : 'anilist')
  const [query, setQuery] = useState(series.aniListTitle || series.title)
  const [aniResults, setAniResults] = useState<AniListMediaInfo[]>([])
  const [tmdbResults, setTmdbResults] = useState<TmdbTvSearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState<Record<Tab, boolean>>({ anilist: false, tmdb: false })
  const [linkingId, setLinkingId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const runSearch = async (which: Tab, text: string): Promise<void> => {
    if (!text.trim()) return
    setSearching(true)
    setError(null)
    setSearched((prev) => ({ ...prev, [which]: true }))
    try {
      if (which === 'anilist') setAniResults(await window.api.searchAniList(text))
      else setTmdbResults(await window.api.searchTmdbTv(text))
    } catch {
      setError('The search failed. Check your internet connection and try again.')
    } finally {
      setSearching(false)
    }
  }

  // Search the other source the first time its tab is opened.
  useEffect(() => {
    if (isOpen && !searched[tab]) runSearch(tab, query)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, isOpen])

  if (!isOpen) return null

  const handleSearch = (e?: React.FormEvent): void => {
    if (e) e.preventDefault()
    runSearch(tab, query)
  }

  const handleSelectAniList = async (media: AniListMediaInfo): Promise<void> => {
    setLinkingId(media.id)
    setError(null)
    try {
      const updated = await window.api.linkAniListMedia(series.id, {
        id: media.id,
        title: media.title.english || media.title.romaji,
        coverImage: media.coverImage?.extraLarge || media.coverImage?.large,
        bannerImage: media.bannerImage,
        totalEpisodes: media.episodes
      })
      onLinked(updated)
      onClose()
    } catch {
      setError('Could not link this series. Try again.')
    } finally {
      setLinkingId(null)
    }
  }

  const handleSelectTmdb = async (result: TmdbTvSearchResult): Promise<void> => {
    setLinkingId(result.id)
    setError(null)
    try {
      const updated = await window.api.linkTmdbSeries(series.id, result.id)
      onLinked(updated)
      onClose()
    } catch {
      setError('Could not load this show from TMDB. Check your internet connection and API key.')
    } finally {
      setLinkingId(null)
    }
  }

  const handleUnlink = async (): Promise<void> => {
    const updated = await window.api.unlinkAniListMedia(series.id)
    onLinked(updated)
    onClose()
  }

  const linkedLabel =
    linkedSource === 'tmdb'
      ? `TMDB ID ${series.tmdbId}`
      : linkedSource === 'anilist'
        ? `AniList ID ${series.aniListId}`
        : null

  const empty = tab === 'anilist' ? aniResults.length === 0 : tmdbResults.length === 0
  const sourceName = tab === 'anilist' ? 'AniList' : 'TMDB'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 motion-overlay">
      <div className="motion-panel w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl liquid-glass border border-white/10 shadow-2xl overflow-hidden backdrop-blur-2xl">
        {/* Header */}
        <div className="p-5 border-b border-surface-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-bifrost-amber/15 text-bifrost-amber">
              {tab === 'anilist' ? <Sparkles className="w-5 h-5" /> : <Tv className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-100">Fix match</h3>
              <p className="text-xs text-zinc-400">{TABS.find((t) => t.id === tab)?.hint}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Source tabs */}
        <div className="px-4 pt-3 flex gap-1.5 border-b border-surface-border bg-zinc-950/60">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 text-xs font-bold rounded-t-lg border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-bifrost-amber text-bifrost-amber'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.label}
              {linkedSource === t.id && <span className="ml-1.5 text-emerald-400">●</span>}
            </button>
          ))}
        </div>

        {/* Search bar */}
        <form onSubmit={handleSearch} className="p-4 border-b border-surface-border bg-zinc-950/60">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search a title on ${sourceName}...`}
                className="w-full pl-9 pr-3 py-2 text-sm bg-zinc-900 border border-surface-border rounded-xl text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-bifrost-amber"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-5 py-2 text-xs font-bold bg-bifrost-amber hover:bg-bifrost-glow text-zinc-950 rounded-xl transition-colors shadow-md disabled:opacity-50"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </div>
        </form>

        {/* Results list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {linkedLabel && (
            <div className="mb-4 p-3 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between">
              <span className="text-xs text-zinc-400">
                Currently linked to{' '}
                <span className="font-mono text-bifrost-amber font-bold">{linkedLabel}</span>
              </span>
              <button
                type="button"
                onClick={handleUnlink}
                className="text-xs text-red-400 hover:text-red-300 hover:underline"
              >
                Unlink Series
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          {empty && !searching && (
            <div className="p-8 text-center text-zinc-500 space-y-1">
              <Film className="w-8 h-8 mx-auto stroke-1 text-zinc-600 mb-2" />
              <p className="text-xs">
                {searched[tab]
                  ? `No matching titles found on ${sourceName}. Check the spelling or your internet connection.`
                  : `Type a title and click "Search" to search ${sourceName}.`}
              </p>
            </div>
          )}

          {tab === 'anilist' &&
            aniResults.map((media) => {
              const linked = linkedSource === 'anilist' && series.aniListId === media.id
              const displayTitle = media.title.english || media.title.romaji || 'Unknown Anime'
              return (
                <div
                  key={media.id}
                  className={`p-3 rounded-xl border flex items-center gap-3.5 transition-all ${
                    linked
                      ? 'bg-zinc-850 border-bifrost-amber/60'
                      : 'bg-zinc-900/60 border-surface-border hover:bg-zinc-850 hover:border-zinc-700'
                  }`}
                >
                  <Poster src={media.coverImage?.large} alt={displayTitle} />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-zinc-100 truncate">{displayTitle}</h4>
                    <div className="flex items-center gap-2 text-xs text-zinc-400 mt-0.5">
                      {media.seasonYear && <span>{media.seasonYear}</span>}
                      {media.format && <span>• {media.format}</span>}
                      {media.episodes && <span>• {media.episodes} Episodes</span>}
                      {media.status && <span>• {media.status}</span>}
                    </div>
                    {media.title.native && (
                      <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                        {media.title.native}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0">
                    {linked ? (
                      <LinkedBadge />
                    ) : (
                      <SelectButton
                        busy={linkingId === media.id}
                        onClick={() => handleSelectAniList(media)}
                      />
                    )}
                  </div>
                </div>
              )
            })}

          {tab === 'tmdb' &&
            tmdbResults.map((show) => {
              const linked = linkedSource === 'tmdb' && series.tmdbId === show.id
              return (
                <div
                  key={show.id}
                  className={`p-3 rounded-xl border flex items-center gap-3.5 transition-all ${
                    linked
                      ? 'bg-zinc-850 border-bifrost-amber/60'
                      : 'bg-zinc-900/60 border-surface-border hover:bg-zinc-850 hover:border-zinc-700'
                  }`}
                >
                  <Poster src={show.posterUrl} alt={show.name} />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-zinc-100 truncate">{show.name}</h4>
                    <div className="flex items-center gap-2 text-xs text-zinc-400 mt-0.5">
                      {show.firstAirYear && <span>{show.firstAirYear}</span>}
                      {show.originCountry[0] && <span>• {show.originCountry.join(', ')}</span>}
                      {show.voteAverage && <span>• ★ {show.voteAverage}</span>}
                    </div>
                    {show.originalName && show.originalName !== show.name && (
                      <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                        {show.originalName}
                      </p>
                    )}
                    {show.overview && (
                      <p className="text-[11px] text-zinc-500 line-clamp-2 mt-0.5">
                        {show.overview}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0">
                    {linked ? (
                      <LinkedBadge />
                    ) : (
                      <SelectButton
                        busy={linkingId === show.id}
                        onClick={() => handleSelectTmdb(show)}
                      />
                    )}
                  </div>
                </div>
              )
            })}
        </div>
      </div>
    </div>
  )
}
