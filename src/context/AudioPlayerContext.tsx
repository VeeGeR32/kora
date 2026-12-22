import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { MusicTrack } from '../types';
import {
  deleteMediaBlob,
  formatBytes,
  getMediaBlob,
  getMediaObjectUrl,
  getOfflineTrackKey,
  invalidateMediaObjectUrl,
  listOfflineMediaMeta,
  revokeMediaObjectUrlByUrl,
  saveMediaBlob,
} from '../lib/mediaDb';
import { downloadGoogleDriveAudioBlob, ensureGoogleDriveToken } from '../lib/googleDrive';
import { groupMusicTracks } from '../lib/musicVersioning';
import { ensureSquareMediaArtwork } from '../lib/trackCover';
import {
  analyzeTrackAudioUrl,
  isTrackAnalyzed,
  type TrackAudioAnalysis,
} from '../lib/audioAnalyzer';
import { useApp } from './AppContext';

// Minimal 44-byte silent WAV data URI used once to unlock iOS/mobile Safari <audio> synchronously
// inside a tap handler before an async IndexedDB / Google Drive fetch completes.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function shuffleTracksFisherYates(
  tracks: MusicTrack[],
  avoidGroupKeys?: Set<string>,
  groupKeyOf?: (t: MusicTrack) => string
): MusicTrack[] {
  const arr = [...tracks];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (avoidGroupKeys && avoidGroupKeys.size > 0 && arr.length > 1) {
    const getKey = (t: MusicTrack) => (groupKeyOf ? groupKeyOf(t) : t.id);
    if (avoidGroupKeys.has(getKey(arr[0]))) {
      const freshIdx = arr.findIndex((t, idx) => idx > 0 && !avoidGroupKeys.has(getKey(t)));
      const swapIdx = freshIdx > 0 ? freshIdx : 1 + Math.floor(Math.random() * (arr.length - 1));
      [arr[0], arr[swapIdx]] = [arr[swapIdx], arr[0]];
    }
  }
  return arr;
}

function getTrackCacheKey(track: MusicTrack): string {
  return track.mediaId || (track.googleDriveFileId ? `drive_${track.googleDriveFileId}` : track.id);
}

const MAX_RAM_AUDIO_CACHE = 32;

export const MIN_PLAYBACK_RATE = 0.5;
export const MAX_PLAYBACK_RATE = 2.0;

type AudioWithVendorPitch = HTMLAudioElement & {
  preservesPitch?: boolean;
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
};

function clampPlaybackRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.round(Math.max(MIN_PLAYBACK_RATE, Math.min(MAX_PLAYBACK_RATE, rate)) * 100) / 100;
}

function applyPlaybackSpeedToAudio(audio: HTMLAudioElement, rate: number, preserve: boolean) {
  const safeRate = clampPlaybackRate(rate);
  const el = audio as AudioWithVendorPitch;
  try {
    el.preservesPitch = preserve;
  } catch {
    // ignore
  }
  try {
    el.webkitPreservesPitch = preserve;
  } catch {
    // ignore
  }
  try {
    el.mozPreservesPitch = preserve;
  } catch {
    // ignore
  }
  try {
    audio.defaultPlaybackRate = safeRate;
    audio.playbackRate = safeRate;
  } catch {
    // ignore
  }
}

export type RepeatMode = 'off' | 'all' | 'one';

interface AudioPlayerContextValue {
  currentTrack: MusicTrack | null;
  queue: MusicTrack[];
  isPlaying: boolean;
  isLoadingTrack: boolean;
  currentTime: number;
  duration: number;
  loop: boolean;
  repeatMode: RepeatMode;
  shuffle: boolean;
  expanded: boolean;
  abLoop: { start: number | null; end: number | null };
  hasNext: boolean;
  hasPrev: boolean;
  getLiveTime: () => number;
  playTrack: (track: MusicTrack, startAtSec?: number, customQueue?: MusicTrack[]) => Promise<void>;
  playShuffled: (tracks: MusicTrack[]) => Promise<void>;
  restoreTrack: (track: MusicTrack, startAtSec?: number, shouldExpand?: boolean) => void;
  playNext: () => void;
  playPrev: () => void;
  addToQueue: (track: MusicTrack, position?: 'next' | 'end') => void;
  removeFromQueue: (index: number) => void;
  moveInQueue: (fromIndex: number, toIndex: number) => void;
  clearUpcomingQueue: () => void;
  togglePlay: () => void;
  pause: () => void;
  seek: (sec: number) => void;
  volume: number;
  muted: boolean;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  playbackRate: number;
  preservesPitch: boolean;
  setPlaybackRate: (rate: number) => void;
  setPreservesPitch: (preserve: boolean) => void;
  resetPlaybackSpeed: () => void;
  setLoop: (v: boolean) => void;
  setRepeatMode: (mode: RepeatMode) => void;
  cycleRepeatMode: () => void;
  toggleShuffle: () => void;
  setExpanded: (v: boolean) => void;
  setAbLoop: (ab: { start: number | null; end: number | null }) => void;
  closePlayer: () => void;
  syncTrackMetadata: (track: MusicTrack) => void;
  hasFullscreenOverlay: boolean;
  registerFullscreenOverlay: () => () => void;
  pendingOpenTrackId: string | null;
  requestOpenTrackPage: (trackId: string) => void;
  clearPendingOpenTrackPage: () => void;
  pendingOpenLyricsDocId: string | null;
  requestOpenLyricsDoc: (docId: string) => void;
  clearPendingOpenLyricsDoc: () => void;
  pendingOpenProjectId: string | null;
  requestOpenProjectPage: (projectId: string) => void;
  clearPendingOpenProjectPage: () => void;
  pendingOpenProfileUid: string | null;
  requestOpenProfile: (uid?: string) => void;
  clearPendingOpenProfile: () => void;
  // Automatic BPM, Key & 4-bar audio analysis
  analyzeTrackAudio: (
    track: MusicTrack,
    options?: { force?: boolean; knownUrl?: string }
  ) => Promise<TrackAudioAnalysis | null>;
  // Persistent Offline Storage (IndexedDB)
  offlineTrackSizes: Record<string, number>;
  downloadingOfflineIds: Set<string>;
  downloadTrackOffline: (track: MusicTrack) => Promise<boolean>;
  removeTrackOffline: (trackId: string) => Promise<void>;
  downloadProjectOffline: (tracks: MusicTrack[], projectTitle?: string) => Promise<void>;
}

const AudioPlayerContext = createContext<AudioPlayerContextValue | null>(null);

export function AudioPlayerProvider({ children }: { children: React.ReactNode }) {
  const { state, updateMusicTrack, updateLastSession, notify } = useApp();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingResumeSecRef = useRef<number | null>(null);
  const audioUnlockedRef = useRef<boolean>(false);
  const isPrimingAudioRef = useRef<boolean>(false);

  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);
  const [queue, setQueue] = useState<MusicTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingTrack, setIsLoadingTrack] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // IMPORTANT: localStorage.getItem(...) returns `null` when unset, and `Number(null)` is `0`!
  // Guard strictly against null/empty/0 so desktop Chrome NEVER boots silently muted at volume=0.
  const [volume, setVolumeState] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    try {
      const raw = window.localStorage.getItem('rowav_audio_volume_v1');
      if (raw !== null && raw.trim() !== '') {
        const saved = Number(raw);
        if (Number.isFinite(saved) && saved > 0 && saved <= 1) return saved;
      }
    } catch {
      // ignore
    }
    return 1;
  });
  const [muted, setMutedState] = useState(false);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  volumeRef.current = volume;
  mutedRef.current = muted;

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = volume;
      audio.muted = muted;
    }
  }, [volume, muted]);

  const [playbackRate, setPlaybackRateState] = useState<number>(1);
  const [preservesPitch, setPreservesPitchState] = useState<boolean>(true);
  const playbackRateRef = useRef(playbackRate);
  const preservesPitchRef = useRef(preservesPitch);
  playbackRateRef.current = playbackRate;
  preservesPitchRef.current = preservesPitch;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    applyPlaybackSpeedToAudio(audio, playbackRate, preservesPitch);
    if (
      typeof navigator !== 'undefined' &&
      'mediaSession' in navigator &&
      typeof navigator.mediaSession.setPositionState === 'function' &&
      isFinite(audio.duration) &&
      audio.duration > 0
    ) {
      try {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate || playbackRate || 1,
          position: Math.max(0, Math.min(audio.duration, audio.currentTime || 0)),
        });
      } catch {
        // ignore
      }
    }
  }, [playbackRate, preservesPitch]);

  const setPlaybackRate = useCallback((rate: number) => {
    const clamped = clampPlaybackRate(rate);
    playbackRateRef.current = clamped;
    setPlaybackRateState(clamped);
    if (audioRef.current) {
      applyPlaybackSpeedToAudio(audioRef.current, clamped, preservesPitchRef.current);
    }
  }, []);

  const setPreservesPitch = useCallback((preserve: boolean) => {
    preservesPitchRef.current = preserve;
    setPreservesPitchState(preserve);
    if (audioRef.current) {
      applyPlaybackSpeedToAudio(audioRef.current, playbackRateRef.current, preserve);
    }
  }, []);

  const resetPlaybackSpeed = useCallback(() => {
    playbackRateRef.current = 1;
    setPlaybackRateState(1);
    if (audioRef.current) {
      applyPlaybackSpeedToAudio(audioRef.current, 1, preservesPitchRef.current);
    }
  }, []);

  const setVolume = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(next) ? next : 1));
    setVolumeState(clamped);
    volumeRef.current = clamped;
    if (clamped > 0) {
      setMutedState(false);
      mutedRef.current = false;
    }
    const audio = audioRef.current;
    if (audio) {
      audio.volume = clamped;
      if (clamped > 0) audio.muted = false;
    }
    try {
      window.localStorage.setItem('rowav_audio_volume_v1', String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMutedState((m) => {
      const next = !m;
      mutedRef.current = next;
      if (audioRef.current) audioRef.current.muted = next;
      return next;
    });
  }, []);

  const [repeatMode, setRepeatModeState] = useState<RepeatMode>('off');
  const [shuffle, setShuffle] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [overlayCount, setOverlayCount] = useState(0);
  const [pendingOpenTrackId, setPendingOpenTrackId] = useState<string | null>(null);
  const [pendingOpenLyricsDocId, setPendingOpenLyricsDocId] = useState<string | null>(null);
  const [pendingOpenProjectId, setPendingOpenProjectId] = useState<string | null>(null);
  const [pendingOpenProfileUid, setPendingOpenProfileUid] = useState<string | null>(null);
  const [abLoop, setAbLoop] = useState<{ start: number | null; end: number | null }>({
    start: null,
    end: null,
  });
  const [offlineTrackSizes, setOfflineTrackSizes] = useState<Record<string, number>>({});
  const [downloadingOfflineIds, setDownloadingOfflineIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let alive = true;
    void listOfflineMediaMeta().then((meta) => {
      if (alive) setOfflineTrackSizes(meta);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Deduplicated song catalog (1 entry per song group = latest version)
  const { dedupedLibraryTracks, groupKeyByTrackId } = useMemo(() => {
    const groups = groupMusicTracks(state.musicTracks);
    const keyMap = new Map<string, string>();
    const latestList: MusicTrack[] = [];
    for (const g of groups) {
      latestList.push(g.latestTrack);
      for (const id of g.allTrackIds) {
        keyMap.set(id, g.groupKey);
      }
    }
    return { dedupedLibraryTracks: latestList, groupKeyByTrackId: keyMap };
  }, [state.musicTracks]);

  const dedupedLibraryRef = useRef<MusicTrack[]>(dedupedLibraryTracks);
  const groupKeyMapRef = useRef<Map<string, string>>(groupKeyByTrackId);
  useEffect(() => {
    dedupedLibraryRef.current = dedupedLibraryTracks;
    groupKeyMapRef.current = groupKeyByTrackId;
  }, [dedupedLibraryTracks, groupKeyByTrackId]);

  const getGroupKey = useCallback((track: MusicTrack): string => {
    return groupKeyMapRef.current.get(track.id) || track.id;
  }, []);

  // Rolling history of recently played song groupKeys (prevents random repeats!)
  const recentGroupKeysRef = useRef<string[]>([]);
  const recordPlayedGroup = useCallback(
    (track: MusicTrack) => {
      const gk = getGroupKey(track);
      const next = [gk, ...recentGroupKeysRef.current.filter((k) => k !== gk)].slice(0, 18);
      recentGroupKeysRef.current = next;
    },
    [getGroupKey]
  );

  const preselectedNextTrackRef = useRef<MusicTrack | null>(null);

  const registerFullscreenOverlay = useCallback(() => {
    setOverlayCount((c) => c + 1);
    return () => {
      setOverlayCount((c) => Math.max(0, c - 1));
    };
  }, []);
  const hasFullscreenOverlay = overlayCount > 0;

  useEffect(() => {
    const locked = hasFullscreenOverlay || expanded;
    if (!locked) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [hasFullscreenOverlay, expanded]);

  const requestOpenTrackPage = useCallback((trackId: string) => setPendingOpenTrackId(trackId), []);
  const clearPendingOpenTrackPage = useCallback(() => setPendingOpenTrackId(null), []);
  const requestOpenLyricsDoc = useCallback((docId: string) => setPendingOpenLyricsDocId(docId), []);
  const clearPendingOpenLyricsDoc = useCallback(() => setPendingOpenLyricsDocId(null), []);
  const requestOpenProjectPage = useCallback((projectId: string) => setPendingOpenProjectId(projectId), []);
  const clearPendingOpenProjectPage = useCallback(() => setPendingOpenProjectId(null), []);
  const requestOpenProfile = useCallback((uid?: string) => setPendingOpenProfileUid(uid || 'me'), []);
  const clearPendingOpenProfile = useCallback(() => setPendingOpenProfileUid(null), []);

  const repeatModeRef = useRef<RepeatMode>(repeatMode);
  const shuffleRef = useRef(shuffle);
  const abLoopRef = useRef(abLoop);
  const currentTrackRef = useRef(currentTrack);
  const queueRef = useRef(queue);
  const baseQueueRef = useRef<MusicTrack[]>([]);
  const playRequestIdRef = useRef(0);
  const lastEndedReqIdRef = useRef(-1);
  const lastReportedSecRef = useRef(-1);
  const prefetchedNearEndForReqIdRef = useRef(-1);
  const playNextRef = useRef<() => void>(() => {});
  const playPrevRef = useRef<() => void>(() => {});
  const togglePlayRef = useRef<() => void>(() => {});
  const pauseRef = useRef<() => void>(() => {});
  const seekRef = useRef<(sec: number) => void>(() => {});

  // In-memory ObjectURL LRU cache + deduplicated in-flight downloads
  const memoryUrlCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightDownloadsRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const inFlightAnalysisRef = useRef<Map<string, Promise<TrackAudioAnalysis | null>>>(new Map());
  const driveTokenWarmedRef = useRef(false);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);
  useEffect(() => {
    shuffleRef.current = shuffle;
  }, [shuffle]);
  useEffect(() => {
    abLoopRef.current = abLoop;
  }, [abLoop]);
  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const effectiveQueue = queue.length > 0 ? queue : dedupedLibraryTracks;
  const currentIdx = currentTrack
    ? effectiveQueue.findIndex((t) => t.id === currentTrack.id)
    : -1;
  const hasNext =
    (effectiveQueue.length > 1 && currentIdx >= 0) || dedupedLibraryTracks.length > 1;
  const hasPrev = effectiveQueue.length > 1 && currentIdx >= 0;

  // Pre-warm Google Drive token silently on boot so the very first track click is instant
  useEffect(() => {
    if (driveTokenWarmedRef.current) return;
    const hasDriveTracks = state.musicTracks.some((t) => Boolean(t.googleDriveFileId));
    if (!hasDriveTracks) return;
    driveTokenWarmedRef.current = true;
    void ensureGoogleDriveToken(state.preferences.firebaseConfig).catch(() => {});
  }, [state.musicTracks, state.preferences.firebaseConfig]);

  // Helper to insert into RAM LRU cache while keeping mediaDb's objectUrlCache 100% in sync!
  const putInMemoryUrlCache = useCallback((cacheKey: string, url: string) => {
    const cache = memoryUrlCacheRef.current;
    if (cache.has(cacheKey)) {
      cache.delete(cacheKey);
    }
    cache.set(cacheKey, url);

    if (cache.size > MAX_RAM_AUDIO_CACHE) {
      const protectedKeys = new Set<string>();
      const cur = currentTrackRef.current;
      if (cur) protectedKeys.add(getTrackCacheKey(cur));
      const activeQ = queueRef.current;
      const curIdx = cur ? activeQ.findIndex((t) => t.id === cur.id) : -1;
      if (curIdx >= 0) {
        for (let offset = 1; offset <= 2; offset++) {
          const nextT = activeQ[curIdx + offset];
          if (nextT) protectedKeys.add(getTrackCacheKey(nextT));
        }
      }
      if (preselectedNextTrackRef.current) {
        protectedKeys.add(getTrackCacheKey(preselectedNextTrackRef.current));
      }
      const activeAudioSrc = audioRef.current?.src || '';

      for (const [k, oldUrl] of cache.entries()) {
        if (cache.size <= MAX_RAM_AUDIO_CACHE) break;
        if (protectedKeys.has(k)) continue;
        if (activeAudioSrc && oldUrl === activeAudioSrc) continue;
        cache.delete(k);
        // Evict from BOTH RAM cache and mediaDb.objectUrlCache before revoking!
        revokeMediaObjectUrlByUrl(oldUrl);
      }
    }
  }, []);

  // Purge any broken/stale cached URLs & Drive blob for a track so a fresh retry succeeds cleanly
  const purgeTrackAudioCache = useCallback(async (track: MusicTrack, deleteDriveIdb = false) => {
    const cacheKey = getTrackCacheKey(track);
    const oldMem = memoryUrlCacheRef.current.get(cacheKey);
    if (oldMem) {
      memoryUrlCacheRef.current.delete(cacheKey);
      revokeMediaObjectUrlByUrl(oldMem);
    }
    invalidateMediaObjectUrl(getOfflineTrackKey(track.id));
    if (track.mediaId) invalidateMediaObjectUrl(track.mediaId);
    if (track.googleDriveFileId) {
      const driveKey = `drive_${track.googleDriveFileId}`;
      invalidateMediaObjectUrl(driveKey);
      if (deleteDriveIdb) {
        await deleteMediaBlob(driveKey);
      }
    }
  }, []);

  // Fast track URL resolver with RAM cache -> IndexedDB -> Drive (with 401 auto-refresh retry!)
  const resolveTrackAudioUrl = useCallback(
    async (track: MusicTrack, options?: { skipLocalCache?: boolean }): Promise<string | null> => {
      const cacheKey = getTrackCacheKey(track);

      if (!options?.skipLocalCache) {
        const memHit = memoryUrlCacheRef.current.get(cacheKey);
        if (memHit) return memHit;

        const offlineUrl = await getMediaObjectUrl(getOfflineTrackKey(track.id));
        if (offlineUrl) {
          putInMemoryUrlCache(cacheKey, offlineUrl);
          return offlineUrl;
        }

        if (track.mediaId) {
          const idbUrl = await getMediaObjectUrl(track.mediaId);
          if (idbUrl) {
            putInMemoryUrlCache(cacheKey, idbUrl);
            return idbUrl;
          }
        }
        if (track.googleDriveFileId) {
          const driveIdbUrl = await getMediaObjectUrl(`drive_${track.googleDriveFileId}`);
          if (driveIdbUrl) {
            putInMemoryUrlCache(cacheKey, driveIdbUrl);
            return driveIdbUrl;
          }
        }
      }

      if (track.cloudAudioUrl) {
        return track.cloudAudioUrl;
      }

      if (track.googleDriveFileId) {
        const existingPromise = inFlightDownloadsRef.current.get(cacheKey);
        if (existingPromise) {
          return existingPromise;
        }

        const fileId = track.googleDriveFileId;
        const downloadPromise = (async (): Promise<string | null> => {
          try {
            let token = await ensureGoogleDriveToken(state.preferences.firebaseConfig);
            let blob: Blob;
            try {
              blob = await downloadGoogleDriveAudioBlob(token, fileId);
            } catch (firstErr) {
              const msg = (firstErr as Error)?.message || '';
              // Auto-refresh token once on 401 / expired session (very common after mobile sleep!)
              if (/expir|401|reconnect/i.test(msg)) {
                token = await ensureGoogleDriveToken(state.preferences.firebaseConfig, true);
                blob = await downloadGoogleDriveAudioBlob(token, fileId);
              } else {
                throw firstErr;
              }
            }

            const instantUrl = URL.createObjectURL(blob);
            putInMemoryUrlCache(cacheKey, instantUrl);
            // Persist to IndexedDB in background; invalidate only old cached objectUrl under driveKey
            const driveKey = `drive_${fileId}`;
            void saveMediaBlob(driveKey, blob, `${track.title}.mp3`).catch(() => {});
            return instantUrl;
          } finally {
            inFlightDownloadsRef.current.delete(cacheKey);
          }
        })();

        inFlightDownloadsRef.current.set(cacheKey, downloadPromise);
        return downloadPromise;
      }

      return null;
    },
    [state.preferences.firebaseConfig, putInMemoryUrlCache]
  );

  // Pick a fresh random non-repeating track from the deduplicated library
  const pickFreshLibraryTrack = useCallback(
    (currentTrackObj: MusicTrack | null): { next: MusicTrack; queue: MusicTrack[] } | null => {
      const allUnique = dedupedLibraryRef.current;
      const playable = allUnique.filter((t) =>
        Boolean(t.mediaId || t.cloudAudioUrl || t.googleDriveFileId)
      );
      const pool = playable.length > 0 ? playable : allUnique;
      if (pool.length === 0) return null;

      const curGroup = currentTrackObj ? getGroupKey(currentTrackObj) : null;
      const recentSet = new Set(recentGroupKeysRef.current);
      if (curGroup) recentSet.add(curGroup);

      const freshCandidates = pool.filter((t) => !recentSet.has(getGroupKey(t)));
      const effectiveAvoid =
        freshCandidates.length > 0 ? recentSet : curGroup ? new Set([curGroup]) : undefined;

      const randomQueue = shuffleTracksFisherYates(pool, effectiveAvoid, getGroupKey);
      return { next: randomQueue[0], queue: randomQueue };
    },
    [getGroupKey]
  );

  // Automatic client-side BPM, Musical Key & 4-bar structure analyzer
  const analyzeTrackAudio = useCallback(
    async (
      track: MusicTrack,
      options?: { force?: boolean; knownUrl?: string }
    ): Promise<TrackAudioAnalysis | null> => {
      if (!options?.force && isTrackAnalyzed(track)) {
        return {
          durationSec: track.durationSec || 0,
          bpm: track.bpm!,
          musicalKey: track.musicalKey || '',
          barOffsetSec: track.barOffsetSec || 0,
          barBlockEnergies: track.barBlockEnergies || [],
          analyzedAt: track.audioAnalyzedAt || new Date().toISOString(),
        };
      }

      const existing = inFlightAnalysisRef.current.get(track.id);
      if (existing) return existing;

      const job = (async (): Promise<TrackAudioAnalysis | null> => {
        try {
          const url = options?.knownUrl || (await resolveTrackAudioUrl(track));
          if (!url) return null;
          const result = await analyzeTrackAudioUrl(url);
          const patch: Partial<MusicTrack> = {
            durationSec: track.durationSec || Math.round(result.durationSec),
            bpm: options?.force || !track.bpm ? result.bpm : track.bpm,
            musicalKey:
              options?.force || !track.musicalKey ? result.musicalKey || undefined : track.musicalKey,
            barOffsetSec: result.barOffsetSec,
            barBlockEnergies: result.barBlockEnergies,
            audioAnalyzedAt: result.analyzedAt,
          };
          updateMusicTrack(track.id, patch);
          return result;
        } catch {
          return null;
        } finally {
          inFlightAnalysisRef.current.delete(track.id);
        }
      })();

      inFlightAnalysisRef.current.set(track.id, job);
      return job;
    },
    [resolveTrackAudioUrl, updateMusicTrack]
  );

  // Quiet background analyzer for locally cached tracks (reads blob directly without polluting RAM LRU)
  const cachedScanStartedRef = useRef(false);
  useEffect(() => {
    if (cachedScanStartedRef.current) return;
    const unanalyzed = dedupedLibraryTracks.filter((t) => !isTrackAnalyzed(t));
    if (unanalyzed.length === 0) return;
    cachedScanStartedRef.current = true;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      let scanned = 0;
      for (const trk of unanalyzed) {
        if (cancelled || scanned >= 12) break;
        const stored =
          (trk.mediaId ? await getMediaBlob(trk.mediaId) : null) ||
          (trk.googleDriveFileId ? await getMediaBlob(`drive_${trk.googleDriveFileId}`) : null);
        if (!stored?.blob || stored.blob.size < 256) continue;
        const tempUrl = URL.createObjectURL(stored.blob);
        try {
          await analyzeTrackAudio(trk, { knownUrl: tempUrl });
        } finally {
          URL.revokeObjectURL(tempUrl);
        }
        scanned++;
        await new Promise((r) => window.setTimeout(r, 400));
      }
    }, 6000);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [dedupedLibraryTracks, analyzeTrackAudio]);

  // Silent 2-track lookahead RAM prefetcher (0ms synchronous swap on `ended` for iOS PWA background audio)
  const prefetchUpcomingTracks = useCallback(
    (currentId: string, activeQ: MusicTrack[]) => {
      const targets: MusicTrack[] = [];
      const idx = activeQ.findIndex((t) => t.id === currentId);

      if (idx >= 0) {
        if (idx + 1 < activeQ.length) targets.push(activeQ[idx + 1]);
        if (idx + 2 < activeQ.length) targets.push(activeQ[idx + 2]);
      }

      if (targets.length === 0) {
        if (repeatModeRef.current === 'all' && activeQ.length > 1) {
          targets.push(activeQ[0]);
        } else {
          const cur = currentTrackRef.current;
          const existingPre = preselectedNextTrackRef.current;
          const isPreValid =
            existingPre &&
            existingPre.id !== currentId &&
            (!cur || getGroupKey(existingPre) !== getGroupKey(cur));
          if (isPreValid && existingPre) {
            targets.push(existingPre);
          } else {
            const picked = pickFreshLibraryTrack(cur);
            if (picked && picked.next.id !== currentId) {
              preselectedNextTrackRef.current = picked.next;
              targets.push(picked.next);
            }
          }
        }
      }

      for (const t of targets) {
        if (!t || t.id === currentId) continue;
        const cacheKey = getTrackCacheKey(t);
        if (memoryUrlCacheRef.current.has(cacheKey) || inFlightDownloadsRef.current.has(cacheKey)) {
          continue;
        }
        void resolveTrackAudioUrl(t).catch(() => {});
      }
    },
    [resolveTrackAudioUrl, getGroupKey, pickFreshLibraryTrack]
  );

  const setRepeatMode = useCallback(
    (mode: RepeatMode) => {
      repeatModeRef.current = mode;
      setRepeatModeState(mode);
      if (currentTrackRef.current) {
        prefetchUpcomingTracks(currentTrackRef.current.id, queueRef.current);
      }
    },
    [prefetchUpcomingTracks]
  );

  const loop = repeatMode !== 'off';
  const setLoop = useCallback(
    (v: boolean) => {
      setRepeatMode(v ? 'one' : 'off');
    },
    [setRepeatMode]
  );

  const cycleRepeatMode = useCallback(() => {
    const next: RepeatMode =
      repeatModeRef.current === 'off'
        ? 'all'
        : repeatModeRef.current === 'all'
        ? 'one'
        : 'off';
    setRepeatMode(next);
  }, [setRepeatMode]);

  const applyLocalShuffle = useCallback(
    (nextShuffle: boolean) => {
      shuffleRef.current = nextShuffle;
      setShuffle(nextShuffle);

      const cur = currentTrackRef.current;
      const base = baseQueueRef.current.length > 0 ? baseQueueRef.current : queueRef.current;
      if (base.length <= 1) return;

      if (nextShuffle) {
        const rest = cur
          ? shuffleTracksFisherYates(
              base.filter((t) => t.id !== cur.id),
              new Set([getGroupKey(cur)]),
              getGroupKey
            )
          : shuffleTracksFisherYates(base);
        const nextQ = cur ? [cur, ...rest] : rest;
        queueRef.current = nextQ;
        setQueue(nextQ);
      } else {
        queueRef.current = base;
        setQueue(base);
      }
      if (cur) {
        prefetchUpcomingTracks(cur.id, queueRef.current);
      }
    },
    [getGroupKey, prefetchUpcomingTracks]
  );

  const toggleShuffle = useCallback(() => {
    const nextShuffle = !shuffleRef.current;
    applyLocalShuffle(nextShuffle);
  }, [applyLocalShuffle]);

  // Synchronously unlocks <audio> inside the user's tap gesture so async IDB/Drive fetches
  // never hit iOS Safari / Mobile Chrome `NotAllowedError` autoplay restrictions.
  const primeAudioIfNeeded = useCallback((audio: HTMLAudioElement) => {
    if (audioUnlockedRef.current) return;
    if (!audio.paused && audio.src) {
      audioUnlockedRef.current = true;
      return;
    }
    try {
      isPrimingAudioRef.current = true;
      audio.src = SILENT_WAV_DATA_URI;
      audio.muted = true;
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          audioUnlockedRef.current = true;
          if (isPrimingAudioRef.current) {
            audio.pause();
            audio.muted = mutedRef.current;
            audio.volume = volumeRef.current;
            isPrimingAudioRef.current = false;
          }
        }).catch(() => {
          if (isPrimingAudioRef.current) {
            audio.muted = mutedRef.current;
            audio.volume = volumeRef.current;
            isPrimingAudioRef.current = false;
          }
        });
      }
    } catch {
      isPrimingAudioRef.current = false;
      audio.muted = mutedRef.current;
      audio.volume = volumeRef.current;
    }
  }, []);

  const playTrack = useCallback(
    async (
      track: MusicTrack,
      startAtSec?: number,
      customQueue?: MusicTrack[],
      internalQueueSwap = false
    ) => {
      const audio = audioRef.current;
      if (!audio) return;

      const reqId = ++playRequestIdRef.current;
      prefetchedNearEndForReqIdRef.current = -1;
      preselectedNextTrackRef.current = null;

      const isDifferentTrack = currentTrackRef.current?.id !== track.id;

      // Update queue BEFORE playing
      if (customQueue && customQueue.length > 0) {
        const seenIds = new Set<string>();
        const cleanCustom = customQueue.filter((t) => {
          if (seenIds.has(t.id)) return false;
          seenIds.add(t.id);
          return true;
        });
        if (!internalQueueSwap) {
          baseQueueRef.current = cleanCustom;
          if (shuffleRef.current && cleanCustom.length > 1) {
            const rest = shuffleTracksFisherYates(
              cleanCustom.filter((t) => t.id !== track.id),
              new Set([getGroupKey(track)]),
              getGroupKey
            );
            const nextQ = [track, ...rest];
            queueRef.current = nextQ;
            setQueue(nextQ);
          } else {
            queueRef.current = cleanCustom;
            setQueue(cleanCustom);
          }
        } else {
          queueRef.current = cleanCustom;
          setQueue(cleanCustom);
        }
      } else if (queueRef.current.length === 0 || !queueRef.current.some((t) => t.id === track.id)) {
        const clickedGroup = getGroupKey(track);
        if (queueRef.current.some((t) => getGroupKey(t) === clickedGroup)) {
          const swapped = queueRef.current.map((t) => (getGroupKey(t) === clickedGroup ? track : t));
          const dedupedSwapped: MusicTrack[] = [];
          const seenKeys = new Set<string>();
          for (const item of swapped) {
            const k = getGroupKey(item);
            if (seenKeys.has(k)) continue;
            seenKeys.add(k);
            dedupedSwapped.push(item);
          }
          queueRef.current = dedupedSwapped;
          baseQueueRef.current = dedupedSwapped;
          setQueue(dedupedSwapped);
        } else {
          const libPool =
            dedupedLibraryRef.current.length > 0 ? dedupedLibraryRef.current : state.musicTracks;
          const withoutSameGroup = libPool.filter(
            (t) => t.id !== track.id && getGroupKey(t) !== clickedGroup
          );
          const orderedBase = [track, ...withoutSameGroup];
          baseQueueRef.current = orderedBase;
          if (shuffleRef.current && orderedBase.length > 1) {
            const rest = shuffleTracksFisherYates(
              withoutSameGroup,
              new Set([clickedGroup]),
              getGroupKey
            );
            const nextQ = [track, ...rest];
            queueRef.current = nextQ;
            setQueue(nextQ);
          } else {
            queueRef.current = orderedBase;
            setQueue(orderedBase);
          }
        }
      }

      // Immediately update UI metadata
      currentTrackRef.current = track;
      setCurrentTrack(track);
      recordPlayedGroup(track);
      pendingResumeSecRef.current = null;
      lastReportedSecRef.current = -1;
      if (isDifferentTrack) {
        setAbLoop({ start: null, end: null });
        setCurrentTime(startAtSec ?? 0);
        setDuration(track.durationSec || 0);
      }

      // Check RAM cache SYNCHRONOUSLY before any `await` (keeps iOS background AVAudioSession alive!)
      const cacheKey = getTrackCacheKey(track);
      const instantSrc = memoryUrlCacheRef.current.get(cacheKey) || track.cloudAudioUrl || null;
      let src: string | null = instantSrc;

      if (!src) {
        // Unlock <audio> synchronously inside user gesture before async IDB/Drive fetch!
        if (!audioUnlockedRef.current) {
          primeAudioIfNeeded(audio);
        } else if (isDifferentTrack && !audio.ended) {
          audio.pause();
          setIsPlaying(false);
        }
        setIsLoadingTrack(true);

        try {
          src = await resolveTrackAudioUrl(track);
        } catch (err) {
          if (reqId !== playRequestIdRef.current) return;
          setIsLoadingTrack(false);
          notify(`Lecture impossible : ${(err as Error).message}`);
          return;
        }
        if (reqId !== playRequestIdRef.current) return;
      }

      if (!src) {
        isPrimingAudioRef.current = false;
        audio.pause();
        setDuration(track.durationSec || 0);
        setCurrentTime(startAtSec ?? 0);
        setIsPlaying(false);
        setIsLoadingTrack(false);
        notify('Fichier audio introuvable sur cet appareil — synchronise Google Drive.');
        return;
      }

      const attemptPlayUrl = async (targetSrc: string): Promise<void> => {
        isPrimingAudioRef.current = false;
        audio.volume = volumeRef.current;
        audio.muted = mutedRef.current;

        const isSameSrc = audio.src === targetSrc && !audio.error;
        if (!isSameSrc) {
          audio.src = targetSrc;
          setDuration(track.durationSec || 0);
        }
        applyPlaybackSpeedToAudio(audio, playbackRateRef.current, preservesPitchRef.current);
        if (typeof startAtSec === 'number') {
          try {
            audio.currentTime = startAtSec;
          } catch {
            // Will seek once metadata loads
          }
          setCurrentTime(startAtSec);
        } else if (!isSameSrc) {
          setCurrentTime(0);
        }
        await audio.play();
      };

      updateLastSession({
        audioTrackId: track.id,
        audioTimeSec: Math.round(typeof startAtSec === 'number' ? startAtSec : 0),
      });

      try {
        await attemptPlayUrl(src);
        if (reqId === playRequestIdRef.current) {
          audioUnlockedRef.current = true;
          setIsPlaying(true);
          setIsLoadingTrack(false);
          prefetchUpcomingTracks(track.id, queueRef.current);
          if (!isTrackAnalyzed(track) && src) {
            void analyzeTrackAudio(track, { knownUrl: src });
          }
        }
      } catch (playErr) {
        if (reqId !== playRequestIdRef.current) return;
        const errName = (playErr as DOMException)?.name || '';
        if (errName === 'AbortError') return;

        // Self-heal revoked/corrupt cached Blob URL or IndexedDB entry by fetching fresh once!
        if (
          (errName === 'NotSupportedError' || Boolean(audio.error)) &&
          (track.googleDriveFileId || track.cloudAudioUrl || track.mediaId)
        ) {
          try {
            setIsLoadingTrack(true);
            await purgeTrackAudioCache(track, Boolean(track.googleDriveFileId));
            const freshSrc = await resolveTrackAudioUrl(track, {
              skipLocalCache: Boolean(track.googleDriveFileId || track.cloudAudioUrl),
            });
            if (reqId !== playRequestIdRef.current) return;
            if (freshSrc) {
              await attemptPlayUrl(freshSrc);
              if (reqId === playRequestIdRef.current) {
                audioUnlockedRef.current = true;
                setIsPlaying(true);
                setIsLoadingTrack(false);
                prefetchUpcomingTracks(track.id, queueRef.current);
                return;
              }
            }
          } catch (retryErr) {
            if (reqId !== playRequestIdRef.current) return;
            const retryName = (retryErr as DOMException)?.name || '';
            if (retryName === 'AbortError') return;
          }
        }

        setIsPlaying(false);
        setIsLoadingTrack(false);
        if (errName === 'NotAllowedError') {
          notify('Appuie à nouveau sur Lecture pour démarrer le son.');
        } else {
          notify('Impossible de lire ce morceau — réessaie ou resynchronise Drive.');
        }
      }
    },
    [
      state.musicTracks,
      resolveTrackAudioUrl,
      purgeTrackAudioCache,
      primeAudioIfNeeded,
      prefetchUpcomingTracks,
      notify,
      updateLastSession,
      getGroupKey,
      recordPlayedGroup,
      analyzeTrackAudio,
    ]
  );

  const playShuffled = useCallback(
    async (tracks: MusicTrack[]) => {
      if (tracks.length === 0) return;
      const seenGroups = new Set<string>();
      const uniqueTracks = tracks.filter((t) => {
        const gk = getGroupKey(t);
        if (seenGroups.has(gk)) return false;
        seenGroups.add(gk);
        return true;
      });
      const pool = uniqueTracks.length > 0 ? uniqueTracks : tracks;
      baseQueueRef.current = pool;
      const avoid = new Set<string>(recentGroupKeysRef.current);
      if (currentTrackRef.current) avoid.add(getGroupKey(currentTrackRef.current));
      const shuffled = shuffleTracksFisherYates(pool, avoid, getGroupKey);
      shuffleRef.current = true;
      setShuffle(true);
      await playTrack(shuffled[0], 0, shuffled, true);
    },
    [playTrack, getGroupKey]
  );

  const restoreTrack = useCallback((track: MusicTrack, startAtSec = 0, shouldExpand = false) => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
    }
    const clamped = Math.max(0, Math.round(startAtSec));
    pendingResumeSecRef.current = clamped;
    currentTrackRef.current = track;
    setCurrentTrack(track);
    setAbLoop({ start: null, end: null });
    setQueue((prev) => (prev.length > 0 ? prev : dedupedLibraryRef.current));
    setCurrentTime(clamped);
    setDuration(track.durationSec || 0);
    setIsPlaying(false);
    setExpanded(Boolean(shouldExpand));
  }, []);

  const playNext = useCallback(() => {
    const activeQ = queueRef.current.length > 0 ? queueRef.current : dedupedLibraryRef.current;
    const cur = currentTrackRef.current;
    const curGroup = cur ? getGroupKey(cur) : null;
    const idx = cur ? activeQ.findIndex((t) => t.id === cur.id) : -1;

    if (idx >= 0 && idx < activeQ.length - 1) {
      for (let i = idx + 1; i < activeQ.length; i++) {
        if (activeQ[i].id !== cur?.id) {
          void playTrack(activeQ[i], 0, activeQ, true);
          return;
        }
      }
    }

    if (repeatModeRef.current === 'all' && activeQ.length > 1) {
      if (shuffleRef.current) {
        const base = baseQueueRef.current.length > 1 ? baseQueueRef.current : activeQ;
        const reshuffled = shuffleTracksFisherYates(
          base,
          curGroup ? new Set([curGroup]) : undefined,
          getGroupKey
        );
        void playTrack(reshuffled[0], 0, reshuffled, true);
      } else {
        const firstDifferent = activeQ.find((t) => t.id !== cur?.id) || activeQ[0];
        void playTrack(firstDifferent, 0, activeQ, true);
      }
      return;
    }

    const pre = preselectedNextTrackRef.current;
    preselectedNextTrackRef.current = null;
    if (pre && pre.id !== cur?.id && (!curGroup || getGroupKey(pre) !== curGroup)) {
      const picked = pickFreshLibraryTrack(cur);
      const rest = (picked?.queue || dedupedLibraryRef.current).filter(
        (t) => t.id !== pre.id && getGroupKey(t) !== getGroupKey(pre)
      );
      const nextQ = [pre, ...rest];
      baseQueueRef.current = nextQ;
      void playTrack(pre, 0, nextQ, true);
      return;
    }

    const picked = pickFreshLibraryTrack(cur);
    if (!picked) return;
    baseQueueRef.current = picked.queue;
    void playTrack(picked.next, 0, picked.queue, true);
  }, [playTrack, getGroupKey, pickFreshLibraryTrack]);

  const playPrev = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      lastReportedSecRef.current = 0;
      setCurrentTime(0);
      return;
    }
    const activeQ = queueRef.current.length > 0 ? queueRef.current : dedupedLibraryRef.current;
    if (activeQ.length === 0) return;
    const cur = currentTrackRef.current;
    const idx = cur ? activeQ.findIndex((t) => t.id === cur.id) : 0;
    const prevIdx = idx > 0 ? idx - 1 : activeQ.length - 1;
    void playTrack(activeQ[prevIdx], 0, activeQ, true);
  }, [playTrack]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const cur = currentTrackRef.current;
    if (!audio.src || audio.src === SILENT_WAV_DATA_URI || audio.error) {
      if (cur) {
        void playTrack(cur, pendingResumeSecRef.current ?? 0);
      }
      return;
    }
    if (audio.paused) {
      audio.volume = volumeRef.current;
      audio.muted = mutedRef.current;
      applyPlaybackSpeedToAudio(audio, playbackRateRef.current, preservesPitchRef.current);
      void audio.play().catch(() => {
        if (cur) {
          void playTrack(cur, audio.currentTime || pendingResumeSecRef.current || 0);
        }
      });
    } else {
      audio.pause();
      if (cur) {
        updateLastSession({
          audioTrackId: cur.id,
          audioTimeSec: Math.round(audio.currentTime || 0),
        });
      }
    }
  }, [playTrack, updateLastSession]);

  const pause = useCallback(() => {
    const audio = audioRef.current;
    audio?.pause();
    if (audio && currentTrackRef.current) {
      updateLastSession({
        audioTrackId: currentTrackRef.current.id,
        audioTimeSec: Math.round(audio.currentTime || 0),
      });
    }
  }, [updateLastSession]);

  const seek = useCallback(
    (sec: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const maxDur = audio.duration || currentTrackRef.current?.durationSec || sec;
      const clamped = Math.max(0, Math.min(maxDur, sec));
      if (audio.src && audio.src !== SILENT_WAV_DATA_URI) {
        audio.currentTime = clamped;
      } else {
        pendingResumeSecRef.current = clamped;
      }
      setCurrentTime(clamped);
      if (currentTrackRef.current) {
        updateLastSession({
          audioTrackId: currentTrackRef.current.id,
          audioTimeSec: Math.round(clamped),
        });
      }
    },
    [updateLastSession]
  );

  useEffect(() => {
    playNextRef.current = playNext;
    playPrevRef.current = playPrev;
    togglePlayRef.current = togglePlay;
    pauseRef.current = pause;
    seekRef.current = seek;
  }, [playNext, playPrev, togglePlay, pause, seek]);

  // Attach listeners to the single persistent DOM <audio> element
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.preload = 'auto';
    audio.volume = volumeRef.current;
    audio.muted = mutedRef.current;
    applyPlaybackSpeedToAudio(audio, playbackRateRef.current, preservesPitchRef.current);

    const syncMediaSessionPosition = () => {
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      if (typeof navigator.mediaSession.setPositionState !== 'function') return;
      if (!isFinite(audio.duration) || audio.duration <= 0) return;
      try {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate || 1,
          position: Math.max(0, Math.min(audio.duration, audio.currentTime || 0)),
        });
      } catch {
        // ignore
      }
    };

    const onTimeUpdate = () => {
      if (isPrimingAudioRef.current) return;
      const t = audio.currentTime;
      const wholeSec = Math.floor(t);
      if (wholeSec !== lastReportedSecRef.current) {
        lastReportedSecRef.current = wholeSec;
        setCurrentTime(t);
      }

      const reqId = playRequestIdRef.current;
      if (
        isFinite(audio.duration) &&
        audio.duration > 10 &&
        audio.duration - t <= 20 &&
        prefetchedNearEndForReqIdRef.current !== reqId &&
        currentTrackRef.current
      ) {
        prefetchedNearEndForReqIdRef.current = reqId;
        prefetchUpcomingTracks(currentTrackRef.current.id, queueRef.current);
      }

      const { start, end } = abLoopRef.current;
      if (start !== null && end !== null && end > start && t >= end) {
        audio.currentTime = start;
        if (audio.paused) void audio.play().catch(() => {});
      } else if (end !== null && t >= end) {
        if (repeatModeRef.current !== 'off') {
          audio.currentTime = start ?? 0;
          void audio.play().catch(() => {});
        } else {
          audio.pause();
          setIsPlaying(false);
        }
      }
    };

    const onLoadedMeta = () => {
      if (isPrimingAudioRef.current) return;
      applyPlaybackSpeedToAudio(audio, playbackRateRef.current, preservesPitchRef.current);
      if (isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
        syncMediaSessionPosition();
        const cur = currentTrackRef.current;
        if (cur && !cur.durationSec) {
          updateMusicTrack(cur.id, { durationSec: Math.round(audio.duration) });
        }
      }
    };

    const onEnded = () => {
      if (isPrimingAudioRef.current) return;
      const reqId = playRequestIdRef.current;
      if (repeatModeRef.current === 'one') {
        audio.currentTime = abLoopRef.current.start ?? 0;
        void audio.play().catch(() => {});
        syncMediaSessionPosition();
        return;
      }
      if (lastEndedReqIdRef.current === reqId) return;
      lastEndedReqIdRef.current = reqId;
      playNextRef.current();
    };

    const onPlay = () => {
      if (isPrimingAudioRef.current) return;
      applyPlaybackSpeedToAudio(audio, playbackRateRef.current, preservesPitchRef.current);
      setIsPlaying(true);
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'playing';
        } catch {
          // ignore
        }
      }
      syncMediaSessionPosition();
    };

    const onPause = () => {
      if (isPrimingAudioRef.current) return;
      setIsPlaying(false);
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'paused';
        } catch {
          // ignore
        }
      }
      syncMediaSessionPosition();
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
    };
  }, [prefetchUpcomingTracks, updateMusicTrack]);

  // Keep currentTrack metadata live-synced when renamed/favorited/edited in AppContext
  useEffect(() => {
    setCurrentTrack((prev) => {
      if (!prev) return prev;
      const latest = state.musicTracks.find((t) => t.id === prev.id);
      if (!latest || latest === prev) return prev;
      return latest;
    });
  }, [state.musicTracks]);

  // Native iOS Lock Screen, Control Center & AirPods MediaSession integration
  useEffect(() => {
    if (!currentTrack || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    let alive = true;
    try {
      const linkedProj = state.musicProjects.find(
        (p) => p.id === currentTrack.linkedProjectId || p.trackIds.includes(currentTrack.id)
      );
      const coverSrc =
        linkedProj?.coverDataUrl ||
        currentTrack.coverDataUrl ||
        currentTrack.cloudCoverUrl ||
        `${window.location.origin}/icon-512.png`;
      const metaTitle = currentTrack.manualGroupTitle || currentTrack.title;
      const metaArtist = state.preferences.name || currentTrack.artist || 'Rodwav';
      const metaAlbum = linkedProj?.title || 'Rodwav Studio';

      const applyArtworkMeta = (srcUrl: string) => {
        const mime = srcUrl.startsWith('data:image/jpeg')
          ? 'image/jpeg'
          : srcUrl.startsWith('data:image/webp')
          ? 'image/webp'
          : 'image/png';
        navigator.mediaSession.metadata = new MediaMetadata({
          title: metaTitle,
          artist: metaArtist,
          album: metaAlbum,
          artwork: srcUrl ? [{ src: srcUrl, sizes: '512x512', type: mime }] : [],
        });
      };

      applyArtworkMeta(coverSrc);
      void ensureSquareMediaArtwork(coverSrc).then((squaredSrc) => {
        if (!alive || !squaredSrc || squaredSrc === coverSrc) return;
        try {
          applyArtworkMeta(squaredSrc);
        } catch {
          // ignore
        }
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

      navigator.mediaSession.setActionHandler('play', () => togglePlayRef.current());
      navigator.mediaSession.setActionHandler('pause', () => pauseRef.current());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrevRef.current());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNextRef.current());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          seekRef.current(details.seekTime);
        }
      });
      navigator.mediaSession.setActionHandler('seekbackward', null);
      navigator.mediaSession.setActionHandler('seekforward', null);
    } catch {
      // ignore unsupported handlers
    }
    return () => {
      alive = false;
    };
  }, [currentTrack, isPlaying, state.preferences.name, state.musicProjects]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = !currentTrack
        ? 'none'
        : isPlaying
        ? 'playing'
        : 'paused';
    } catch {
      // ignore
    }
  }, [currentTrack, isPlaying]);

  const setExpandedSynced = useCallback(
    (v: boolean) => {
      setExpanded(v);
      if (currentTrackRef.current) {
        updateLastSession({ audioExpanded: v });
      }
    },
    [updateLastSession]
  );

  const closePlayer = useCallback(() => {
    ++playRequestIdRef.current;
    if (audioRef.current) {
      isPrimingAudioRef.current = false;
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    pendingResumeSecRef.current = null;
    currentTrackRef.current = null;
    setCurrentTrack(null);
    setExpanded(false);
    setIsPlaying(false);
    setIsLoadingTrack(false);
    setCurrentTime(0);
    setDuration(0);
    setAbLoop({ start: null, end: null });
    updateLastSession({
      audioTrackId: undefined,
      audioTimeSec: undefined,
      audioExpanded: false,
    });
  }, [updateLastSession]);

  const getLiveTime = useCallback(() => {
    const a = audioRef.current;
    if (a && a.src && a.src !== SILENT_WAV_DATA_URI && isFinite(a.currentTime)) {
      return a.currentTime;
    }
    return pendingResumeSecRef.current ?? 0;
  }, []);

  // Save current position locally when leaving/closing tab
  useEffect(() => {
    const saveOnLeave = () => {
      const cur = currentTrackRef.current;
      if (!cur) return;
      updateLastSession({
        audioTrackId: cur.id,
        audioTimeSec: Math.round(getLiveTime()),
      });
    };
    window.addEventListener('pagehide', saveOnLeave);
    return () => {
      window.removeEventListener('pagehide', saveOnLeave);
    };
  }, [getLiveTime, updateLastSession]);

  const syncTrackMetadata = useCallback((track: MusicTrack) => {
    setCurrentTrack((prev) => (prev && prev.id === track.id ? track : prev));
  }, []);

  const addToQueue = useCallback(
    (track: MusicTrack, position: 'next' | 'end' = 'end') => {
      const label = track.manualGroupTitle || track.title;
      const cur = currentTrackRef.current;
      if (!cur) {
        void playTrack(track, 0, [track]);
        notify(`Lecture de « ${label} »`);
        return;
      }
      if (track.id === cur.id) {
        notify(`« ${label} » est déjà en cours de lecture`);
        return;
      }
      const base =
        queueRef.current.length > 0 ? [...queueRef.current] : [...dedupedLibraryRef.current];
      if (!base.some((t) => t.id === cur.id)) {
        base.unshift(cur);
      }
      const existingIdx = base.findIndex((t) => t.id === track.id);
      if (existingIdx >= 0) {
        base.splice(existingIdx, 1);
      }
      const curIdx = base.findIndex((t) => t.id === cur.id);
      if (position === 'next') {
        base.splice(Math.max(0, curIdx + 1), 0, track);
      } else {
        base.push(track);
      }
      queueRef.current = base;
      baseQueueRef.current = base;
      setQueue(base);
      prefetchUpcomingTracks(cur.id, base);
      notify(
        position === 'next'
          ? `Lire ensuite : « ${label} » ✓`
          : `« ${label} » ajouté à la file d’attente ✓`
      );
    },
    [playTrack, prefetchUpcomingTracks, notify]
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      const base =
        queueRef.current.length > 0 ? [...queueRef.current] : [...dedupedLibraryRef.current];
      if (index < 0 || index >= base.length) return;
      const cur = currentTrackRef.current;
      if (cur && base[index].id === cur.id) return;
      base.splice(index, 1);
      queueRef.current = base;
      baseQueueRef.current = base;
      setQueue(base);
      if (cur) prefetchUpcomingTracks(cur.id, base);
    },
    [prefetchUpcomingTracks]
  );

  const moveInQueue = useCallback(
    (fromIndex: number, toIndex: number) => {
      const base =
        queueRef.current.length > 0 ? [...queueRef.current] : [...dedupedLibraryRef.current];
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= base.length ||
        toIndex >= base.length
      ) {
        return;
      }
      const [moved] = base.splice(fromIndex, 1);
      base.splice(toIndex, 0, moved);
      queueRef.current = base;
      baseQueueRef.current = base;
      setQueue(base);
      const cur = currentTrackRef.current;
      if (cur) prefetchUpcomingTracks(cur.id, base);
    },
    [prefetchUpcomingTracks]
  );

  const clearUpcomingQueue = useCallback(() => {
    const cur = currentTrackRef.current;
    const next = cur ? [cur] : [];
    queueRef.current = next;
    baseQueueRef.current = next;
    setQueue(next);
    notify('File d’attente vidée');
  }, [notify]);

  const downloadTrackOffline = useCallback(
    async (track: MusicTrack): Promise<boolean> => {
      if (!track.mediaId && !track.googleDriveFileId && !track.cloudAudioUrl) {
        notify('Aucun fichier audio téléchargeable pour ce son.');
        return false;
      }
      setDownloadingOfflineIds((prev) => {
        const next = new Set(prev);
        next.add(track.id);
        return next;
      });
      try {
        let blob: Blob | null = null;
        if (track.mediaId) {
          const stored = await getMediaBlob(track.mediaId);
          if (stored?.blob && stored.blob.size > 256) blob = stored.blob;
        }
        if (!blob && track.googleDriveFileId) {
          const cachedDrive = await getMediaBlob(`drive_${track.googleDriveFileId}`);
          if (cachedDrive?.blob && cachedDrive.blob.size > 256) {
            blob = cachedDrive.blob;
          } else {
            let token = await ensureGoogleDriveToken(state.preferences.firebaseConfig);
            try {
              blob = await downloadGoogleDriveAudioBlob(token, track.googleDriveFileId);
            } catch (err) {
              if (/expir|401|reconnect/i.test((err as Error)?.message || '')) {
                token = await ensureGoogleDriveToken(state.preferences.firebaseConfig, true);
                blob = await downloadGoogleDriveAudioBlob(token, track.googleDriveFileId);
              } else {
                throw err;
              }
            }
          }
        }
        if (!blob && track.cloudAudioUrl) {
          const res = await fetch(track.cloudAudioUrl);
          if (res.ok) blob = await res.blob();
        }
        if (!blob || blob.size < 256) {
          notify('Impossible de télécharger ce son hors-ligne.');
          return false;
        }
        const key = getOfflineTrackKey(track.id);
        await saveMediaBlob(key, blob, `${track.manualGroupTitle || track.title}.mp3`);
        const objUrl = await getMediaObjectUrl(key);
        if (objUrl) {
          putInMemoryUrlCache(getTrackCacheKey(track), objUrl);
        }
        setOfflineTrackSizes((prev) => ({ ...prev, [track.id]: blob!.size }));
        notify(
          `« ${track.manualGroupTitle || track.title} » disponible hors-ligne (${formatBytes(blob.size)}) ✓`
        );
        return true;
      } catch (err) {
        notify(`Téléchargement hors-ligne : ${(err as Error).message}`);
        return false;
      } finally {
        setDownloadingOfflineIds((prev) => {
          const next = new Set(prev);
          next.delete(track.id);
          return next;
        });
      }
    },
    [state.preferences.firebaseConfig, putInMemoryUrlCache, notify]
  );

  const removeTrackOffline = useCallback(
    async (trackId: string) => {
      await deleteMediaBlob(getOfflineTrackKey(trackId));
      setOfflineTrackSizes((prev) => {
        const next = { ...prev };
        delete next[trackId];
        return next;
      });
      notify('Supprimé du cache hors-ligne');
    },
    [notify]
  );

  const downloadProjectOffline = useCallback(
    async (tracks: MusicTrack[], projectTitle?: string) => {
      const eligible = tracks.filter(
        (t) =>
          offlineTrackSizes[t.id] === undefined &&
          Boolean(t.mediaId || t.googleDriveFileId || t.cloudAudioUrl)
      );
      if (eligible.length === 0) {
        notify(
          projectTitle
            ? `« ${projectTitle} » est déjà disponible hors-ligne ✓`
            : 'Tous les morceaux sont déjà hors-ligne ✓'
        );
        return;
      }
      notify(
        `Téléchargement hors-ligne de ${eligible.length} titre${eligible.length > 1 ? 's' : ''}…`
      );
      let okCount = 0;
      for (const t of eligible) {
        const ok = await downloadTrackOffline(t);
        if (ok) okCount++;
      }
      if (okCount > 0) {
        notify(
          `${okCount} titre${okCount > 1 ? 's' : ''} prêt${okCount > 1 ? 's' : ''} hors-ligne ✓`
        );
      }
    },
    [offlineTrackSizes, downloadTrackOffline, notify]
  );

  const contextValue = useMemo<AudioPlayerContextValue>(
    () => ({
      currentTrack,
      queue: effectiveQueue,
      isPlaying,
      isLoadingTrack,
      currentTime,
      duration,
      loop,
      repeatMode,
      shuffle,
      expanded,
      abLoop,
      hasNext,
      hasPrev,
      getLiveTime,
      playTrack,
      playShuffled,
      restoreTrack,
      playNext,
      playPrev,
      addToQueue,
      removeFromQueue,
      moveInQueue,
      clearUpcomingQueue,
      togglePlay,
      pause,
      seek,
      volume,
      muted,
      setVolume,
      toggleMute,
      playbackRate,
      preservesPitch,
      setPlaybackRate,
      setPreservesPitch,
      resetPlaybackSpeed,
      setLoop,
      setRepeatMode,
      cycleRepeatMode,
      toggleShuffle,
      setExpanded: setExpandedSynced,
      setAbLoop,
      closePlayer,
      syncTrackMetadata,
      hasFullscreenOverlay,
      registerFullscreenOverlay,
      pendingOpenTrackId,
      requestOpenTrackPage,
      clearPendingOpenTrackPage,
      pendingOpenLyricsDocId,
      requestOpenLyricsDoc,
      clearPendingOpenLyricsDoc,
      pendingOpenProjectId,
      requestOpenProjectPage,
      clearPendingOpenProjectPage,
      pendingOpenProfileUid,
      requestOpenProfile,
      clearPendingOpenProfile,
      analyzeTrackAudio,
      offlineTrackSizes,
      downloadingOfflineIds,
      downloadTrackOffline,
      removeTrackOffline,
      downloadProjectOffline,
    }),
    [
      currentTrack,
      effectiveQueue,
      isPlaying,
      isLoadingTrack,
      currentTime,
      duration,
      loop,
      repeatMode,
      shuffle,
      expanded,
      abLoop,
      hasNext,
      hasPrev,
      getLiveTime,
      playTrack,
      playShuffled,
      restoreTrack,
      playNext,
      playPrev,
      addToQueue,
      removeFromQueue,
      moveInQueue,
      clearUpcomingQueue,
      togglePlay,
      pause,
      seek,
      volume,
      muted,
      setVolume,
      toggleMute,
      playbackRate,
      preservesPitch,
      setPlaybackRate,
      setPreservesPitch,
      resetPlaybackSpeed,
      setLoop,
      setRepeatMode,
      cycleRepeatMode,
      toggleShuffle,
      setExpandedSynced,
      closePlayer,
      syncTrackMetadata,
      hasFullscreenOverlay,
      registerFullscreenOverlay,
      pendingOpenTrackId,
      requestOpenTrackPage,
      clearPendingOpenTrackPage,
      pendingOpenLyricsDocId,
      requestOpenLyricsDoc,
      clearPendingOpenLyricsDoc,
      pendingOpenProjectId,
      requestOpenProjectPage,
      clearPendingOpenProjectPage,
      pendingOpenProfileUid,
      requestOpenProfile,
      clearPendingOpenProfile,
      analyzeTrackAudio,
      offlineTrackSizes,
      downloadingOfflineIds,
      downloadTrackOffline,
      removeTrackOffline,
      downloadProjectOffline,
    ]
  );

  return (
    <AudioPlayerContext.Provider value={contextValue}>
      <audio
        ref={audioRef}
        playsInline
        preload="auto"
        className="hidden"
        aria-hidden="true"
      />
      {children}
    </AudioPlayerContext.Provider>
  );
}

export function useAudioPlayer() {
  const ctx = useContext(AudioPlayerContext);
  if (!ctx) throw new Error('useAudioPlayer must be used inside AudioPlayerProvider');
  return ctx;
}
