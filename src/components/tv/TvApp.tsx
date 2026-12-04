import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Disc3,
  FileText,
  Home,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Radio,
  Search,
  Shuffle,
  SkipForward,
  Sliders,
  Sparkles,
  Star,
  Tv,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { groupMusicTracks } from '../../lib/musicVersioning';
import { resolveEffectiveTrackCover } from '../../lib/trackCover';
import { setLocalDeviceTvOverride } from '../../lib/deviceIdentity';
import { requestScreenWakeLock } from '../../lib/tvMode';
import {
  focusFirstTvElement,
  focusTvElement,
  useTvRemoteNavigation,
} from '../../lib/tvNavigation';
import { KoraLogo } from '../ui/KoraLogo';
import { AppBootSkeleton } from '../ui/Skeleton';
import { TvAuthGate } from './TvAuthGate';
import {
  formatTvDuration,
  TvEqualizer,
  TvLyricsCard,
  TvPlaylistCard,
  TvProjectCard,
  TvRail,
  TvTrackArtwork,
  TvTrackCard,
  TvTrackRow,
} from './TvMediaCard';
import { TvNowPlayingStage } from './TvNowPlayingStage';
import { TvProjectDetail } from './TvProjectDetail';
import { TvLyricsReader } from './TvLyricsReader';
import { TvSearchView } from './TvSearchView';
import { TvSettingsConnectView } from './TvSettingsConnectView';
import type { MusicTrack } from '../../types';

export type TvTab = 'home' | 'playing' | 'projects' | 'library' | 'lyrics' | 'search' | 'settings';

interface TvAppProps {
  onExitTvMode: () => void;
}

const TV_NAV_ITEMS: { id: TvTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'home', label: 'Accueil', icon: Home },
  { id: 'playing', label: 'Lecture', icon: Radio },
  { id: 'projects', label: 'Projets', icon: Disc3 },
  { id: 'library', label: 'Sons', icon: ListMusic },
  { id: 'lyrics', label: 'Textes', icon: FileText },
  { id: 'search', label: 'Rechercher', icon: Search },
  { id: 'settings', label: 'TV & Connect', icon: Sliders },
];

export function TvApp({ onExitTvMode }: TvAppProps) {
  const {
    state,
    playlists,
    cloudConfigured,
    cloudUser,
    authReady,
    offlineSessionReady,
    toast,
    dismissToast,
  } = useApp();
  const {
    currentTrack,
    isPlaying,
    isLoadingTrack,
    currentTime,
    duration,
    volume,
    getLiveTime,
    playTrack,
    playShuffled,
    playNext,
    playPrev,
    togglePlay,
    seek,
    setVolume,
    toggleMute,
    restoreTrack,
    remoteDevice,
    isRemotePlayback,
    transferToThisDevice,
  } = useAudioPlayer();

  const [activeTab, setActiveTab] = useState<TvTab>('home');
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'favorites' | 'todo' | 'prods'>('all');
  const [openProjectId, setOpenProjectId] = useState<string | null>(null);
  const [openPlaylistId, setOpenPlaylistId] = useState<string | null>(null);
  const [openLyricsId, setOpenLyricsId] = useState<string | null>(null);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [focusedCoverUrl, setFocusedCoverUrl] = useState<string | null>(null);
  const [navExpanded, setNavExpanded] = useState(false);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  );
  const [overscanSafe, setOverscanSafe] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('rowav_tv_overscan_v1') === '1';
    } catch {
      return false;
    }
  });
  const [autoCinema, setAutoCinema] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('rowav_tv_autocine_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [dockLiveSec, setDockLiveSec] = useState(currentTime);

  const localRestoredRef = useRef(false);
  const cinemaIdleTimerRef = useRef<number | null>(null);

  // Mark device identity as TV for Rowav Connect
  useEffect(() => {
    setLocalDeviceTvOverride(true);
    return () => {
      setLocalDeviceTvOverride(false);
    };
  }, []);

  // Live living-room clock
  useEffect(() => {
    const tick = () =>
      setClockText(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Restore last track gently on boot if nothing is playing
  useEffect(() => {
    const ls = state.preferences.lastSession;
    if (!ls || localRestoredRef.current) return;
    localRestoredRef.current = true;
    if (ls.audioTrackId && !isPlaying && !isRemotePlayback) {
      const found = state.musicTracks.find((t) => t.id === ls.audioTrackId);
      if (found && currentTrack?.id !== found.id) {
        restoreTrack(found, ls.audioTimeSec || 0, false);
      }
    }
  }, [state.preferences.lastSession?.savedAt, state.musicTracks.length]);

  // Keep TV screen awake via Wake Lock API while playing
  useEffect(() => {
    let sentinel: { release: () => Promise<void> } | null = null;
    let alive = true;
    const acquire = async () => {
      if (!isPlaying) {
        setWakeLockActive(false);
        return;
      }
      sentinel = await requestScreenWakeLock();
      if (alive) setWakeLockActive(Boolean(sentinel));
    };
    void acquire();

    const onVis = () => {
      if (document.visibilityState === 'visible' && isPlaying) {
        void acquire();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      setWakeLockActive(false);
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [isPlaying]);

  // Update mini bottom dock progress smoothly
  useEffect(() => {
    if (activeTab === 'playing' || !currentTrack) return;
    setDockLiveSec(getLiveTime());
    if (!isPlaying) return;
    const id = window.setInterval(() => setDockLiveSec(getLiveTime()), 400);
    return () => window.clearInterval(id);
  }, [activeTab, currentTrack?.id, isPlaying, getLiveTime, currentTime]);

  // Auto-Cinema screensaver timer when playing on the Now Playing stage
  const resetCinemaTimer = useCallback(() => {
    if (cinemaIdleTimerRef.current) {
      window.clearTimeout(cinemaIdleTimerRef.current);
      cinemaIdleTimerRef.current = null;
    }
    if (autoCinema && isPlaying && activeTab === 'playing' && currentTrack && !cinemaMode) {
      cinemaIdleTimerRef.current = window.setTimeout(() => {
        setCinemaMode(true);
      }, 45_000);
    }
  }, [autoCinema, isPlaying, activeTab, currentTrack, cinemaMode]);

  useEffect(() => {
    resetCinemaTimer();
    return () => {
      if (cinemaIdleTimerRef.current) window.clearTimeout(cinemaIdleTimerRef.current);
    };
  }, [resetCinemaTimer]);

  // Ensure initial focus when switching tabs
  useEffect(() => {
    if (cinemaMode) return;
    const id = window.setTimeout(() => focusFirstTvElement(), 90);
    return () => window.clearTimeout(id);
  }, [activeTab, openProjectId, openPlaylistId, openLyricsId, cinemaMode]);

  const trackGroups = useMemo(() => groupMusicTracks(state.musicTracks), [state.musicTracks]);
  const favoriteGroups = useMemo(() => trackGroups.filter((g) => g.isFavorite), [trackGroups]);
  const todoGroups = useMemo(
    () => trackGroups.filter((g) => g.todoTotal > 0 && g.todoDone < g.todoTotal),
    [trackGroups]
  );
  const prodGroups = useMemo(() => trackGroups.filter((g) => Boolean(g.prodTrack)), [trackGroups]);

  const activeLyricsDocs = useMemo(
    () =>
      state.lyricsDocs
        .filter((d) => !d.deletedAt)
        .sort(
          (a, b) =>
            new Date(b.lastModified || 0).getTime() - new Date(a.lastModified || 0).getTime()
        ),
    [state.lyricsDocs]
  );

  const allLatestTracks = useMemo(() => trackGroups.map((g) => g.latestTrack), [trackGroups]);

  const currentTrackCoverUrl = useMemo(() => {
    if (!currentTrack) return null;
    const grp = trackGroups.find((g) => g.allTrackIds.includes(currentTrack.id));
    const eff = resolveEffectiveTrackCover(
      currentTrack,
      state.musicProjects,
      grp?.groupKey,
      grp ? [...grp.versions.map((v) => v.track), ...grp.prodTracks.map((p) => p.track)] : undefined
    );
    return eff.coverDataUrl || eff.cloudCoverUrl || null;
  }, [currentTrack, trackGroups, state.musicProjects]);

  const ambientCoverUrl =
    activeTab === 'playing' ? currentTrackCoverUrl : focusedCoverUrl || currentTrackCoverUrl;

  const openProject = useMemo(
    () => (openProjectId ? state.musicProjects.find((p) => p.id === openProjectId) || null : null),
    [openProjectId, state.musicProjects]
  );
  const openPlaylist = useMemo(
    () => (openPlaylistId ? playlists.find((p) => p.id === openPlaylistId) || null : null),
    [openPlaylistId, playlists]
  );
  const openLyricsDoc = useMemo(
    () => (openLyricsId ? activeLyricsDocs.find((d) => d.id === openLyricsId) || null : null),
    [openLyricsId, activeLyricsDocs]
  );

  const clearDetails = useCallback(() => {
    setOpenProjectId(null);
    setOpenPlaylistId(null);
    setOpenLyricsId(null);
  }, []);

  const navigateTab = useCallback(
    (tab: TvTab) => {
      setCinemaMode(false);
      clearDetails();
      setActiveTab(tab);
    },
    [clearDetails]
  );

  const handlePlayAndOptionallyStage = useCallback(
    (track: MusicTrack, customQueue?: MusicTrack[], openStage = false) => {
      void playTrack(track, 0, customQueue);
      if (openStage) {
        clearDetails();
        setActiveTab('playing');
      }
    },
    [playTrack, clearDetails]
  );

  const handleBack = useCallback(() => {
    if (cinemaMode) {
      setCinemaMode(false);
      return true;
    }
    if (openLyricsId) {
      setOpenLyricsId(null);
      return true;
    }
    if (openProjectId) {
      setOpenProjectId(null);
      return true;
    }
    if (openPlaylistId) {
      setOpenPlaylistId(null);
      return true;
    }
    if (activeTab !== 'home') {
      setActiveTab('home');
      return true;
    }
    const navBtn = document.querySelector<HTMLElement>(
      '[data-tv-zone="nav"] [data-tv-nav-active="true"]'
    );
    if (navBtn) {
      focusTvElement(navBtn, false);
      return true;
    }
    return false;
  }, [cinemaMode, openLyricsId, openProjectId, openPlaylistId, activeTab]);

  const handleUserActivity = useCallback(() => {
    if (cinemaMode) {
      setCinemaMode(false);
    }
    resetCinemaTimer();
  }, [cinemaMode, resetCinemaTimer]);

  const isAuthBlocked =
    (cloudConfigured && !authReady && !offlineSessionReady) ||
    (cloudConfigured && !cloudUser && !offlineSessionReady);

  useTvRemoteNavigation({
    disabled: isAuthBlocked,
    onBack: handleBack,
    onPlayPause: togglePlay,
    onNextTrack: playNext,
    onPrevTrack: playPrev,
    onSeekDelta: (delta) => {
      const cur = getLiveTime();
      const maxDur = duration || currentTrack?.durationSec || 0;
      seek(Math.max(0, Math.min(maxDur || cur + delta, cur + delta)));
    },
    onVolumeDelta: (delta) => setVolume(volume + delta),
    onToggleMute: toggleMute,
    onUserActivity: handleUserActivity,
  });

  if (cloudConfigured && !authReady && !offlineSessionReady) {
    return <AppBootSkeleton />;
  }

  if (cloudConfigured && !cloudUser && !offlineSessionReady) {
    return <TvAuthGate onExitTvMode={onExitTvMode} />;
  }

  const toggleOverscanSafe = () => {
    setOverscanSafe((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('rowav_tv_overscan_v1', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleAutoCinema = () => {
    setAutoCinema((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('rowav_tv_autocine_v1', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const filteredLibraryGroups =
    libraryFilter === 'favorites'
      ? favoriteGroups
      : libraryFilter === 'todo'
      ? todoGroups
      : libraryFilter === 'prods'
      ? prodGroups
      : trackGroups;

  const filteredLibraryQueue = filteredLibraryGroups.map((g) =>
    libraryFilter === 'prods' && g.prodTrack ? g.prodTrack : g.latestTrack
  );

  const featuredProject =
    state.musicProjects.find((p) => p.status !== 'sorti' && p.trackIds.length > 0) ||
    state.musicProjects[0] ||
    null;

  const currentGroup = currentTrack
    ? trackGroups.find((g) => g.allTrackIds.includes(currentTrack.id)) || null
    : null;

  const effectiveDockDuration = duration || currentTrack?.durationSec || 0;
  const dockPct =
    effectiveDockDuration > 0
      ? Math.min(100, Math.max(0, (dockLiveSec / effectiveDockDuration) * 100))
      : 0;

  return (
    <div
      data-tv-root="true"
      className={`tv-root fixed inset-0 z-40 flex bg-[#090707] text-white select-none overflow-hidden ${
        overscanSafe ? 'p-[3.5vh_3.5vw]' : ''
      }`}
    >
      {/* Dynamic Ambient Blurred Artwork Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {ambientCoverUrl ? (
          <img
            src={ambientCoverUrl}
            alt=""
            className="h-full w-full object-cover scale-125 blur-[95px] opacity-28 transition-all duration-700"
          />
        ) : (
          <div
            className="h-full w-full"
            style={{
              backgroundImage:
                'radial-gradient(ellipse 85% 50% at 55% -10%, rgba(140, 39, 30, 0.44), transparent 72%), radial-gradient(circle 520px at 95% 95%, rgba(140, 39, 30, 0.18), transparent 70%)',
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#090707]/95 via-[#090707]/80 to-[#090707]/72" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090707] via-transparent to-[#090707]/65" />
      </div>

      {/* LEFT TV NAVIGATION RAIL */}
      <aside
        data-tv-zone="nav"
        onFocus={() => setNavExpanded(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setNavExpanded(false);
          }
        }}
        onMouseEnter={() => setNavExpanded(true)}
        onMouseLeave={() => setNavExpanded(false)}
        className={`relative z-30 shrink-0 h-full border-r border-white/10 bg-[#0d0a0a]/90 backdrop-blur-2xl flex flex-col justify-between py-7 transition-[width] duration-200 ease-out ${
          navExpanded ? 'w-[252px] px-4' : 'w-[96px] px-3'
        }`}
      >
        <div className="space-y-6">
          {/* Brand */}
          <div
            className={`flex items-center gap-3 px-2 ${navExpanded ? 'justify-start' : 'justify-center'}`}
          >
            <KoraLogo size={42} />
            {navExpanded && (
              <div className="min-w-0 leading-tight">
                <p className="text-xl font-extrabold tracking-tight text-white">Rodwav</p>
                <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#F5A8A0]">
                  TV Edition
                </p>
              </div>
            )}
          </div>

          {/* Nav Buttons */}
          <nav className="space-y-2" aria-label="Navigation TV">
            {TV_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                activeTab === item.id && !openProjectId && !openPlaylistId && !openLyricsId;
              const showLiveDot = item.id === 'playing' && Boolean(currentTrack);
              return (
                <button
                  key={item.id}
                  type="button"
                  data-tv-focusable="true"
                  data-tv-scale="pill"
                  data-tv-nav-active={isActive ? 'true' : undefined}
                  onClick={() => navigateTab(item.id)}
                  className={`w-full h-14 rounded-2xl flex items-center ${
                    navExpanded ? 'px-4 gap-3.5 justify-start' : 'justify-center px-0'
                  } font-bold text-base cursor-pointer border ${
                    isActive
                      ? 'bg-[#8C271E] border-[#E05A4E]/60 text-white shadow-lg shadow-[#8C271E]/35'
                      : 'bg-transparent border-transparent text-zinc-400 hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <span className="relative shrink-0 flex items-center justify-center">
                    <Icon size={23} />
                    {showLiveDot && (
                      <span
                        className={`absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full ${
                          isPlaying ? 'bg-emerald-400 animate-pulse' : 'bg-[#F5A8A0]'
                        }`}
                      />
                    )}
                  </span>
                  {navExpanded && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Exit TV Button */}
        <div className="pt-4 border-t border-white/10">
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={onExitTvMode}
            title="Quitter le mode TV"
            className={`w-full h-12 rounded-2xl flex items-center ${
              navExpanded ? 'px-4 gap-3 justify-start' : 'justify-center px-0'
            } text-sm font-semibold text-zinc-400 hover:text-white bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 cursor-pointer`}
          >
            <ArrowLeft size={19} className="shrink-0" />
            {navExpanded && <span className="truncate">Mode Studio Web</span>}
          </button>
        </div>
      </aside>

      {/* MAIN TV STAGE */}
      <div data-tv-zone="content" className="relative z-20 flex-1 min-w-0 h-full flex flex-col">
        {/* Top Ambient Status Header */}
        <header className="shrink-0 px-8 xl:px-12 pt-6 pb-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] border border-white/10 px-3.5 py-1 text-xs font-semibold text-zinc-300">
              <Tv size={14} className="text-[#F5A8A0]" />
              <span>Rodwav TV</span>
            </span>
            {isRemotePlayback && remoteDevice && (
              <button
                type="button"
                data-tv-focusable="true"
                data-tv-scale="pill"
                onClick={() => void transferToThisDevice()}
                className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3.5 py-1 text-xs font-bold text-emerald-200 cursor-pointer"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Connecté à {remoteDevice.name} · Basculer sur TV</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline text-xs font-mono text-zinc-400">
              {trackGroups.length} sons · {state.musicProjects.length} projets
            </span>
            <span className="font-mono text-lg font-bold text-zinc-200 tabular-nums">
              {clockText}
            </span>
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <main
          className={`flex-1 min-h-0 px-8 xl:px-12 pt-3 ${
            activeTab === 'playing' && !openProject && !openPlaylist && !openLyricsDoc
              ? 'overflow-hidden pb-7'
              : 'overflow-y-auto tv-rail-scroll pb-28'
          }`}
        >
          {/* DETAIL OVERLAYS (Project / Playlist / Lyrics Teleprompter) */}
          {openLyricsDoc ? (
            <TvLyricsReader
              doc={openLyricsDoc}
              linkedGroup={
                openLyricsDoc.linkedTrackId
                  ? trackGroups.find((g) => g.allTrackIds.includes(openLyricsDoc.linkedTrackId!)) ||
                    null
                  : null
              }
              allTracks={state.musicTracks}
              onBack={() => setOpenLyricsId(null)}
            />
          ) : openProject || openPlaylist ? (
            <TvProjectDetail
              project={openProject}
              playlist={openPlaylist}
              allTracks={state.musicTracks}
              allProjects={state.musicProjects}
              trackGroups={trackGroups}
              currentTrackId={currentTrack?.id || null}
              isPlaying={isPlaying}
              onPlayTrack={(track, q) => handlePlayAndOptionallyStage(track, q, false)}
              onPlayShuffled={(tracks) => {
                void playShuffled(tracks);
                clearDetails();
                setActiveTab('playing');
              }}
              onBack={clearDetails}
              onFocusCover={setFocusedCoverUrl}
            />
          ) : activeTab === 'playing' ? (
            <TvNowPlayingStage
              cinemaMode={cinemaMode}
              onToggleCinemaMode={() => setCinemaMode((v) => !v)}
              onOpenLyricsFull={(docId) => setOpenLyricsId(docId)}
              onOpenProject={(projectId) => setOpenProjectId(projectId)}
            />
          ) : activeTab === 'projects' ? (
            <div className="space-y-8 pb-12">
              <div className="flex items-end justify-between">
                <div>
                  <h1 className="text-4xl font-extrabold tracking-tight text-white">
                    Projets &amp; Playlists
                  </h1>
                  <p className="text-base text-zinc-400 mt-1">
                    {state.musicProjects.length} projet{state.musicProjects.length > 1 ? 's' : ''} ·{' '}
                    {playlists.length} playlist{playlists.length > 1 ? 's' : ''}
                  </p>
                </div>
              </div>

              {state.musicProjects.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-xl font-bold text-zinc-200">Projets Studio</h2>
                  <div className="flex flex-wrap gap-5">
                    {state.musicProjects.map((p) => (
                      <TvProjectCard
                        key={p.id}
                        project={p}
                        allTracks={state.musicTracks}
                        trackCount={p.trackIds.length}
                        isCurrentProject={Boolean(
                          currentTrack && p.trackIds.includes(currentTrack.id)
                        )}
                        isPlaying={isPlaying}
                        onSelect={() => setOpenProjectId(p.id)}
                        onFocusCover={setFocusedCoverUrl}
                      />
                    ))}
                  </div>
                </div>
              )}

              {playlists.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-xl font-bold text-zinc-200">Playlists</h2>
                  <div className="flex flex-wrap gap-5">
                    {playlists.map((pl) => (
                      <TvPlaylistCard
                        key={pl.id}
                        playlist={pl}
                        trackCount={pl.ownTrackIds.length}
                        onSelect={() => setOpenPlaylistId(pl.id)}
                        onFocusCover={setFocusedCoverUrl}
                      />
                    ))}
                  </div>
                </div>
              )}

              {state.musicProjects.length === 0 && playlists.length === 0 && (
                <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-14 text-center text-zinc-400 text-lg">
                  Aucun projet ou playlist créé pour l’instant.
                </div>
              )}
            </div>
          ) : activeTab === 'library' ? (
            <div className="space-y-6 pb-12">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-4xl font-extrabold tracking-tight text-white">Bibliothèque</h1>
                  <p className="text-base text-zinc-400 mt-1">
                    {filteredLibraryGroups.length} morceau
                    {filteredLibraryGroups.length > 1 ? 'x' : ''} disponible
                    {filteredLibraryGroups.length > 1 ? 's' : ''}
                  </p>
                </div>

                <button
                  type="button"
                  data-tv-focusable="true"
                  data-tv-scale="pill"
                  disabled={filteredLibraryQueue.length === 0}
                  onClick={() => {
                    void playShuffled(filteredLibraryQueue);
                    setActiveTab('playing');
                  }}
                  className="inline-flex items-center gap-2.5 rounded-2xl bg-[#8C271E] hover:bg-[#A63126] text-white px-6 py-3.5 text-base font-bold cursor-pointer disabled:opacity-40 shadow-lg shadow-[#8C271E]/30"
                >
                  <Shuffle size={19} />
                  <span>Tout lire en aléatoire</span>
                </button>
              </div>

              {/* Filter Pills */}
              <div data-tv-row="lib-filters" className="flex flex-wrap items-center gap-2.5">
                {(
                  [
                    { id: 'all', label: `Tous (${trackGroups.length})` },
                    { id: 'favorites', label: `Favoris (${favoriteGroups.length})` },
                    { id: 'todo', label: `À finir (${todoGroups.length})` },
                    { id: 'prods', label: `Instrus / Prods (${prodGroups.length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    data-tv-focusable="true"
                    data-tv-scale="pill"
                    onClick={() => setLibraryFilter(f.id)}
                    className={`rounded-full px-5 py-2.5 text-sm font-bold border cursor-pointer ${
                      libraryFilter === f.id
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.06] text-zinc-300 border-white/12'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {filteredLibraryGroups.length === 0 ? (
                  <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-14 text-center text-zinc-400 text-lg">
                    Aucun titre dans ce filtre.
                  </div>
                ) : (
                  filteredLibraryGroups.map((grp, idx) => {
                    const trk =
                      libraryFilter === 'prods' && grp.prodTrack ? grp.prodTrack : grp.latestTrack;
                    return (
                      <TvTrackRow
                        key={grp.groupKey}
                        index={idx}
                        track={trk}
                        group={grp}
                        projects={state.musicProjects}
                        isCurrent={Boolean(
                          currentTrack && grp.allTrackIds.includes(currentTrack.id)
                        )}
                        isPlaying={isPlaying}
                        versionLabel={
                          libraryFilter === 'prods' && grp.prodTrack
                            ? 'PROD'
                            : grp.latestVersionLabel
                        }
                        autofocus={idx === 0}
                        onPlay={() => handlePlayAndOptionallyStage(trk, filteredLibraryQueue, false)}
                        onFocusCover={setFocusedCoverUrl}
                      />
                    );
                  })
                )}
              </div>
            </div>
          ) : activeTab === 'lyrics' ? (
            <div className="space-y-8 pb-12">
              <div>
                <h1 className="text-4xl font-extrabold tracking-tight text-white">
                  Textes &amp; Téléprompteur
                </h1>
                <p className="text-base text-zinc-400 mt-1">
                  Ouvre n’importe quel texte en grand format salon synchronisé avec l’instru.
                </p>
              </div>
              {activeLyricsDocs.length === 0 ? (
                <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-14 text-center text-zinc-400 text-lg">
                  Aucun texte enregistré pour l’instant.
                </div>
              ) : (
                <div className="flex flex-wrap gap-5">
                  {activeLyricsDocs.map((doc) => {
                    const linked = doc.linkedTrackId
                      ? trackGroups.find((g) => g.allTrackIds.includes(doc.linkedTrackId!))
                      : null;
                    return (
                      <TvLyricsCard
                        key={doc.id}
                        doc={doc}
                        linkedTitle={linked?.baseTitle}
                        onSelect={() => setOpenLyricsId(doc.id)}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeTab === 'search' ? (
            <TvSearchView
              trackGroups={trackGroups}
              projects={state.musicProjects}
              playlists={playlists}
              lyricsDocs={activeLyricsDocs}
              allTracks={state.musicTracks}
              currentTrackId={currentTrack?.id || null}
              isPlaying={isPlaying}
              onPlayTrack={(track, q) => handlePlayAndOptionallyStage(track, q, false)}
              onOpenProject={(id) => setOpenProjectId(id)}
              onOpenPlaylist={(id) => setOpenPlaylistId(id)}
              onOpenLyrics={(id) => setOpenLyricsId(id)}
              onFocusCover={setFocusedCoverUrl}
            />
          ) : activeTab === 'settings' ? (
            <TvSettingsConnectView
              overscanSafe={overscanSafe}
              onToggleOverscanSafe={toggleOverscanSafe}
              autoCinema={autoCinema}
              onToggleAutoCinema={toggleAutoCinema}
              wakeLockActive={wakeLockActive}
              onExitTvMode={onExitTvMode}
            />
          ) : (
            /* ===== HOME TAB (LIVING ROOM SHOWCASE) ===== */
            <div className="space-y-10 pb-10">
              {/* Hero Banner */}
              <section className="relative rounded-[2rem] border border-white/12 bg-gradient-to-br from-[#8C271E]/32 via-[#191111]/90 to-[#110d0d]/95 p-7 xl:p-9 overflow-hidden shadow-2xl">
                <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-7">
                  <div className="flex items-center gap-6 min-w-0">
                    {currentTrack ? (
                      <div className="h-28 w-28 xl:h-36 xl:w-36 rounded-3xl overflow-hidden shadow-2xl border border-white/15 shrink-0">
                        <TvTrackArtwork
                          track={currentTrack}
                          group={currentGroup}
                          projects={state.musicProjects}
                          iconSize={48}
                        />
                      </div>
                    ) : (
                      <div className="h-28 w-28 xl:h-32 xl:w-32 rounded-3xl bg-[#8C271E]/25 border border-[#E05A4E]/40 flex items-center justify-center shrink-0">
                        <KoraLogo size={64} />
                      </div>
                    )}

                    <div className="min-w-0 space-y-2">
                      <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-[#FFCCC6]">
                        {currentTrack ? (
                          <>
                            <TvEqualizer playing={isPlaying} size="sm" />
                            <span>{isPlaying ? 'En lecture' : 'Reprendre l’écoute'}</span>
                          </>
                        ) : (
                          <>
                            <Sparkles size={13} />
                            <span>Rodwav Studio Salon</span>
                          </>
                        )}
                      </span>
                      <h1 className="text-3xl xl:text-5xl font-extrabold tracking-tight text-white truncate">
                        {currentTrack
                          ? currentGroup?.baseTitle || currentTrack.manualGroupTitle || currentTrack.title
                          : featuredProject
                          ? featuredProject.title
                          : 'Bienvenue sur Rodwav TV'}
                      </h1>
                      <p className="text-base xl:text-lg text-zinc-300 truncate">
                        {currentTrack
                          ? `${currentTrack.artist || 'Rodwav'}${
                              currentTrack.feat ? ` ft. ${currentTrack.feat}` : ''
                            }`
                          : `${trackGroups.length} titres · ${state.musicProjects.length} projets prêts à écouter`}
                      </p>
                    </div>
                  </div>

                  {/* Hero Actions */}
                  <div
                    data-tv-row="home-hero-actions"
                    className="flex flex-wrap items-center gap-3 shrink-0"
                  >
                    {currentTrack ? (
                      <>
                        <button
                          type="button"
                          data-tv-focusable="true"
                          data-tv-autofocus="true"
                          data-tv-scale="pill"
                          onClick={togglePlay}
                          className="inline-flex items-center gap-2.5 rounded-2xl bg-[#8C271E] hover:bg-[#A63126] text-white px-7 py-4 text-base font-bold cursor-pointer shadow-lg shadow-[#8C271E]/40"
                        >
                          {isPlaying ? (
                            <>
                              <Pause size={20} className="fill-current" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play size={20} className="fill-current" />
                              <span>Reprendre</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          data-tv-focusable="true"
                          data-tv-scale="pill"
                          onClick={() => setActiveTab('playing')}
                          className="inline-flex items-center gap-2.5 rounded-2xl bg-white/[0.1] hover:bg-white/[0.16] border border-white/15 text-white px-6 py-4 text-base font-bold cursor-pointer"
                        >
                          <Sparkles size={18} className="text-[#F5A8A0]" />
                          <span>Plein écran &amp; Paroles</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        data-tv-focusable="true"
                        data-tv-autofocus="true"
                        data-tv-scale="pill"
                        disabled={allLatestTracks.length === 0}
                        onClick={() => {
                          void playShuffled(allLatestTracks);
                          setActiveTab('playing');
                        }}
                        className="inline-flex items-center gap-2.5 rounded-2xl bg-[#8C271E] hover:bg-[#A63126] text-white px-7 py-4 text-base font-bold cursor-pointer disabled:opacity-40 shadow-lg shadow-[#8C271E]/40"
                      >
                        <Shuffle size={20} />
                        <span>Lancer le mix aléatoire</span>
                      </button>
                    )}

                    {allLatestTracks.length > 1 && currentTrack && (
                      <button
                        type="button"
                        data-tv-focusable="true"
                        data-tv-scale="pill"
                        onClick={() => {
                          void playShuffled(allLatestTracks);
                          setActiveTab('playing');
                        }}
                        className="inline-flex items-center gap-2 rounded-2xl bg-white/[0.06] border border-white/12 text-zinc-200 px-5 py-4 text-base font-semibold cursor-pointer"
                      >
                        <Shuffle size={18} />
                        <span>Mix aléatoire</span>
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* Rail 1: Projets & Playlists */}
              {(state.musicProjects.length > 0 || playlists.length > 0) && (
                <TvRail
                  rowId="home-projects"
                  title="Projets & Playlists"
                  count={state.musicProjects.length + playlists.length}
                  actionLabel="Tout voir"
                  onAction={() => setActiveTab('projects')}
                >
                  {state.musicProjects.map((proj) => (
                    <TvProjectCard
                      key={proj.id}
                      project={proj}
                      allTracks={state.musicTracks}
                      trackCount={proj.trackIds.length}
                      isCurrentProject={Boolean(
                        currentTrack && proj.trackIds.includes(currentTrack.id)
                      )}
                      isPlaying={isPlaying}
                      onSelect={() => setOpenProjectId(proj.id)}
                      onFocusCover={setFocusedCoverUrl}
                    />
                  ))}
                  {playlists.map((pl) => (
                    <TvPlaylistCard
                      key={pl.id}
                      playlist={pl}
                      trackCount={pl.ownTrackIds.length}
                      onSelect={() => setOpenPlaylistId(pl.id)}
                      onFocusCover={setFocusedCoverUrl}
                    />
                  ))}
                </TvRail>
              )}

              {/* Rail 2: Favoris */}
              {favoriteGroups.length > 0 && (
                <TvRail
                  rowId="home-favorites"
                  title="Titres Favoris"
                  count={favoriteGroups.length}
                  actionLabel="Bibliothèque"
                  onAction={() => {
                    setLibraryFilter('favorites');
                    setActiveTab('library');
                  }}
                >
                  {favoriteGroups.slice(0, 14).map((grp) => (
                    <TvTrackCard
                      key={grp.groupKey}
                      group={grp}
                      projects={state.musicProjects}
                      isCurrent={Boolean(
                        currentTrack && grp.allTrackIds.includes(currentTrack.id)
                      )}
                      isPlaying={isPlaying}
                      onSelect={() =>
                        handlePlayAndOptionallyStage(
                          grp.latestTrack,
                          favoriteGroups.map((g) => g.latestTrack),
                          false
                        )
                      }
                      onFocusCover={setFocusedCoverUrl}
                    />
                  ))}
                </TvRail>
              )}

              {/* Rail 3: Derniers sons */}
              {trackGroups.length > 0 && (
                <TvRail
                  rowId="home-recent"
                  title="Derniers sons du Studio"
                  count={trackGroups.length}
                  actionLabel="Tout voir"
                  onAction={() => {
                    setLibraryFilter('all');
                    setActiveTab('library');
                  }}
                >
                  {trackGroups.slice(0, 16).map((grp) => (
                    <TvTrackCard
                      key={grp.groupKey}
                      group={grp}
                      projects={state.musicProjects}
                      isCurrent={Boolean(
                        currentTrack && grp.allTrackIds.includes(currentTrack.id)
                      )}
                      isPlaying={isPlaying}
                      onSelect={() =>
                        handlePlayAndOptionallyStage(grp.latestTrack, allLatestTracks, false)
                      }
                      onFocusCover={setFocusedCoverUrl}
                    />
                  ))}
                </TvRail>
              )}

              {/* Rail 4: Textes récents */}
              {activeLyricsDocs.length > 0 && (
                <TvRail
                  rowId="home-lyrics"
                  title="Paroles & Téléprompteur"
                  count={activeLyricsDocs.length}
                  actionLabel="Tous les textes"
                  onAction={() => setActiveTab('lyrics')}
                >
                  {activeLyricsDocs.slice(0, 10).map((doc) => {
                    const linked = doc.linkedTrackId
                      ? trackGroups.find((g) => g.allTrackIds.includes(doc.linkedTrackId!))
                      : null;
                    return (
                      <TvLyricsCard
                        key={doc.id}
                        doc={doc}
                        linkedTitle={linked?.baseTitle}
                        onSelect={() => setOpenLyricsId(doc.id)}
                      />
                    );
                  })}
                </TvRail>
              )}

              {/* Empty Library Helper */}
              {trackGroups.length === 0 &&
                state.musicProjects.length === 0 &&
                activeLyricsDocs.length === 0 && (
                  <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-14 text-center space-y-4">
                    <Star size={44} className="mx-auto text-[#F5A8A0]" />
                    <h2 className="text-2xl font-bold text-white">Ton studio TV est prêt</h2>
                    <p className="text-base text-zinc-400 max-w-xl mx-auto">
                      Connecte ton dossier Google Drive depuis ton téléphone ou PC, ou lance une
                      synchronisation dans l’onglet TV &amp; Connect.
                    </p>
                  </div>
                )}
            </div>
          )}
        </main>

        {/* PERSISTENT BOTTOM NOW-PLAYING DOCK (visible whenever not on full Lecture stage) */}
        {currentTrack && (activeTab !== 'playing' || openProject || openPlaylist || openLyricsDoc) && (
          <div
            data-tv-row="tv-bottom-dock"
            className="absolute bottom-5 inset-x-8 xl:inset-x-12 z-30 rounded-2xl border border-white/15 bg-[#150f0f]/92 backdrop-blur-2xl shadow-2xl px-4 py-3 flex items-center justify-between gap-4"
          >
            {/* Top hairline progress */}
            <div className="absolute top-0 inset-x-4 h-[2.5px] rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#8C271E] to-[#FF8A7D]"
                style={{ width: `${dockPct}%` }}
              />
            </div>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={() => navigateTab('playing')}
              className="flex items-center gap-3.5 min-w-0 flex-1 text-left rounded-xl p-1 cursor-pointer"
            >
              <div className="h-12 w-12 rounded-xl overflow-hidden shrink-0 bg-zinc-900">
                <TvTrackArtwork
                  track={currentTrack}
                  group={currentGroup}
                  projects={state.musicProjects}
                  iconSize={20}
                />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-white truncate">
                  {currentGroup?.baseTitle || currentTrack.manualGroupTitle || currentTrack.title}
                </p>
                <p className="text-xs text-zinc-400 truncate flex items-center gap-2">
                  <span>{currentTrack.artist || 'Rodwav'}</span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    {formatTvDuration(dockLiveSec)} / {formatTvDuration(effectiveDockDuration)}
                  </span>
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-tv-focusable="true"
                data-tv-scale="pill"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Lecture'}
                className="h-11 w-11 rounded-full bg-[#8C271E] text-white flex items-center justify-center cursor-pointer"
              >
                {isLoadingTrack ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : isPlaying ? (
                  <Pause size={18} className="fill-current" />
                ) : (
                  <Play size={18} className="fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                data-tv-scale="pill"
                onClick={playNext}
                aria-label="Piste suivante"
                className="h-11 w-11 rounded-full bg-white/[0.08] border border-white/12 text-white flex items-center justify-center cursor-pointer"
              >
                <SkipForward size={18} className="fill-current" />
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                data-tv-scale="pill"
                onClick={() => navigateTab('playing')}
                className="h-11 px-4 rounded-xl bg-white/[0.08] border border-white/12 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles size={15} className="text-[#F5A8A0]" />
                <span>Plein écran</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Toast Overlay */}
      {toast && (
        <div
          onClick={dismissToast}
          className="fixed top-6 left-1/2 -translate-x-1/2 z-[70] rounded-2xl border border-white/15 bg-[#1b1414]/95 backdrop-blur-xl px-6 py-3 text-sm font-semibold text-white shadow-2xl cursor-pointer"
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
export default TvApp;
