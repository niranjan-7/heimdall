import { contextBridge, ipcRenderer } from 'electron'
import {
  AppSettings,
  LibraryData,
  Series,
  Episode,
  Movie,
  VlcStateUpdate,
  AniListMediaInfo,
  TmdbMovieSearchResult,
  TmdbTvSearchResult,
  AppNotification,
  SubtitleDownloadResult,
  RemoteServerInfo,
  UpdateInfo,
  UpdateDownloadProgress,
  FreeSpacePreview,
  DeleteEpisodesResult,
  SyncTarget,
  SyncOutcome,
  SyncProgress,
  FillerShowOption,
  FillerShowPreview
} from '../shared/types'

export interface IElectronAPI {
  getLibrary: () => Promise<LibraryData>
  getSettings: () => Promise<AppSettings>
  saveSettings: (settings: Partial<AppSettings>) => Promise<AppSettings>
  selectFolder: () => Promise<string | null>
  selectVlcExecutable: () => Promise<string | null>
  selectMpvExecutable: () => Promise<string | null>
  detectPlayers: () => Promise<{ vlc: string | null; mpv: string | null }>

  // Series
  addSeries: (folderPath: string) => Promise<Series>
  addSeasonToSeries: (seriesId: string, folderPath: string) => Promise<Series>
  rescanSeries: (seriesId: string) => Promise<Series>
  removeSeries: (seriesId: string) => Promise<boolean>
  toggleEpisodeCompleted: (
    seriesId: string,
    episodeId: string,
    completed?: boolean
  ) => Promise<Episode | null>
  resetEpisodeProgress: (seriesId: string, episodeId: string) => Promise<Episode | null>
  playVlc: (
    seriesId: string,
    episodeId?: string,
    options?: { advanceIfCompleted?: boolean; startTime?: number }
  ) => Promise<{ success: boolean; message?: string }>
  stopVlc: () => Promise<void>

  // Module 2: Movies
  scanMoviesFolder: (folderPath: string) => Promise<Movie[]>
  removeMovie: (movieId: string) => Promise<boolean>
  playMovie: (
    movieId: string,
    options?: { startTime?: number }
  ) => Promise<{ success: boolean; message?: string }>
  toggleMovieCompleted: (movieId: string, completed?: boolean) => Promise<Movie | null>
  resetMovieProgress: (movieId: string) => Promise<Movie | null>
  searchTmdb: (query: string, year?: number) => Promise<TmdbMovieSearchResult[]>
  searchTmdbTv: (query: string, year?: number) => Promise<TmdbTvSearchResult[]>
  linkTmdbSeries: (seriesId: string, tmdbId: number) => Promise<Series>
  fixMovieMatch: (movieId: string, tmdbId: number) => Promise<Movie>

  // Subtitle Sync
  runSubtitleSync: (target: SyncTarget, opts?: { allowEmbedded?: boolean }) => Promise<SyncOutcome>
  applySubtitleSync: (pendingId: string) => Promise<SyncOutcome>
  discardSubtitleSync: (pendingId: string) => Promise<void>
  cancelSubtitleSync: () => Promise<void>
  undoSubtitleSync: (target: SyncTarget) => Promise<SyncOutcome>
  onSubtitleSyncProgress: (callback: (progress: SyncProgress) => void) => () => void
  nudgeSubtitleDelay: (
    seriesId: string,
    episodeId: string,
    deltaSec: number,
    applyToSeason: boolean
  ) => Promise<{ currentDelay: number }>
  nudgeMovieSubtitleDelay: (
    movieId: string,
    deltaSec: number
  ) => Promise<{ currentDelay: number }>
  resetSubtitleDelay: (
    seriesId: string,
    episodeId: string
  ) => Promise<{ currentDelay: number }>
  resetMovieSubtitleDelay: (movieId: string) => Promise<{ currentDelay: number }>
  getSubtitleDelay: () => Promise<number>

  // Module 4: Subtitle Downloader
  downloadSubtitle: (
    seriesId: string,
    episodeId: string,
    lang?: string
  ) => Promise<SubtitleDownloadResult>
  downloadMovieSubtitle: (
    movieId: string,
    lang?: string
  ) => Promise<SubtitleDownloadResult>
  scanLocalSubtitles: (
    filePath: string,
    lang?: string
  ) => Promise<{ found: boolean; path?: string }>

  // Module 5: Mobile Remote
  getRemoteServerInfo: () => Promise<RemoteServerInfo>
  setRemoteEnabled: (enabled: boolean) => Promise<RemoteServerInfo>
  resetRemotePairing: () => Promise<RemoteServerInfo>

  // Feature 6: AniList
  getDiscordStatus: () => Promise<{ isConnected: boolean; username: string; clientId: string }>
  reconnectDiscord: () => Promise<{ isConnected: boolean; username: string; clientId: string }>
  searchAniList: (query: string) => Promise<AniListMediaInfo[]>
  validateAniListToken: (
    token: string
  ) => Promise<{ success: boolean; username?: string; avatar?: string; error?: string }>
  linkAniListMedia: (
    seriesId: string,
    media: { id: number; title?: string; coverImage?: string; bannerImage?: string; totalEpisodes?: number }
  ) => Promise<Series>
  unlinkAniListMedia: (seriesId: string) => Promise<Series>
  syncSeriesToAniList: (
    seriesId: string
  ) => Promise<{ success: boolean; progress?: number; message?: string }>
  syncAllToAniList: () => Promise<{ success: boolean; count: number; message?: string }>
  /** `force` ignores the cache TTL ("Refresh filler data"). */
  fetchSeriesFillerData: (seriesId: string, force?: boolean) => Promise<Series | null>
  searchFillerShows: (seriesId: string, query: string) => Promise<FillerShowOption[]>
  previewFillerShow: (slug: string) => Promise<FillerShowPreview | null>
  /** `slug: null` unlinks the filler guide. */
  setFillerMatch: (
    seriesId: string,
    match: { slug: string | null; episodeOffset?: number }
  ) => Promise<Series | null>

  // Feature 2: Thumbnails
  queueThumbnails: (seriesId: string) => Promise<void>

  // Batch Episode Actions & Cleaner
  batchUpdateEpisodes: (
    seriesId: string,
    episodeIds: string[],
    update: { completed?: boolean; resetProgress?: boolean }
  ) => Promise<Series | null>
  batchNormalizeEpisodeTitles: (seriesId: string, episodeIds?: string[]) => Promise<Series | null>
  markEpisodesPriorTo: (seriesId: string, targetEpisodeId: string) => Promise<Series | null>

  // Disk Space Management & Filler Cleaner
  previewFreeSpace: (seriesId: string, type: 'fillers' | 'watched') => Promise<FreeSpacePreview>
  deleteEpisodesFromDisk: (seriesId: string, episodeIds: string[]) => Promise<DeleteEpisodesResult>




  // In-App Updates & Safe Backups
  checkForUpdates: () => Promise<UpdateInfo>
  downloadAndInstallUpdate: () => Promise<{ success: boolean; message?: string }>
  createBackup: () => Promise<{ success: boolean; backupPath?: string; error?: string }>

  // Listeners
  onUpdateDownloadProgress: (callback: (progress: UpdateDownloadProgress) => void) => () => void
  onVlcProgressUpdate: (callback: (update: VlcStateUpdate) => void) => () => void
  onVlcStopped: (
    callback: (info: {
      seriesId: string | null
      episodeId: string | null
      movieId?: string | null
    }) => void
  ) => () => void
  onThumbnailGenerated: (
    callback: (info: { id: string; isMovie?: boolean }) => void
  ) => () => void
  onNotification: (callback: (notification: AppNotification) => void) => () => void
  onSeriesUpdated: (callback: (series: Series) => void) => () => void
  onMovieUpdated: (callback: (movie: Movie) => void) => () => void
}

const api: IElectronAPI = {
  getLibrary: () => ipcRenderer.invoke('storage:get-library'),
  getSettings: () => ipcRenderer.invoke('storage:get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('storage:save-settings', settings),
  selectFolder: () => ipcRenderer.invoke('dialog:select-folder'),
  selectVlcExecutable: () => ipcRenderer.invoke('dialog:select-vlc-executable'),
  selectMpvExecutable: () => ipcRenderer.invoke('dialog:select-mpv-executable'),
  detectPlayers: () => ipcRenderer.invoke('player:detect-executables'),

  addSeries: (folderPath) => ipcRenderer.invoke('series:add', folderPath),
  addSeasonToSeries: (seriesId, folderPath) =>
    ipcRenderer.invoke('series:add-season', seriesId, folderPath),
  rescanSeries: (seriesId) => ipcRenderer.invoke('series:rescan', seriesId),
  removeSeries: (seriesId) => ipcRenderer.invoke('series:remove', seriesId),
  toggleEpisodeCompleted: (seriesId, episodeId, completed) =>
    ipcRenderer.invoke('episode:toggle-completed', seriesId, episodeId, completed),
  resetEpisodeProgress: (seriesId, episodeId) =>
    ipcRenderer.invoke('episode:reset-progress', seriesId, episodeId),
  playVlc: (seriesId, episodeId, options) =>
    ipcRenderer.invoke('vlc:play', seriesId, episodeId, options),
  stopVlc: () => ipcRenderer.invoke('vlc:stop'),

  // Movies
  scanMoviesFolder: (folderPath) => ipcRenderer.invoke('movies:scan-folder', folderPath),
  removeMovie: (movieId) => ipcRenderer.invoke('movies:remove', movieId),
  playMovie: (movieId, options) => ipcRenderer.invoke('movies:play', movieId, options),
  toggleMovieCompleted: (movieId, completed) =>
    ipcRenderer.invoke('movies:toggle-completed', movieId, completed),
  resetMovieProgress: (movieId) => ipcRenderer.invoke('movies:reset-progress', movieId),
  searchTmdb: (query, year) => ipcRenderer.invoke('tmdb:search', query, year),
  searchTmdbTv: (query, year) => ipcRenderer.invoke('tmdb:search-tv', query, year),
  linkTmdbSeries: (seriesId, tmdbId) => ipcRenderer.invoke('series:link-tmdb', seriesId, tmdbId),
  fixMovieMatch: (movieId, tmdbId) => ipcRenderer.invoke('movies:fix-match', movieId, tmdbId),

  // Subtitle Sync
  runSubtitleSync: (target, opts) => ipcRenderer.invoke('subsync:run', target, opts),
  applySubtitleSync: (pendingId) => ipcRenderer.invoke('subsync:apply', pendingId),
  discardSubtitleSync: (pendingId) => ipcRenderer.invoke('subsync:discard', pendingId),
  cancelSubtitleSync: () => ipcRenderer.invoke('subsync:cancel'),
  undoSubtitleSync: (target) => ipcRenderer.invoke('subsync:undo', target),
  onSubtitleSyncProgress: (callback) => {
    const handler = (_event: unknown, data: SyncProgress): void => callback(data)
    ipcRenderer.on('subsync:progress', handler)
    return () => {
      ipcRenderer.removeListener('subsync:progress', handler)
    }
  },
  nudgeSubtitleDelay: (seriesId, episodeId, deltaSec, applyToSeason) =>
    ipcRenderer.invoke('subsync:nudge', seriesId, episodeId, deltaSec, applyToSeason),
  nudgeMovieSubtitleDelay: (movieId, deltaSec) =>
    ipcRenderer.invoke('subsync:nudge-movie', movieId, deltaSec),
  resetSubtitleDelay: (seriesId, episodeId) =>
    ipcRenderer.invoke('subsync:reset', seriesId, episodeId),
  resetMovieSubtitleDelay: (movieId) => ipcRenderer.invoke('subsync:reset-movie', movieId),
  getSubtitleDelay: () => ipcRenderer.invoke('subsync:get-delay'),

  // Subtitle Downloader
  downloadSubtitle: (seriesId, episodeId, lang) =>
    ipcRenderer.invoke('subtitles:download-episode', seriesId, episodeId, lang),
  downloadMovieSubtitle: (movieId, lang) =>
    ipcRenderer.invoke('subtitles:download-movie', movieId, lang),
  scanLocalSubtitles: (filePath, lang) =>
    ipcRenderer.invoke('subtitles:scan-local', filePath, lang),

  // Mobile Remote
  getRemoteServerInfo: () => ipcRenderer.invoke('remote:get-info'),
  setRemoteEnabled: (enabled) => ipcRenderer.invoke('remote:set-enabled', enabled),
  resetRemotePairing: () => ipcRenderer.invoke('remote:reset-pairing'),

  // Discord RPC
  getDiscordStatus: () => ipcRenderer.invoke('discord:get-status'),
  reconnectDiscord: () => ipcRenderer.invoke('discord:reconnect'),

  searchAniList: (query) => ipcRenderer.invoke('anilist:search', query),
  validateAniListToken: (token) => ipcRenderer.invoke('anilist:validate-token', token),
  linkAniListMedia: (seriesId, media) =>
    ipcRenderer.invoke('anilist:link-series', seriesId, media),
  unlinkAniListMedia: (seriesId) => ipcRenderer.invoke('anilist:unlink-series', seriesId),
  syncSeriesToAniList: (seriesId) => ipcRenderer.invoke('anilist:sync-series', seriesId),
  syncAllToAniList: () => ipcRenderer.invoke('anilist:sync-all'),
  fetchSeriesFillerData: (seriesId, force) => ipcRenderer.invoke('filler:fetch-series', seriesId, force),
  searchFillerShows: (seriesId, query) => ipcRenderer.invoke('filler:search-shows', seriesId, query),
  previewFillerShow: (slug) => ipcRenderer.invoke('filler:preview-show', slug),
  setFillerMatch: (seriesId, match) => ipcRenderer.invoke('filler:set-match', seriesId, match),
  queueThumbnails: (seriesId) => ipcRenderer.invoke('thumbnails:queue-series', seriesId),

  // Batch Episode Actions & Cleaner
  batchUpdateEpisodes: (seriesId, episodeIds, update) =>
    ipcRenderer.invoke('episode:batch-update', seriesId, episodeIds, update),
  batchNormalizeEpisodeTitles: (seriesId, episodeIds) =>
    ipcRenderer.invoke('episode:normalize-titles', seriesId, episodeIds),
  markEpisodesPriorTo: (seriesId, targetEpisodeId) =>
    ipcRenderer.invoke('episode:mark-prior-watched', seriesId, targetEpisodeId),

  // Disk Space Management & Filler Cleaner
  previewFreeSpace: (seriesId, type) =>
    ipcRenderer.invoke('series:preview-free-space', seriesId, type),
  deleteEpisodesFromDisk: (seriesId, episodeIds) =>
    ipcRenderer.invoke('series:delete-episodes', seriesId, episodeIds),

  // In-App Updates & Safe Backups
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadAndInstallUpdate: () => ipcRenderer.invoke('update:download-install'),
  createBackup: () => ipcRenderer.invoke('storage:create-backup'),

  onUpdateDownloadProgress: (callback) => {
    const handler = (_event: any, data: any): void => callback(data)
    ipcRenderer.on('update:download-progress', handler)
    return () => {
      ipcRenderer.removeListener('update:download-progress', handler)
    }
  },
  onVlcProgressUpdate: (callback) => {
    const handler = (_event: any, data: VlcStateUpdate): void => callback(data)
    ipcRenderer.on('vlc:progress-update', handler)
    return () => {
      ipcRenderer.removeListener('vlc:progress-update', handler)
    }
  },
  onVlcStopped: (callback) => {
    const handler = (_event: any, data: any): void => callback(data)
    ipcRenderer.on('vlc:stopped', handler)
    return () => {
      ipcRenderer.removeListener('vlc:stopped', handler)
    }
  },
  onThumbnailGenerated: (callback) => {
    const handler = (_event: any, data: { id: string; isMovie?: boolean }): void => callback(data)
    ipcRenderer.on('thumbnail:generated', handler)
    return () => {
      ipcRenderer.removeListener('thumbnail:generated', handler)
    }
  },
  onNotification: (callback) => {
    const handler = (_event: any, data: AppNotification): void => callback(data)
    ipcRenderer.on('app:notification', handler)
    return () => {
      ipcRenderer.removeListener('app:notification', handler)
    }
  },
  onSeriesUpdated: (callback) => {
    const handler = (_event: any, data: Series): void => callback(data)
    ipcRenderer.on('series:updated', handler)
    return () => {
      ipcRenderer.removeListener('series:updated', handler)
    }
  },
  onMovieUpdated: (callback) => {
    const handler = (_event: any, data: Movie): void => callback(data)
    ipcRenderer.on('movie:updated', handler)
    return () => {
      ipcRenderer.removeListener('movie:updated', handler)
    }
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore
  window.api = api
}
