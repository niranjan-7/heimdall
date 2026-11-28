import React, { useState } from 'react'
import { Series, Episode, VlcStateUpdate } from '../../../shared/types'
import { formatTime } from '../utils/formatters'
import { imageSrc } from '../utils/images'
import { sourceOf } from '../../../shared/seriesSource'
import { SubtitleSyncWidget } from './SubtitleSyncWidget'
import { FillerMatchModal } from './FillerMatchModal'
import {
  Play,
  SkipForward,
  FolderPlus,
  RefreshCw,
  Trash2,
  Tv,
  Radio,
  Clock,
  Sparkles,
  BookOpen,
  HardDrive,
  Link2
} from 'lucide-react'

interface HeroBannerProps {
  series: Series
  activeVlcState: VlcStateUpdate | null
  onPlayResume: () => void
  onPlayNext: () => void
  onAddSeason: () => void
  onRescan: () => void
  onDeleteSeries: () => void
  onOpenAniListSearch: () => void
  onNotification: (type: 'success' | 'info' | 'error', message: string) => void
  onDelayUpdated: () => void
  onSeriesUpdated?: (updatedSeries: Series) => void
  onOpenFreeSpace?: (type: 'fillers' | 'watched') => void
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  series,
  activeVlcState,
  onPlayResume,
  onPlayNext,
  onAddSeason,
  onRescan,
  onDeleteSeries,
  onOpenAniListSearch,
  onNotification,
  onDelayUpdated,
  onSeriesUpdated,
  onOpenFreeSpace
}) => {
  const [syncingAniList, setSyncingAniList] = useState(false)

  const [fetchingFiller, setFetchingFiller] = useState(false)
  const [fillerMatchOpen, setFillerMatchOpen] = useState(false)

  const handleFetchFiller = async () => {
    if (fetchingFiller) return
    setFetchingFiller(true)
    try {
      // Refresh ignores the cache TTL; a first fetch uses the cache if there is one.
      const updated = await window.api.fetchSeriesFillerData(series.id, Boolean(series.fillerStats))
      if (updated && onSeriesUpdated) {
        onSeriesUpdated(updated)
      }
    } catch (err: any) {
      onNotification('error', err?.message || 'Failed to fetch filler guide')
    } finally {
      setFetchingFiller(false)
    }
  }

  const handleSyncToAniList = async () => {
    if (syncingAniList) return
    setSyncingAniList(true)
    try {
      const res = await window.api.syncSeriesToAniList(series.id)
      if (!res.success && res.message) {
        onNotification('error', res.message)
      }
    } catch (err: any) {
      onNotification('error', err?.message || 'Failed to sync to AniList')
    } finally {
      setSyncingAniList(false)
    }
  }

  const handleCleanTitles = async () => {
    try {
      const updated = await window.api.batchNormalizeEpisodeTitles(series.id)
      if (updated && onSeriesUpdated) {
        onSeriesUpdated(updated)
      }
      onNotification('success', `Normalized episode titles for ${series.aniListTitle || series.title}`)
    } catch {
      onNotification('error', 'Failed to normalize titles')
    }
  }
  // Find current resume episode (preferring files on disk)
  let resumeEpisode: Episode | undefined
  if (series.lastActiveEpisodeId) {
    const candidate = series.episodes.find((e) => e.id === series.lastActiveEpisodeId)
    if (candidate && !candidate.fileMissing) {
      resumeEpisode = candidate
    }
  }
  if (!resumeEpisode && series.episodes.length > 0) {
    resumeEpisode =
      series.episodes.find((e) => !e.completed && !e.fileMissing) ||
      series.episodes.find((e) => !e.fileMissing) ||
      series.episodes[0]
  }

  const totalEpisodes = series.episodes.length
  const completedEpisodes = series.episodes.filter((e) => e.completed).length
  const completionPercent =
    totalEpisodes > 0 ? Math.round((completedEpisodes / totalEpisodes) * 100) : 0

  const onDiskEpisodes = series.episodes.filter((e) => !e.fileMissing).length
  const fillersOnDisk = series.episodes.filter((e) => !e.fileMissing && e.fillerType === 'filler').length
  const watchedOnDisk = series.episodes.filter((e) => !e.fileMissing && e.completed).length

  const isAniList = Boolean(series.aniListId && series.aniListTotalEpisodes)
  const isTmdb = sourceOf(series) === 'tmdb'
  const aniProgress = series.aniListProgress || completedEpisodes
  const aniTotal = series.aniListTotalEpisodes || totalEpisodes
  const aniPercent = Math.min(100, Math.round((aniProgress / aniTotal) * 100))

  const resumeIndex = resumeEpisode
    ? series.episodes.findIndex((e) => e.id === resumeEpisode!.id)
    : 0
  const nextEpisode =
    resumeIndex >= 0 && resumeIndex + 1 < series.episodes.length
      ? series.episodes[resumeIndex + 1]
      : null

  const isPlayingThisSeries =
    activeVlcState?.isRunning && activeVlcState?.seriesId === series.id

  const isCurrentEpAlmostDone =
    resumeEpisode &&
    (resumeEpisode.completed ||
      (resumeEpisode.durationSec > 0 &&
        resumeEpisode.timeSec / resumeEpisode.durationSec >= 0.85))

  return (
    <div className="relative overflow-hidden rounded-2xl liquid-glass p-6 shadow-2xl mb-6 space-y-5">
      {/* Background Banner Backdrop if linked to AniList */}
      {series.bannerImage && (
        <div
          className="absolute inset-0 bg-cover bg-center opacity-15 filter blur-[2px] pointer-events-none"
          style={{ backgroundImage: `url(${imageSrc(series.bannerImage)})` }}
        />
      )}

      {/* Ambient glows */}
      <div className="absolute -right-20 -top-20 w-80 h-80 bg-bifrost-amber/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -left-20 -bottom-20 w-80 h-80 bg-amber-600/5 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        {/* Left Column: Cover Art + Info */}
        <div className="flex items-start gap-5 max-w-2xl">
          {/* AniList Cover Poster */}
          {series.coverImage && (
            <div className="relative shrink-0 hidden sm:block">
              <img
                src={imageSrc(series.coverImage)}
                alt={series.aniListTitle || series.title}
                className="w-24 h-36 object-cover rounded-xl border border-surface-border shadow-xl ring-1 ring-white/10"
              />
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-bifrost-amber/15 text-bifrost-amber border border-bifrost-amber/30 flex items-center gap-1.5">
                <Tv className="w-3.5 h-3.5" />
                Series
              </span>

              {isPlayingThisSeries && (
                <span className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5 animate-pulse">
                  <Radio className="w-3.5 h-3.5" />
                  {activeVlcState?.playerType === 'mpv' ? 'mpv Active' : 'VLC Active'}
                </span>
              )}

              {series.aniListId ? (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-sky-500/15 text-sky-400 border border-sky-500/30 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  AniList Linked
                </span>
              ) : null}

              {isTmdb ? (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-teal-500/15 text-teal-300 border border-teal-500/30 flex items-center gap-1">
                  <Tv className="w-3 h-3" />
                  TMDB Linked
                </span>
              ) : null}

              {series.fillerStats && (
                <button
                  type="button"
                  onClick={() => setFillerMatchOpen(true)}
                  title={`${series.fillerStats.fillerCount} filler episodes on ${series.fillerSlug || 'AnimeFillerList'} (${series.fillerStats.mangaCanonCount} Manga Canon, ${series.fillerStats.mixedCanonCount} Mixed, ${series.fillerStats.animeCanonCount} Anime Canon). Click to fix the match.`}
                  className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  {series.fillerStats.fillerCount} Fillers ({series.fillerStats.fillerPercentage}%)
                </button>
              )}

              {isAniList ? (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono tracking-wider bg-sky-500/15 text-sky-300 border border-sky-500/30 flex items-center gap-1.5 shadow-sm">
                  <Sparkles className="w-3 h-3 text-sky-400" />
                  AniList: Ep {aniProgress} of {aniTotal} ({aniPercent}%) • {onDiskEpisodes} on disk
                </span>
              ) : (
                <span className="text-xs text-zinc-400 font-mono">
                  {completedEpisodes} of {totalEpisodes} watched ({completionPercent}%)
                  {onDiskEpisodes < totalEpisodes && ` • ${onDiskEpisodes} on disk`}
                </span>
              )}
            </div>

            <h2 className="text-2xl lg:text-3xl font-black text-zinc-100 tracking-tight leading-tight">
              {series.aniListTitle || series.title}
            </h2>

            {isTmdb && (series.firstAirYear || series.network || series.genres?.length) ? (
              <p className="text-xs text-zinc-300 flex items-center gap-1.5 flex-wrap">
                {[series.firstAirYear, series.network, ...(series.genres ?? []).slice(0, 3)]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            ) : null}
            {isTmdb && series.overview ? (
              <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3 max-w-xl">
                {series.overview}
              </p>
            ) : null}

            <p
              className="text-xs text-zinc-400 font-mono truncate max-w-lg"
              title={series.rootPath}
            >
              {series.rootPath}
            </p>

            {/* Action buttons row */}
            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <button
                onClick={onOpenAniListSearch}
                className="px-3 py-1.5 rounded-lg bg-sky-950/60 hover:bg-sky-900/60 text-sky-200 border border-sky-800/50 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                {sourceOf(series) ? 'Fix Match' : 'Match Series'}
              </button>

              {series.aniListId ? (
                <button
                  onClick={handleSyncToAniList}
                  disabled={syncingAniList}
                  title="Force scrobble completed watch progress to your connected AniList account"
                  className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 hover:text-sky-100 border border-sky-500/40 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${syncingAniList ? 'animate-spin' : ''}`} />
                  {syncingAniList ? 'Syncing...' : 'Sync to AniList'}
                </button>
              ) : null}

              {!isTmdb && (
                <>
                  <button
                    onClick={handleFetchFiller}
                    disabled={fetchingFiller}
                    title={series.fillerStats ? "Download the filler list again from AnimeFillerList" : "Fetch manga canon & filler breakdown from AnimeFillerList"}
                    className="px-3 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 text-rose-300 hover:text-rose-100 border border-rose-800/40 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <BookOpen className={`w-3.5 h-3.5 text-rose-400 ${fetchingFiller ? 'animate-spin' : ''}`} />
                    {fetchingFiller ? 'Fetching...' : series.fillerStats ? 'Refresh Filler Data' : 'Fetch Filler Guide'}
                  </button>

                  <button
                    onClick={() => setFillerMatchOpen(true)}
                    title="Pick the right AnimeFillerList show, set an episode offset, or unlink"
                    className="px-3 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-zinc-100 border border-zinc-700/60 text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <Link2 className="w-3.5 h-3.5 text-rose-400" />
                    Fix Filler Match
                  </button>
                </>
              )}

              <button
                onClick={onAddSeason}
                className="px-3 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-zinc-100 border border-zinc-700/60 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5 text-bifrost-amber" />
                + Add Season
              </button>

              <button
                onClick={onRescan}
                title="Rescan folders for newly added episodes"
                className="px-3 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-zinc-100 border border-zinc-700/60 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-zinc-400" />
                Rescan
              </button>

              <button
                onClick={handleCleanTitles}
                title="Normalize all episode titles in this series into clean 'Episode X' format"
                className="px-3 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-zinc-100 border border-zinc-700/60 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-bifrost-amber" />
                Clean Titles
              </button>

              {/* Clean Complete Fillers Button */}
              {fillersOnDisk > 0 && onOpenFreeSpace && (
                <button
                  type="button"
                  onClick={() => onOpenFreeSpace('fillers')}
                  title={`Delete ${fillersOnDisk} filler episodes from disk into Recycle Bin`}
                  className="px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 hover:text-rose-100 border border-rose-700/50 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  Delete Fillers ({fillersOnDisk})
                </button>
              )}

              {/* Free Watched Episodes Button */}
              {watchedOnDisk > 0 && onOpenFreeSpace && (
                <button
                  type="button"
                  onClick={() => onOpenFreeSpace('watched')}
                  title={`Delete ${watchedOnDisk} watched video files from disk to free space (preserves watch history)`}
                  className="px-3 py-1.5 rounded-lg bg-amber-950/60 hover:bg-amber-900/80 text-amber-300 hover:text-amber-100 border border-amber-700/50 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                >
                  <HardDrive className="w-3.5 h-3.5 text-amber-400" />
                  Free Watched ({watchedOnDisk})
                </button>
              )}

              <button
                onClick={onDeleteSeries}
                title="Remove series from Heimdall"
                className="px-2.5 py-1.5 rounded-lg bg-zinc-800/40 hover:bg-red-950/60 text-zinc-400 hover:text-red-300 border border-transparent hover:border-red-900/40 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Hero Resume CTA */}
        {resumeEpisode && (
          <div className="shrink-0 liquid-glass-subtle border border-white/10 rounded-xl p-4 md:w-80 space-y-3 shadow-lg">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="font-semibold uppercase tracking-wider text-[10px] text-bifrost-amber flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Up Next / Left Off
              </span>
              <span className="font-mono text-zinc-400">
                {formatTime(resumeEpisode.timeSec)} / {formatTime(resumeEpisode.durationSec)}
              </span>
            </div>

            <div>
              <div className="text-sm font-bold text-zinc-100 truncate" title={resumeEpisode.title}>
                {resumeEpisode.seasonName} • Ep {resumeEpisode.episodeNumber ?? (resumeIndex + 1)}
              </div>
              <div
                className="text-xs text-zinc-400 truncate font-mono mt-0.5"
                title={resumeEpisode.fileName}
              >
                {resumeEpisode.fileName}
              </div>
            </div>

            {/* Primary Continue Watching Button */}
            <button
              onClick={onPlayResume}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-bifrost-amber to-amber-600 hover:from-amber-400 hover:to-bifrost-amber text-zinc-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-bifrost-amber/25 transition-all active:scale-[0.98]"
            >
              <Play className="w-4 h-4 fill-zinc-950" />
              <span>
                {resumeEpisode.timeSec > 0
                  ? `Continue Watching (${formatTime(resumeEpisode.timeSec)})`
                  : 'Start Watching in VLC'}
              </span>
            </button>

            {/* Secondary Play Next Button if current is >85% done */}
            {isCurrentEpAlmostDone && nextEpisode && (
              <button
                onClick={onPlayNext}
                className="w-full py-2 px-3 rounded-lg bg-zinc-800/90 hover:bg-zinc-700 text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border border-zinc-700"
              >
                <SkipForward className="w-3.5 h-3.5 text-bifrost-amber" />
                <span>
                  Play Next (Ep {nextEpisode.episodeNumber ?? resumeIndex + 2}) from 0:00
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      <FillerMatchModal
        isOpen={fillerMatchOpen}
        series={series}
        onClose={() => setFillerMatchOpen(false)}
        onMatched={(updated) => onSeriesUpdated?.(updated)}
      />

      {/* Subtitle sync */}
      {resumeEpisode && (
        <div className="relative z-10 pt-1">
          <SubtitleSyncWidget
            target={{ kind: 'episode', seriesId: series.id, episodeId: resumeEpisode.id }}
            subDelaySec={resumeEpisode.subDelaySec}
            syncReport={resumeEpisode.syncReport}
            syncedSubtitlePath={resumeEpisode.syncedSubtitlePath}
            onNotification={onNotification}
            onDelayUpdated={onDelayUpdated}
          />
        </div>
      )}
    </div>
  )
}
