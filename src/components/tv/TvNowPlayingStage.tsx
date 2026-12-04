import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  FileText,
  Layers,
  ListMusic,
  Loader2,
  Maximize2,
  Monitor,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Smartphone,
  Sparkles,
  Star,
  Tablet,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { groupMusicTracks, parseTrackVersion } from '../../lib/musicVersioning';
import {
  findLinkedLyricsForTrack,
  findLinkedProjectForTrack,
  resolveEffectiveTrackCover,
} from '../../lib/trackCover';
import { getMediaObjectUrl } from '../../lib/mediaDb';
import { computeFourBarGrid } from '../../lib/audioAnalyzer';
import { parseLyricLines } from '../music/LyricLinesEditor';
import { getGradientClass } from '../music/MiniAudioPlayer';
import { formatTvDuration, TvEqualizer, TvTrackArtwork } from './TvMediaCard';
import { focusFirstTvElement } from '../../lib/tvNavigation';

interface TvNowPlayingStageProps {
  cinemaMode: boolean;
  onToggleCinemaMode: () => void;
  onOpenLyricsFull: (docId: string) => void;
  onOpenProject: (projectId: string) => void;
}

export function TvNowPlayingStage({
  cinemaMode,
  onToggleCinemaMode,
  onOpenLyricsFull,
  onOpenProject,
}: TvNowPlayingStageProps) {
  const { state, setTrackGroupFavorite } = useApp();
  const {
    currentTrack,
    queue,
    isPlaying,
    isLoadingTrack,
    currentTime,
    duration,
    repeatMode,
    shuffle,
    hasNext,
    hasPrev,
    volume,
    muted,
    getLiveTime,
    playTrack,
    playNext,
    playPrev,
    togglePlay,
    seek,
    setVolume,
    toggleMute,
    cycleRepeatMode,
    toggleShuffle,
    localDevice,
    remoteDevice,
    isRemotePlayback,
    transferToThisDevice,
  } = useAudioPlayer();

  const [sideTab, setSideTab] = useState<'lyrics' | 'queue' | 'versions'>('lyrics');
  const [liveSec, setLiveSec] = useState(currentTime);
  const [blobCoverUrl, setBlobCoverUrl] = useState<string | null>(null);
  const blockRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const lastScrolledIdxRef = useRef(-1);

  const allGroups = useMemo(() => groupMusicTracks(state.musicTracks), [state.musicTracks]);

  const currentGroup = useMemo(() => {
    if (!currentTrack) return null;
    return allGroups.find((g) => g.allTrackIds.includes(currentTrack.id)) || null;
  }, [currentTrack?.id, allGroups]);

  const siblingTracks = useMemo(
    () =>
      currentGroup
        ? [...currentGroup.versions.map((v) => v.track), ...currentGroup.prodTracks.map((p) => p.track)]
        : undefined,
    [currentGroup]
  );

  const linkedProject = useMemo(
    () =>
      currentTrack
        ? findLinkedProjectForTrack(currentTrack, state.musicProjects, siblingTracks)
        : null,
    [currentTrack, state.musicProjects, siblingTracks]
  );

  const linkedLyrics = useMemo(
    () =>
      currentTrack
        ? findLinkedLyricsForTrack(
            currentTrack,
            state.lyricsDocs,
            currentGroup?.allTrackIds,
            siblingTracks
          )
        : null,
    [currentTrack, state.lyricsDocs, currentGroup?.allTrackIds, siblingTracks]
  );

  // If no lyrics exist for this track, default side panel to queue automatically
  useEffect(() => {
    if (!linkedLyrics && sideTab === 'lyrics') {
      setSideTab('queue');
    } else if (linkedLyrics && sideTab === 'queue' && queue.length <= 1) {
      setSideTab('lyrics');
    }
  }, [currentTrack?.id, linkedLyrics?.id]);

  // Smooth live timer for scrubber & synced lyrics
  useEffect(() => {
    setLiveSec(getLiveTime());
    if (!isPlaying) return;
    const id = window.setInterval(() => setLiveSec(getLiveTime()), 140);
    return () => window.clearInterval(id);
  }, [isPlaying, getLiveTime, currentTime, currentTrack?.id]);

  const effectiveCover = useMemo(
    () =>
      currentTrack
        ? resolveEffectiveTrackCover(
            currentTrack,
            state.musicProjects,
            currentGroup?.groupKey,
            siblingTracks
          )
        : null,
    [currentTrack, state.musicProjects, currentGroup?.groupKey, siblingTracks]
  );

  useEffect(() => {
    let alive = true;
    if (effectiveCover && !effectiveCover.coverDataUrl && effectiveCover.coverMediaId) {
      void getMediaObjectUrl(effectiveCover.coverMediaId).then((url) => {
        if (alive) setBlobCoverUrl(url);
      });
    } else {
      setBlobCoverUrl(null);
    }
    return () => {
      alive = false;
    };
  }, [effectiveCover?.coverDataUrl, effectiveCover?.coverMediaId]);

  const coverUrl =
    effectiveCover?.coverDataUrl || blobCoverUrl || effectiveCover?.cloudCoverUrl || null;
  const gradCls = getGradientClass(
    effectiveCover?.gradientId || currentTrack?.coverGradient || linkedProject?.coverGradient
  );

  const parsedCurrent = useMemo(
    () => (currentTrack ? parseTrackVersion(currentTrack) : null),
    [currentTrack]
  );

  const displayTitle =
    currentGroup?.baseTitle ||
    currentTrack?.manualGroupTitle ||
    parsedCurrent?.baseTitle ||
    currentTrack?.title ||
    'Aucune lecture en cours';

  const syncedBlocks = useMemo(() => {
    if (!linkedLyrics?.barBlocks || linkedLyrics.barBlocks.length === 0 || !currentTrack) {
      return null;
    }
    const refTrack = currentGroup?.prodTrack || currentTrack;
    const bpm = refTrack.bpm || currentTrack.bpm;
    const dur = refTrack.durationSec || currentTrack.durationSec || duration;
    if (!bpm || !dur) return null;
    const grid = computeFourBarGrid(dur, bpm, refTrack.barOffsetSec ?? currentTrack.barOffsetSec ?? 0);
    const byIdx = new Map(linkedLyrics.barBlocks.map((b) => [b.index, b]));
    const items = grid
      .map((g) => {
        const blk = byIdx.get(g.index);
        if (!blk || (blk.status === 'empty' && !blk.text.trim())) return null;
        return {
          ...g,
          sectionLabel: blk.sectionLabel || g.suggestedSection,
          lines: blk.text.trim() ? parseLyricLines(blk.text) : [],
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    return items.length > 0 ? items : null;
  }, [linkedLyrics?.barBlocks, currentTrack, currentGroup?.prodTrack, duration]);

  const plainLines = useMemo(
    () => (linkedLyrics?.content ? parseLyricLines(linkedLyrics.content) : []),
    [linkedLyrics?.content]
  );

  const activeBlockIdx = useMemo(() => {
    if (!syncedBlocks) return -1;
    const hit = syncedBlocks.find((b) => liveSec >= b.startSec - 0.12 && liveSec < b.endSec);
    return hit ? hit.index : -1;
  }, [syncedBlocks, liveSec]);

  useEffect(() => {
    if (!isPlaying || activeBlockIdx < 0) return;
    if (activeBlockIdx === lastScrolledIdxRef.current) return;
    lastScrolledIdxRef.current = activeBlockIdx;
    blockRefs.current.get(activeBlockIdx)?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [activeBlockIdx, isPlaying]);

  useEffect(() => {
    if (!cinemaMode) {
      const id = window.setTimeout(() => focusFirstTvElement(), 80);
      return () => window.clearTimeout(id);
    }
  }, [cinemaMode]);

  const effectiveDuration = duration || currentTrack?.durationSec || 0;
  const pct = effectiveDuration > 0 ? Math.min(100, Math.max(0, (liveSec / effectiveDuration) * 100)) : 0;

  const allVersionsForTrack = useMemo(() => {
    if (!currentGroup) return [];
    return [...currentGroup.versions, ...currentGroup.prodTracks];
  }, [currentGroup]);

  if (!currentTrack) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center gap-6 px-10">
        <div className="h-28 w-28 rounded-3xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-500">
          <Disc3 size={52} />
        </div>
        <div className="space-y-2 max-w-lg">
          <h2 className="text-3xl font-bold text-white">Prêt pour l’écoute sur TV</h2>
          <p className="text-lg text-zinc-400">
            Lance un morceau depuis l’Accueil, tes Projets, ou prends le contrôle depuis ton
            téléphone avec Rowav Connect.
          </p>
        </div>
      </div>
    );
  }

  // ===== CINEMA AMBIENT / SCREENSAVER MODE =====
  if (cinemaMode) {
    const activeBlock = syncedBlocks?.find((b) => b.index === activeBlockIdx) || null;
    const nextBlock =
      syncedBlocks && activeBlock
        ? syncedBlocks[syncedBlocks.findIndex((b) => b.index === activeBlockIdx) + 1] || null
        : null;

    return (
      <div
        onClick={onToggleCinemaMode}
        className="fixed inset-0 z-50 bg-[#070505] text-white flex flex-col justify-between p-12 xl:p-16 overflow-hidden cursor-pointer select-none"
      >
        {/* Dynamic Cinema Ambient Glow */}
        {coverUrl ? (
          <img
            src={coverUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover scale-125 blur-[90px] opacity-35 transition-all duration-1000"
          />
        ) : (
          <div className={`absolute inset-0 bg-gradient-to-br ${gradCls} opacity-30`} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#070505] via-[#070505]/60 to-[#070505]/70" />

        {/* Top subtle status */}
        <div className="relative z-10 flex items-center justify-between text-zinc-300/80">
          <div className="flex items-center gap-3 text-sm font-semibold tracking-wide uppercase">
            <TvEqualizer playing={isPlaying} size="sm" />
            <span>Rodwav TV · Mode Cinéma</span>
          </div>
          <span className="text-xs font-mono text-zinc-400">
            Appuie sur n’importe quelle touche pour afficher les contrôles
          </span>
        </div>

        {/* Centerpiece: Giant Cover + Live Lyrics */}
        <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center my-8">
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start gap-6">
            <div className="w-[320px] xl:w-[400px] aspect-square rounded-[2rem] overflow-hidden shadow-[0_32px_90px_rgba(0,0,0,0.85)] border border-white/15">
              {coverUrl ? (
                <img src={coverUrl} alt={displayTitle} className="h-full w-full object-cover" />
              ) : (
                <div className={`h-full w-full bg-gradient-to-br ${gradCls} flex items-center justify-center`}>
                  <Disc3 size={96} className="text-white/75" />
                </div>
              )}
            </div>
            <div className="space-y-1.5 text-center lg:text-left">
              <h1 className="text-4xl xl:text-5xl font-bold tracking-tight text-white">
                {displayTitle}
              </h1>
              <p className="text-xl text-zinc-300">
                {currentTrack.artist || 'Rodwav'}
                {currentTrack.feat ? ` ft. ${currentTrack.feat}` : ''}
                {linkedProject ? ` · ${linkedProject.title}` : ''}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            {activeBlock ? (
              <>
                {activeBlock.sectionLabel && (
                  <span className="inline-flex w-fit rounded-full bg-[#8C271E]/35 border border-[#E05A4E]/40 px-4 py-1 text-xs font-bold uppercase tracking-widest text-[#FFCCC6]">
                    {activeBlock.sectionLabel}
                  </span>
                )}
                <div className="space-y-3">
                  {activeBlock.lines.map((line, i) => (
                    <p
                      key={i}
                      className="text-3xl xl:text-4xl font-bold leading-snug text-white drop-shadow-sm"
                    >
                      {line.text || '\u00A0'}
                    </p>
                  ))}
                </div>
                {nextBlock && (
                  <div className="pt-4 opacity-40 space-y-1.5">
                    {nextBlock.lines.slice(0, 2).map((line, i) => (
                      <p key={i} className="text-xl xl:text-2xl font-medium text-zinc-300">
                        {line.text}
                      </p>
                    ))}
                  </div>
                )}
              </>
            ) : plainLines.length > 0 ? (
              <div className="space-y-3 max-h-[55vh] overflow-hidden">
                {plainLines
                  .filter((l) => l.text.trim())
                  .slice(0, 8)
                  .map((l, i) => (
                    <p key={i} className="text-2xl xl:text-3xl font-semibold text-white/90 leading-snug">
                      {l.text}
                    </p>
                  ))}
              </div>
            ) : (
              <div className="space-y-3 opacity-80">
                <p className="text-xs font-mono uppercase tracking-[0.25em] text-[#F5A8A0]">
                  À suivre
                </p>
                {queue.slice(Math.max(0, queue.findIndex((t) => t.id === currentTrack.id) + 1), Math.max(0, queue.findIndex((t) => t.id === currentTrack.id) + 5)).map((nxt) => (
                  <p key={nxt.id} className="text-2xl font-semibold text-zinc-300 truncate">
                    {nxt.manualGroupTitle || nxt.title}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom minimal progress line */}
        <div className="relative z-10 space-y-2">
          <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#8C271E] to-[#F06B5E] rounded-full transition-all duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-mono text-sm text-zinc-400 tabular-nums">
            <span>{formatTvDuration(liveSec)}</span>
            <span>{formatTvDuration(effectiveDuration)}</span>
          </div>
        </div>
      </div>
    );
  }

  // ===== STANDARD FULL-SCREEN TV NOW PLAYING STAGE =====
  const isFav = Boolean(currentGroup?.isFavorite ?? currentTrack.isFavorite);
  const currentIdxInQueue = queue.findIndex((t) => t.id === currentTrack.id);

  return (
    <div className="h-full grid grid-cols-1 xl:grid-cols-12 gap-8 items-stretch overflow-hidden">
      {/* LEFT STAGE: Artwork + Metadata + Scrubber + Transport */}
      <div className="xl:col-span-7 flex flex-col justify-between gap-6 min-h-0">
        {/* Top Metadata + Artwork Hero */}
        <div className="flex flex-col sm:flex-row items-center sm:items-end gap-7 min-w-0">
          <div className="relative shrink-0 w-[230px] h-[230px] xl:w-[290px] xl:h-[290px] rounded-[2rem] overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.75)] border border-white/15 bg-zinc-900">
            {coverUrl ? (
              <img src={coverUrl} alt={displayTitle} className="h-full w-full object-cover" />
            ) : (
              <div className={`h-full w-full bg-gradient-to-br ${gradCls} flex items-center justify-center`}>
                <Disc3 size={76} className="text-white/80" />
              </div>
            )}
            {isLoadingTrack && (
              <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex items-center justify-center">
                <Loader2 size={40} className="text-white animate-spin" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left">
            {/* Rowav Connect badge */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              {isRemotePlayback && remoteDevice ? (
                <button
                  type="button"
                  data-tv-focusable="true"
                  data-tv-scale="pill"
                  onClick={() => void transferToThisDevice()}
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3.5 py-1.5 text-xs font-bold text-emerald-200 cursor-pointer"
                >
                  {remoteDevice.type === 'mobile' ? (
                    <Smartphone size={14} />
                  ) : remoteDevice.type === 'tablet' ? (
                    <Tablet size={14} />
                  ) : remoteDevice.type === 'tv' ? (
                    <Tv size={14} />
                  ) : (
                    <Monitor size={14} />
                  )}
                  <span>Sur {remoteDevice.name} · Jouer sur cette TV</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] border border-white/12 px-3.5 py-1 text-xs font-semibold text-zinc-200">
                  <Tv size={13} className="text-[#F5A8A0]" />
                  <span>{localDevice.name}</span>
                </span>
              )}

              {linkedProject && (
                <button
                  type="button"
                  data-tv-focusable="true"
                  data-tv-scale="pill"
                  onClick={() => onOpenProject(linkedProject.id)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#8C271E]/30 border border-[#E05A4E]/40 px-3.5 py-1 text-xs font-semibold text-[#FFCCC6] cursor-pointer"
                >
                  <Disc3 size={13} />
                  <span className="truncate max-w-[200px]">{linkedProject.title}</span>
                </button>
              )}
            </div>

            <h1 className="text-3xl xl:text-5xl font-extrabold tracking-tight text-white leading-tight line-clamp-2">
              {displayTitle}
            </h1>

            <p className="text-xl text-zinc-300 truncate">
              {currentTrack.artist || 'Rodwav'}
              {currentTrack.feat ? ` ft. ${currentTrack.feat}` : ''}
            </p>

            {/* Studio Specs Pills */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              {parsedCurrent?.versionLabel && parsedCurrent.versionLabel !== 'Original' && (
                <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-mono font-bold text-white">
                  {parsedCurrent.versionLabel}
                </span>
              )}
              {currentTrack.bpm && (
                <span className="rounded-lg bg-white/[0.07] border border-white/10 px-2.5 py-1 text-xs font-mono text-zinc-300">
                  {Math.round(currentTrack.bpm)} BPM
                </span>
              )}
              {currentTrack.musicalKey && (
                <span className="rounded-lg bg-white/[0.07] border border-white/10 px-2.5 py-1 text-xs font-mono text-zinc-300">
                  {currentTrack.musicalKey}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Interactive TV Seekbar (Focus + Left/Right ±10s OR click) */}
        <div className="space-y-2.5">
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-seekbar="true"
            aria-label="Barre de progression (flèches gauche/droite pour avancer ou reculer de 10 secondes)"
            onClick={(e) => {
              if (!effectiveDuration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              seek(ratio * effectiveDuration);
            }}
            className="w-full rounded-2xl p-3 bg-white/[0.04] border border-white/10 cursor-pointer block text-left"
          >
            <div className="h-3 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#8C271E] via-[#C83B2E] to-[#FF8A7D]"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between mt-2 font-mono text-sm text-zinc-300 tabular-nums">
              <span>{formatTvDuration(liveSec)}</span>
              <span className="text-[11px] font-sans text-zinc-500">
                ← / → : ±10s
              </span>
              <span>{formatTvDuration(effectiveDuration)}</span>
            </div>
          </button>
        </div>

        {/* Big Transport Controls */}
        <div
          data-tv-row="stage-transport"
          className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white/[0.05] border border-white/10 px-5 py-4"
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={toggleShuffle}
              title="Lecture aléatoire"
              className={`h-13 w-13 rounded-2xl flex items-center justify-center cursor-pointer border ${
                shuffle
                  ? 'bg-[#8C271E]/35 border-[#E05A4E]/60 text-[#FFCCC6]'
                  : 'bg-white/[0.06] border-white/10 text-zinc-300'
              }`}
            >
              <Shuffle size={22} />
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              disabled={!hasPrev}
              onClick={playPrev}
              title="Piste précédente"
              className="h-14 w-14 rounded-2xl bg-white/[0.08] border border-white/12 text-white flex items-center justify-center cursor-pointer disabled:opacity-35"
            >
              <SkipBack size={26} className="fill-current" />
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-autofocus="true"
              data-tv-scale="pill"
              onClick={togglePlay}
              title={isPlaying ? 'Pause' : 'Lecture'}
              className="h-18 w-18 rounded-full bg-[#8C271E] hover:bg-[#A63126] text-white shadow-xl shadow-[#8C271E]/40 flex items-center justify-center cursor-pointer"
            >
              {isLoadingTrack ? (
                <Loader2 size={30} className="animate-spin" />
              ) : isPlaying ? (
                <Pause size={32} className="fill-current" />
              ) : (
                <Play size={32} className="fill-current ml-1" />
              )}
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              disabled={!hasNext}
              onClick={playNext}
              title="Piste suivante"
              className="h-14 w-14 rounded-2xl bg-white/[0.08] border border-white/12 text-white flex items-center justify-center cursor-pointer disabled:opacity-35"
            >
              <SkipForward size={26} className="fill-current" />
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={cycleRepeatMode}
              title="Répétition"
              className={`h-13 w-13 rounded-2xl flex items-center justify-center cursor-pointer border ${
                repeatMode !== 'off'
                  ? 'bg-[#8C271E]/35 border-[#E05A4E]/60 text-[#FFCCC6]'
                  : 'bg-white/[0.06] border-white/10 text-zinc-300'
              }`}
            >
              {repeatMode === 'one' ? <Repeat1 size={22} /> : <Repeat size={22} />}
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={() => {
                const ids = currentGroup ? currentGroup.allTrackIds : [currentTrack.id];
                setTrackGroupFavorite(ids, !isFav);
              }}
              title="Favori"
              className={`h-12 w-12 rounded-2xl border flex items-center justify-center cursor-pointer ${
                isFav
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-white/[0.06] border-white/10 text-zinc-300'
              }`}
            >
              <Star size={20} className={isFav ? 'fill-amber-300' : ''} />
            </button>

            {/* Volume Controls */}
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={() => setVolume(volume - 0.15)}
              title="Baisser le volume"
              className="h-12 px-3 rounded-2xl bg-white/[0.06] border border-white/10 text-zinc-200 font-mono text-base font-bold cursor-pointer"
            >
              −
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={toggleMute}
              title={muted ? 'Activer le son' : 'Couper le son'}
              className="h-12 px-3.5 rounded-2xl bg-white/[0.06] border border-white/10 text-zinc-200 flex items-center gap-1.5 font-mono text-xs cursor-pointer"
            >
              {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
              <span>{muted ? '0%' : `${Math.round(volume * 100)}%`}</span>
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={() => setVolume(volume + 0.15)}
              title="Monter le volume"
              className="h-12 px-3 rounded-2xl bg-white/[0.06] border border-white/10 text-zinc-200 font-mono text-base font-bold cursor-pointer"
            >
              +
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={onToggleCinemaMode}
              title="Mode Cinéma plein écran"
              className="h-12 px-4 rounded-2xl bg-white/[0.08] border border-white/12 text-white inline-flex items-center gap-2 text-sm font-semibold cursor-pointer"
            >
              <Sparkles size={17} className="text-[#F5A8A0]" />
              <span>Cinéma</span>
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT STAGE: Synced Lyrics / Queue / Versions Panel */}
      <div className="xl:col-span-5 rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur-md flex flex-col min-h-[340px] max-h-full overflow-hidden">
        {/* Panel Switcher Tabs */}
        <div
          data-tv-row="stage-side-tabs"
          className="p-3 border-b border-white/10 flex items-center gap-2 shrink-0"
        >
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={() => setSideTab('lyrics')}
            className={`flex-1 rounded-xl py-2.5 px-3 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer ${
              sideTab === 'lyrics'
                ? 'bg-[#8C271E] text-white'
                : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1]'
            }`}
          >
            <FileText size={16} />
            <span>Paroles</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={() => setSideTab('queue')}
            className={`flex-1 rounded-xl py-2.5 px-3 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer ${
              sideTab === 'queue'
                ? 'bg-[#8C271E] text-white'
                : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1]'
            }`}
          >
            <ListMusic size={16} />
            <span>À suivre ({queue.length})</span>
          </button>

          {allVersionsForTrack.length > 1 && (
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={() => setSideTab('versions')}
              className={`rounded-xl py-2.5 px-3 text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                sideTab === 'versions'
                  ? 'bg-[#8C271E] text-white'
                  : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1]'
              }`}
            >
              <Layers size={16} />
              <span>{allVersionsForTrack.length}v</span>
            </button>
          )}
        </div>

        {/* Panel Body */}
        <div className="flex-1 overflow-y-auto tv-rail-scroll p-4 space-y-3">
          {sideTab === 'lyrics' && (
            <>
              {linkedLyrics ? (
                <>
                  <div className="flex items-center justify-between gap-2 pb-1">
                    <span className="text-xs font-mono uppercase tracking-wider text-zinc-400 truncate">
                      {linkedLyrics.title}
                    </span>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      data-tv-scale="pill"
                      onClick={() => onOpenLyricsFull(linkedLyrics.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.08] px-3 py-1 text-xs font-semibold text-zinc-200 cursor-pointer shrink-0"
                    >
                      <Maximize2 size={13} />
                      <span>Téléprompteur</span>
                    </button>
                  </div>

                  {syncedBlocks ? (
                    <div className="space-y-3 pb-8">
                      {syncedBlocks.map((blk) => {
                        const isActive = blk.index === activeBlockIdx;
                        return (
                          <button
                            key={blk.index}
                            ref={(el) => {
                              if (el) blockRefs.current.set(blk.index, el);
                              else blockRefs.current.delete(blk.index);
                            }}
                            type="button"
                            data-tv-focusable="true"
                            data-tv-scale="pill"
                            onClick={() => seek(blk.startSec)}
                            className={`w-full rounded-2xl p-4 text-left border cursor-pointer transition-all ${
                              isActive
                                ? 'bg-[#8C271E]/32 border-[#E05A4E]/70 text-white'
                                : 'bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider mb-1.5 opacity-80">
                              <span>{blk.sectionLabel || `Mesures ${blk.startBar}–${blk.endBar}`}</span>
                              <span>{formatTvDuration(blk.startSec)}</span>
                            </div>
                            <div className="space-y-1">
                              {blk.lines.map((line, i) => (
                                <p
                                  key={i}
                                  className={`${
                                    isActive ? 'text-xl font-bold text-white' : 'text-base font-medium'
                                  } leading-snug`}
                                >
                                  {line.text || '\u00A0'}
                                </p>
                              ))}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2.5 pb-8 px-1">
                      {plainLines.map((line, i) => (
                        <p
                          key={i}
                          className={`text-lg leading-relaxed ${
                            line.text.trim().startsWith('[')
                              ? 'text-xs font-mono uppercase tracking-widest text-[#F5A8A0] pt-3'
                              : line.fix
                              ? 'text-amber-300 font-medium'
                              : 'text-zinc-100'
                          }`}
                        >
                          {line.text || '\u00A0'}
                        </p>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4 gap-3 text-zinc-400">
                  <FileText size={36} className="text-zinc-600" />
                  <p className="text-base font-semibold text-zinc-300">
                    Aucune parole liée à ce titre
                  </p>
                  <p className="text-sm text-zinc-500">
                    Associe un texte depuis ton Studio ou consulte la file d’attente.
                  </p>
                </div>
              )}
            </>
          )}

          {sideTab === 'queue' && (
            <div className="space-y-2 pb-6">
              {queue.slice(Math.max(0, currentIdxInQueue), Math.max(0, currentIdxInQueue) + 30).map((trk, idx) => {
                const isCur = trk.id === currentTrack.id;
                const grp = allGroups.find((g) => g.allTrackIds.includes(trk.id)) || null;
                return (
                  <button
                    key={`${trk.id}-${idx}`}
                    type="button"
                    data-tv-focusable="true"
                    data-tv-scale="pill"
                    onClick={() => void playTrack(trk, 0, queue)}
                    className={`w-full rounded-2xl p-2.5 flex items-center gap-3 text-left border cursor-pointer ${
                      isCur
                        ? 'bg-[#8C271E]/30 border-[#E05A4E]/60'
                        : 'bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="h-11 w-11 rounded-xl overflow-hidden shrink-0">
                      <TvTrackArtwork track={trk} group={grp} projects={state.musicProjects} iconSize={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-bold truncate ${isCur ? 'text-[#FFCCC6]' : 'text-white'}`}>
                        {grp?.baseTitle || trk.manualGroupTitle || trk.title}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">
                        {trk.artist || 'Rodwav'}
                      </p>
                    </div>
                    {isCur ? (
                      <span className="text-[#F5A8A0] pr-1">
                        <TvEqualizer playing={isPlaying} size="sm" />
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-zinc-500 pr-1">
                        {formatTvDuration(trk.durationSec)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {sideTab === 'versions' && (
            <div className="space-y-2 pb-6">
              {allVersionsForTrack.map((v) => {
                const isCur = v.track.id === currentTrack.id;
                return (
                  <button
                    key={v.track.id}
                    type="button"
                    data-tv-focusable="true"
                    data-tv-scale="pill"
                    onClick={() => void playTrack(v.track, 0, queue)}
                    className={`w-full rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left border cursor-pointer ${
                      isCur
                        ? 'bg-[#8C271E]/30 border-[#E05A4E]/60 text-white'
                        : 'bg-white/[0.04] border-white/[0.08] text-zinc-200 hover:bg-white/[0.09]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-base truncate">{v.versionLabel}</span>
                        {v.parsed.isProd && (
                          <span className="rounded-md bg-amber-500/20 text-amber-300 px-2 py-0.5 text-[11px] font-bold">
                            PROD
                          </span>
                        )}
                        {v.isLatest && (
                          <span className="rounded-md bg-emerald-500/20 text-emerald-300 px-2 py-0.5 text-[11px] font-bold">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {v.track.sourceFilename || v.track.title}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-zinc-400 shrink-0">
                      {formatTvDuration(v.track.durationSec)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
