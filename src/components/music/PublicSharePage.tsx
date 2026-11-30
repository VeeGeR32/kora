import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Disc3,
  Loader2,
  Lock,
  MessageSquare,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Send,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import {
  fetchPublicShare,
  postPublicShareComment,
  PublicShareLockedError,
  type PublicShareComment,
  type PublicSharePayload,
  type PublicSharedTrack,
} from '../../lib/publicShare';
import { triggerHapticTick } from '../../lib/haptics';
import { getGradientClass } from './MiniAudioPlayer';
import { PublicShareSkeleton } from '../ui/Skeleton';
import { ProjectCoverArtwork } from './ProjectCoverArtwork';
import { KoraLogo } from '../ui/KoraLogo';

interface PublicSharePageProps {
  token: string;
}

function fmt(sec: number): string {
  if (!sec || !isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function fmtTotal(sec: number): string {
  if (!sec || !isFinite(sec)) return '';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function fmtKindLabel(kind?: string): string {
  switch ((kind || '').toLowerCase()) {
    case 'single':
      return 'Single';
    case 'ep':
      return 'EP';
    case 'mixtape':
      return 'Mixtape';
    case 'album':
      return 'Album';
    default:
      return 'Projet';
  }
}

export function PublicSharePage({ token }: PublicSharePageProps) {
  const [data, setData] = useState<PublicSharePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lockedMeta, setLockedMeta] = useState<{
    title: string;
    artist: string;
    kind: 'track' | 'project';
    message: string;
  } | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [unlockedPasscode, setUnlockedPasscode] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const [comments, setComments] = useState<PublicShareComment[]>([]);
  const [commentAuthor, setCommentAuthor] = useState(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem('rowav_share_author') || '' : ''
  );
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [showCommentsPanel, setShowCommentsPanel] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [duration, setDuration] = useState(0);
  const [loop, setLoop] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);

  // 60fps direct GPU DOM refs for linear progress bar
  const progressFillRef = useRef<HTMLDivElement>(null);
  const progressThumbRef = useRef<HTMLDivElement>(null);
  const timeCurrentRef = useRef<HTMLSpanElement>(null);
  const timeTotalRef = useRef<HTMLSpanElement>(null);
  const commentPosRef = useRef<HTMLSpanElement>(null);

  const scrubbingRef = useRef(false);
  const scrubTimeRef = useRef(0);
  const dragRef = useRef<{ pointerId: number } | null>(null);

  const loopRef = useRef(loop);
  loopRef.current = loop;

  const loadShare = useCallback(
    async (passcode?: string) => {
      if (passcode) setUnlocking(true);
      else setLoading(true);
      setError(null);
      try {
        const payload = await fetchPublicShare(token, passcode);
        setData(payload);
        setComments(payload.comments || []);
        setLockedMeta(null);
        if (passcode) setUnlockedPasscode(passcode);
        document.title =
          payload.kind === 'project' && payload.project
            ? `${payload.project.title} · ${payload.artist}`
            : payload.tracks[0]
            ? `${payload.tracks[0].title} · ${payload.artist}`
            : 'Rodwav';
      } catch (err) {
        if (err instanceof PublicShareLockedError) {
          setLockedMeta({
            title: err.title,
            artist: err.artist,
            kind: err.kind,
            message: err.message,
          });
        } else {
          setError((err as Error).message || 'Lien invalide.');
        }
      } finally {
        setLoading(false);
        setUnlocking(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void loadShare();
  }, [loadShare]);

  const tracks = data?.tracks || [];
  const activeTrack: PublicSharedTrack | null = tracks[activeIdx] || null;
  const effectiveDuration = duration || activeTrack?.durationSec || 0;

  const getLiveTime = useCallback(() => {
    const a = audioRef.current;
    return a && isFinite(a.currentTime) ? a.currentTime : 0;
  }, []);

  const applyVisualFrame = useCallback((t: number, dur: number) => {
    const r = dur > 0 ? Math.min(1, Math.max(0, t / dur)) : 0;
    const pct = r * 100;
    if (progressFillRef.current) {
      progressFillRef.current.style.transform = `scaleX(${r.toFixed(5)})`;
    }
    if (progressThumbRef.current) {
      progressThumbRef.current.style.left = `${pct.toFixed(3)}%`;
    }

    const curLabel = fmt(t);
    const totalLabel = dur > 0 ? fmt(dur) : '—';
    if (timeCurrentRef.current && timeCurrentRef.current.textContent !== curLabel) {
      timeCurrentRef.current.textContent = curLabel;
    }
    if (timeTotalRef.current && timeTotalRef.current.textContent !== totalLabel) {
      timeTotalRef.current.textContent = totalLabel;
    }
    if (commentPosRef.current && commentPosRef.current.textContent !== curLabel) {
      commentPosRef.current.textContent = curLabel;
    }
  }, []);

  const playAtIndex = useCallback(
    async (idx: number, startSec = 0) => {
      const target = tracks[idx];
      const audio = audioRef.current;
      if (!target || !target.audioUrl || !audio) return;

      const changing = idx !== activeIdx || !audio.src || !audio.src.includes(target.id);
      setActiveIdx(idx);
      if (changing) {
        setIsBuffering(true);
        setDuration(target.durationSec || 0);
        audio.src = target.audioUrl;
        audio.currentTime = startSec;
        applyVisualFrame(startSec, target.durationSec || 0);
      } else if (startSec > 0) {
        audio.currentTime = startSec;
        applyVisualFrame(startSec, effectiveDuration);
      }
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      } finally {
        setIsBuffering(false);
      }
    },
    [tracks, activeIdx, effectiveDuration, applyVisualFrame]
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeTrack?.audioUrl) return;
    if (!audio.src) {
      void playAtIndex(activeIdx);
      return;
    }
    if (audio.paused) {
      setIsBuffering(true);
      void audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false))
        .finally(() => setIsBuffering(false));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [activeTrack, activeIdx, playAtIndex]);

  const seekTo = useCallback(
    (sec: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const maxD =
        (isFinite(audio.duration) && audio.duration > 0 ? audio.duration : effectiveDuration) ||
        sec;
      const clamped = Math.max(0, Math.min(maxD, sec));
      if (!audio.src && activeTrack?.audioUrl) {
        void playAtIndex(activeIdx, clamped);
        return;
      }
      if (audio.src) {
        audio.currentTime = clamped;
      }
      applyVisualFrame(clamped, maxD);
    },
    [effectiveDuration, activeTrack, activeIdx, playAtIndex, applyVisualFrame]
  );

  // Audio element setup
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const onLoadedMeta = () => {
      if (isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
        applyVisualFrame(audio.currentTime || 0, audio.duration);
      }
      setIsBuffering(false);
    };
    const onPlay = () => {
      setIsPlaying(true);
      setIsBuffering(false);
    };
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onEnded = () => {
      if (loopRef.current) {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
      } else if (tracks.length > 1 && activeIdx < tracks.length - 1) {
        void playAtIndex(activeIdx + 1);
      } else {
        setIsPlaying(false);
      }
    };

    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('ended', onEnded);
    };
  }, [tracks.length, activeIdx, playAtIndex, applyVisualFrame]);

  // Lock screen / media controls support
  useEffect(() => {
    if (!activeTrack || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const art = data?.project?.coverDataUrl || activeTrack.coverDataUrl || undefined;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: activeTrack.title,
        artist: data?.artist || activeTrack.artist || 'Rodwav',
        album: data?.project?.title || 'Rodwav',
        ...(art ? { artwork: [{ src: art }] } : {}),
      });
      navigator.mediaSession.setActionHandler('play', togglePlay);
      navigator.mediaSession.setActionHandler('pause', togglePlay);
      if (tracks.length > 1) {
        navigator.mediaSession.setActionHandler('previoustrack', () => {
          void playAtIndex(activeIdx > 0 ? activeIdx - 1 : tracks.length - 1);
        });
        navigator.mediaSession.setActionHandler('nexttrack', () => {
          void playAtIndex((activeIdx + 1) % tracks.length);
        });
      }
    } catch {
      // Ignore unsupported MediaSession environments
    }
  }, [activeTrack, data?.artist, data?.project?.title, data?.project?.coverDataUrl, tracks.length, activeIdx, togglePlay, playAtIndex]);

  // Keyboard shortcuts (Space = Play/Pause, Arrows = ±5s)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seekTo(getLiveTime() + 5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seekTo(getLiveTime() - 5);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, seekTo, getLiveTime]);

  useLayoutEffect(() => {
    if (!activeTrack) return;
    applyVisualFrame(scrubbingRef.current ? scrubTimeRef.current : getLiveTime(), effectiveDuration);
  }, [activeTrack?.id, effectiveDuration, applyVisualFrame, getLiveTime]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    const tick = () => {
      if (!scrubbingRef.current) {
        applyVisualFrame(getLiveTime(), effectiveDuration);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, effectiveDuration, applyVisualFrame, getLiveTime]);

  const handleBarDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const dur = effectiveDuration || 180;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = rect.width ? Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) : 0;
    const nextSec = ratio * dur;
    dragRef.current = { pointerId: e.pointerId };
    scrubTimeRef.current = nextSec;
    scrubbingRef.current = true;
    setScrubbing(true);
    applyVisualFrame(nextSec, dur);
    triggerHapticTick(8);
  };

  const handleBarMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dur = effectiveDuration || 180;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = rect.width ? Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) : 0;
    const nextSec = ratio * dur;
    scrubTimeRef.current = nextSec;
    applyVisualFrame(nextSec, dur);
  };

  const handleBarUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const target = scrubTimeRef.current;
    scrubbingRef.current = false;
    setScrubbing(false);
    seekTo(target);
    triggerHapticTick(8);
  };

  if (loading) {
    return <PublicShareSkeleton />;
  }

  if (lockedMeta) {
    return (
      <div className="min-h-[100dvh] bg-[#09090b] text-zinc-100 flex flex-col items-center justify-center p-5 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="fixed top-0 inset-x-0 h-[2px] bg-gradient-to-r from-[#6E1D16] via-[#8C271E] to-[#C23B2E]"
        />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!passcodeInput.trim()) return;
            void loadShare(passcodeInput.trim());
          }}
          className="w-full max-w-sm rounded-3xl bg-white/[0.03] border border-white/[0.08] backdrop-blur-xl shadow-2xl p-6 space-y-5 text-center"
        >
          <div className="mx-auto h-11 w-11 rounded-2xl bg-[#8C271E]/20 text-[#F08B82] flex items-center justify-center">
            <Lock size={19} />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-medium text-zinc-400">
              {lockedMeta.artist} · {lockedMeta.kind === 'project' ? 'Projet privé' : 'Son privé'}
            </p>
            <h1 className="text-lg font-bold tracking-tight text-white">{lockedMeta.title}</h1>
            <p className="text-xs text-zinc-400 pt-0.5">{lockedMeta.message}</p>
          </div>
          <div className="space-y-2.5">
            <input
              autoFocus
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Code d’accès"
              className="w-full rounded-xl bg-black/50 border border-white/12 px-3.5 py-2.5 text-sm text-center text-white placeholder:text-zinc-500 outline-none focus:border-[#E04F42] transition"
            />
            <button
              type="submit"
              disabled={unlocking || !passcodeInput.trim()}
              className="w-full rounded-xl bg-[#8C271E] hover:bg-[#A32E24] text-white py-2.5 text-xs font-semibold disabled:opacity-50 transition cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {unlocking ? <Loader2 size={14} className="animate-spin" /> : null}
              <span>{unlocking ? 'Vérification…' : 'Déverrouiller'}</span>
            </button>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 pt-1">
            <KoraLogo size={14} />
            <span>Rodwav</span>
          </div>
        </form>
      </div>
    );
  }

  if (error || !data || tracks.length === 0) {
    return (
      <div className="min-h-[100dvh] bg-[#09090b] text-zinc-100 flex flex-col items-center justify-center p-6 text-center gap-4">
        <div className="h-12 w-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
          <AlertCircle size={22} />
        </div>
        <div className="space-y-1 max-w-xs">
          <h1 className="text-base font-semibold text-white">Lien indisponible</h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {error || 'Ce morceau ou projet n’est plus partagé.'}
          </p>
        </div>
      </div>
    );
  }

  const isProject = data.kind === 'project' && Boolean(data.project);
  const projectCover = data.project?.coverDataUrl || null;
  const projectTrackCovers = Array.from(
    new Set(tracks.map((t) => t.coverDataUrl).filter((c): c is string => Boolean(c)))
  );
  const coverUrl = projectCover || activeTrack?.coverDataUrl || null;
  const gradCls = getGradientClass(
    data.project?.coverGradient || activeTrack?.coverGradient || 'pink'
  );
  const totalProjectSec = tracks.reduce((acc, t) => acc + (t.durationSec || 0), 0);
  const heroTitle = isProject ? data.project!.title : activeTrack?.title || 'Sans titre';
  const trackComments = activeTrack
    ? comments
        .filter((c) => c.trackId === activeTrack.id)
        .sort((a, b) => a.timeSec - b.timeSec)
    : [];

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrack || !commentText.trim() || postingComment) return;
    setPostingComment(true);
    setCommentError(null);
    const author = commentAuthor.trim() || 'Auditeur';
    if (typeof window !== 'undefined' && commentAuthor.trim()) {
      window.localStorage.setItem('rowav_share_author', commentAuthor.trim());
    }
    try {
      const updated = await postPublicShareComment({
        token,
        passcode: unlockedPasscode || undefined,
        trackId: activeTrack.id,
        timeSec: Math.round(getLiveTime()),
        authorName: author,
        text: commentText.trim(),
      });
      setComments(updated);
      setCommentText('');
    } catch (err) {
      setCommentError((err as Error).message || 'Erreur lors de l’envoi.');
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#09090b] text-zinc-100 relative overflow-x-hidden flex flex-col">
      {/* Subtle Top Crimson Accent Line */}
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 h-[2px] z-40 bg-gradient-to-r from-[#6E1D16] via-[#8C271E] to-[#C23B2E]"
      />

      {/* Ambient Blurred Cover Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-80 overflow-hidden"
      >
        {coverUrl ? (
          <img
            src={coverUrl}
            alt=""
            className="w-full h-full object-cover opacity-20 blur-3xl scale-125"
          />
        ) : (
          <div
            className={`w-full h-full bg-gradient-to-br ${gradCls} opacity-20 blur-3xl scale-110`}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#09090b]/70 to-[#09090b]" />
      </div>

      {/* Main Centered Container */}
      <main className="relative z-10 flex-1 w-full max-w-md mx-auto px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-[calc(env(safe-area-inset-bottom)+28px)] flex flex-col justify-between gap-6">
        <div className="space-y-6">
          {/* Minimal Top Header */}
          <header className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2 text-zinc-400">
              <KoraLogo size={20} />
              <span className="text-xs font-semibold tracking-tight text-zinc-300">Rodwav</span>
            </div>
            <span className="rounded-full bg-white/[0.06] border border-white/[0.08] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              {isProject ? fmtKindLabel(data.project?.kind) : 'Morceau'}
            </span>
          </header>

          {/* Clean Square Artwork + Title */}
          <section className="flex flex-col items-center text-center space-y-4 pt-1">
            <div className="aspect-square w-56 sm:w-64 rounded-[26px] overflow-hidden shadow-[0_24px_70px_-15px_rgba(0,0,0,0.85)] border border-white/10">
              {isProject ? (
                <ProjectCoverArtwork
                  title={heroTitle}
                  projectCoverUrl={projectCover}
                  trackCoverUrls={projectTrackCovers}
                  gradientId={data.project?.coverGradient || 'pink'}
                />
              ) : coverUrl ? (
                <img
                  src={coverUrl}
                  alt={heroTitle}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className={`h-full w-full bg-gradient-to-br ${gradCls} flex items-center justify-center`}
                >
                  <Disc3 size={42} className="text-white/80" />
                </div>
              )}
            </div>

            <div className="w-full space-y-1 px-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                {heroTitle}
              </h1>
              <p className="text-xs text-zinc-400 truncate">
                {data.artist || activeTrack?.artist || 'Artiste'}
                {isProject && (
                  <>
                    {' · '}
                    {tracks.length} titre{tracks.length > 1 ? 's' : ''}
                    {totalProjectSec > 0 ? ` · ${fmtTotal(totalProjectSec)}` : ''}
                  </>
                )}
              </p>
              {isProject && activeTrack && (
                <p className="text-[11px] font-medium text-[#E56B5F] truncate pt-0.5">
                  {activeIdx + 1}. {activeTrack.title}
                </p>
              )}
            </div>
          </section>

          {/* Unified Linear Player */}
          <section className="rounded-3xl bg-white/[0.03] border border-white/[0.07] px-5 py-4 space-y-3">
            {/* Sleek 60fps Linear Progress Bar */}
            <div className="space-y-1">
              <div
                onPointerDown={handleBarDown}
                onPointerMove={handleBarMove}
                onPointerUp={handleBarUp}
                onPointerCancel={handleBarUp}
                style={{ touchAction: 'none' }}
                className="group/bar relative w-full h-7 flex items-center cursor-pointer select-none"
                title="Cliquer ou glisser pour avancer"
              >
                <div
                  className={`relative w-full rounded-full bg-white/12 transition-[height] duration-100 overflow-hidden ${
                    scrubbing ? 'h-2' : 'h-1.5 group-hover/bar:h-2'
                  }`}
                >
                  <div
                    ref={progressFillRef}
                    style={{ transform: 'scaleX(0)' }}
                    className="h-full w-full origin-left bg-[#E04F42] will-change-transform"
                  />
                </div>
                <div
                  ref={progressThumbRef}
                  style={{ left: '0%' }}
                  className={`pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-sm transition-transform duration-100 will-change-[left] ${
                    scrubbing
                      ? 'h-3.5 w-3.5 scale-100'
                      : 'h-2.5 w-2.5 scale-90 group-hover/bar:scale-110'
                  }`}
                />
              </div>

              <div className="flex items-center justify-between font-mono text-[10.5px] text-zinc-500 tabular-nums">
                <span ref={timeCurrentRef}>0:00</span>
                <span ref={timeTotalRef}>
                  {effectiveDuration > 0 ? fmt(effectiveDuration) : '—'}
                </span>
              </div>
            </div>

            {/* Clean Transport Controls */}
            {!activeTrack?.streamable ? (
              <p className="text-xs text-amber-300/90 text-center py-1">
                Audio non synchronisé pour ce fichier.
              </p>
            ) : (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setLoop((v) => !v)}
                  title={loop ? 'Désactiver la boucle' : 'Répéter en boucle'}
                  aria-label="Boucle"
                  className={`h-9 w-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                    loop
                      ? 'bg-[#8C271E]/25 text-[#F08B82]'
                      : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]'
                  }`}
                >
                  <Repeat size={15} />
                </button>

                <div className="flex items-center gap-3">
                  {tracks.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        void playAtIndex(activeIdx > 0 ? activeIdx - 1 : tracks.length - 1)
                      }
                      aria-label="Précédent"
                      className="h-10 w-10 rounded-full flex items-center justify-center text-zinc-200 hover:bg-white/[0.07] transition cursor-pointer"
                    >
                      <SkipBack size={18} fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => seekTo(getLiveTime() - 10)}
                      aria-label="Reculer de 10 secondes"
                      className="h-10 w-10 rounded-full flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.07] transition cursor-pointer"
                    >
                      <RotateCcw size={17} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Lecture'}
                    className="h-13 w-13 rounded-full bg-[#8C271E] hover:bg-[#A32E24] text-white flex items-center justify-center hover:scale-105 active:scale-95 transition shadow-lg shadow-[#8C271E]/35 cursor-pointer"
                  >
                    {isBuffering ? (
                      <Loader2 size={20} className="animate-spin" />
                    ) : isPlaying ? (
                      <Pause size={21} fill="currentColor" />
                    ) : (
                      <Play size={21} fill="currentColor" className="ml-0.5" />
                    )}
                  </button>

                  {tracks.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => void playAtIndex((activeIdx + 1) % tracks.length)}
                      aria-label="Suivant"
                      className="h-10 w-10 rounded-full flex items-center justify-center text-zinc-200 hover:bg-white/[0.07] transition cursor-pointer"
                    >
                      <SkipForward size={18} fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => seekTo(getLiveTime() + 10)}
                      aria-label="Avancer de 10 secondes"
                      className="h-10 w-10 rounded-full flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.07] transition cursor-pointer"
                    >
                      <RotateCw size={17} />
                    </button>
                  )}
                </div>

                {data.allowComments ? (
                  <button
                    type="button"
                    onClick={() => setShowCommentsPanel((v) => !v)}
                    title="Retours horodatés"
                    aria-label="Retours horodatés"
                    className={`relative h-9 w-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                      showCommentsPanel
                        ? 'bg-[#8C271E]/25 text-[#F08B82]'
                        : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]'
                    }`}
                  >
                    <MessageSquare size={15} />
                    {trackComments.length > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#8C271E] text-white font-mono text-[9px] font-bold flex items-center justify-center">
                        {trackComments.length}
                      </span>
                    )}
                  </button>
                ) : (
                  <span className="h-9 w-9" aria-hidden="true" />
                )}
              </div>
            )}
          </section>

          {/* Collapsible Timestamped Feedback Drawer */}
          {data.allowComments && showCommentsPanel && activeTrack && (
            <section className="rounded-3xl bg-white/[0.03] border border-white/[0.07] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-200">
                  Retours ({trackComments.length})
                </span>
                <span className="font-mono text-[10.5px] text-zinc-500">
                  @ <span ref={commentPosRef}>{fmt(getLiveTime())}</span>
                </span>
              </div>

              <form onSubmit={(e) => void handlePostComment(e)} className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={commentAuthor}
                    onChange={(e) => setCommentAuthor(e.target.value)}
                    placeholder="Pseudo"
                    maxLength={40}
                    className="w-24 sm:w-28 rounded-xl bg-black/40 border border-white/10 px-2.5 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#E04F42] transition"
                  />
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Ajouter un retour à ce moment…"
                    maxLength={500}
                    className="flex-1 min-w-0 rounded-xl bg-black/40 border border-white/10 px-2.5 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#E04F42] transition"
                  />
                  <button
                    type="submit"
                    disabled={postingComment || !commentText.trim()}
                    aria-label="Envoyer"
                    className="h-8 w-8 rounded-xl bg-[#8C271E] hover:bg-[#A32E24] text-white flex items-center justify-center shrink-0 disabled:opacity-40 transition cursor-pointer"
                  >
                    {postingComment ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Send size={13} />
                    )}
                  </button>
                </div>
                {commentError && <p className="text-[11px] text-rose-400">{commentError}</p>}
              </form>

              {trackComments.length > 0 && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {trackComments.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        seekTo(c.timeSec);
                        triggerHapticTick(8);
                      }}
                      className="w-full text-left rounded-xl bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2 transition cursor-pointer flex items-start gap-2.5"
                    >
                      <span className="rounded-full bg-[#8C271E]/25 text-[#F08B82] px-2 py-0.5 font-mono text-[10px] font-semibold shrink-0 mt-0.5">
                        {fmt(c.timeSec)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-zinc-200 truncate">
                          {c.authorName}
                        </p>
                        <p className="text-xs text-zinc-400 leading-snug break-words">{c.text}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Clean Project Tracklist */}
          {isProject && tracks.length > 0 && (
            <section className="rounded-3xl bg-white/[0.03] border border-white/[0.07] overflow-hidden divide-y divide-white/[0.05]">
              {tracks.map((trk, idx) => {
                const isCur = idx === activeIdx;
                const playingThis = isCur && isPlaying;
                const rowCover = trk.coverDataUrl && trk.coverDataUrl !== projectCover ? trk.coverDataUrl : null;
                return (
                  <button
                    key={trk.id}
                    type="button"
                    disabled={!trk.streamable}
                    onClick={() => {
                      if (isCur) togglePlay();
                      else void playAtIndex(idx);
                    }}
                    className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition cursor-pointer disabled:opacity-40 ${
                      isCur ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-5 text-center font-mono text-xs shrink-0 flex items-center justify-center">
                        {playingThis ? (
                          <span className="h-2 w-2 rounded-full bg-[#E04F42] animate-pulse" />
                        ) : (
                          <span className={isCur ? 'text-[#E56B5F] font-semibold' : 'text-zinc-500'}>
                            {idx + 1}
                          </span>
                        )}
                      </span>
                      {rowCover && (
                        <img
                          src={rowCover}
                          alt={trk.title}
                          className="h-8 w-8 rounded-lg object-cover border border-white/10 shrink-0"
                        />
                      )}
                      <p
                        className={`text-sm truncate ${
                          isCur ? 'font-semibold text-white' : 'font-medium text-zinc-300'
                        }`}
                      >
                        {trk.title}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {trk.durationSec > 0 && (
                        <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                          {fmt(trk.durationSec)}
                        </span>
                      )}
                      <span
                        className={`h-7 w-7 rounded-full flex items-center justify-center transition ${
                          isCur
                            ? 'bg-[#8C271E] text-white'
                            : 'bg-white/[0.06] text-zinc-400'
                        }`}
                      >
                        {playingThis ? (
                          <Pause size={11} fill="currentColor" />
                        ) : (
                          <Play size={11} fill="currentColor" className="ml-0.5" />
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </section>
          )}
        </div>

        {/* Discreet Footer */}
        <footer className="pt-4 text-center">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600">
            <KoraLogo size={13} />
            <span>Rodwav</span>
          </span>
        </footer>
      </main>
    </div>
  );
}
