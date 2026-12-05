import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Disc3,
  ListChecks,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Star,
} from 'lucide-react';
import type { MusicTrack } from '../../types';
import { useApp } from '../../context/AppContext';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { getMediaObjectUrl } from '../../lib/mediaDb';
import type { TrackGroup } from '../../lib/musicVersioning';
import {
  resolveEffectiveTrackCover,
  resolveTrackRatings,
  resolveTrackWorkflow,
} from '../../lib/trackCover';
import { TRACK_STATUS_META } from '../../utils/theme';
import { getGradientClass } from './MiniAudioPlayer';

interface TrackCardProps {
  group: TrackGroup;
  selectedTrackId?: string;
  isCurrentTrack: boolean;
  isPlaying: boolean;
  isPlayingProd?: boolean;
  onPlay: (track: MusicTrack) => void;
  onPlayProd?: (prodTrack: MusicTrack) => void;
  onToggleFavorite: (group: TrackGroup) => void;
  onOpenDetails: (group: TrackGroup, trackId: string) => void;
  onOpenContextMenu: (
    e: React.MouseEvent,
    group: TrackGroup,
    trackId: string,
    initialSection?: 'versions' | 'projects' | null
  ) => void;
  compact?: boolean;
}

function fmtShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function fmtDuration(sec?: number): string {
  if (!sec || !isFinite(sec)) return '';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function TrackCard({
  group,
  selectedTrackId,
  isCurrentTrack,
  isPlaying,
  isPlayingProd = false,
  onPlay,
  onPlayProd,
  onToggleFavorite,
  onOpenDetails,
  onOpenContextMenu,
  compact = false,
}: TrackCardProps) {
  const { state } = useApp();
  const { offlineTrackSizes } = useAudioPlayer();
  const activeEntry =
    (selectedTrackId ? group.versions.find((v) => v.track.id === selectedTrackId) : null) ||
    group.versions[0];

  const track = activeEntry.track;
  const isOffline = offlineTrackSizes[track.id] !== undefined;
  const [blobCoverUrl, setBlobCoverUrl] = useState<string | null>(null);

  const effectiveCover = useMemo(
    () =>
      resolveEffectiveTrackCover(
        track,
        state.musicProjects,
        group.groupKey,
        group.versions.map((v) => v.track)
      ),
    [track, state.musicProjects, group.groupKey, group.versions]
  );

  useEffect(() => {
    let alive = true;
    if (!effectiveCover.coverDataUrl && effectiveCover.coverMediaId) {
      getMediaObjectUrl(effectiveCover.coverMediaId).then((u) => alive && setBlobCoverUrl(u));
    } else {
      setBlobCoverUrl(null);
    }
    return () => {
      alive = false;
    };
  }, [effectiveCover.coverDataUrl, effectiveCover.coverMediaId]);

  const coverUrl = effectiveCover.coverDataUrl || blobCoverUrl || effectiveCover.cloudCoverUrl || null;

  const workflow = useMemo(
    () =>
      resolveTrackWorkflow(
        track,
        group.versions.map((v) => v.track)
      ),
    [track, group.versions]
  );
  const statusMeta = TRACK_STATUS_META[workflow.status];
  const ratings = useMemo(
    () =>
      resolveTrackRatings(
        track,
        group.versions.map((v) => v.track)
      ),
    [track, group.versions]
  );

  const gradCls = getGradientClass(effectiveCover.gradientId);
  const todos = track.todos || [];
  const todoDone = todos.filter((t) => t.done).length;
  const todoTotal = todos.length;

  const secondaryParts = [
    activeEntry.versionLabel !== 'Original'
      ? activeEntry.versionLabel
      : group.hasMultipleVersions
      ? `${group.versions.length} ver.`
      : null,
    statusMeta.shortLabel,
    track.durationSec ? fmtDuration(track.durationSec) : fmtShortDate(track.modifiedAt || track.addedAt),
  ].filter(Boolean);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpenDetails(group, track.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenDetails(group, track.id);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenContextMenu(e, group, track.id, null);
      }}
      className={`group relative rounded-2xl border p-3 transition cursor-pointer select-none flex items-center gap-3 ${
        isCurrentTrack
          ? 'border-[#8C271E]/55 bg-[#8C271E]/[0.05] dark:bg-[#8C271E]/[0.13]'
          : 'tempo-card hover:border-[var(--border-strong)]'
      }`}
    >
      {/* Playable Square Cover */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPlay(track);
        }}
        aria-label={isPlaying ? `Pause ${group.baseTitle}` : `Lire ${group.baseTitle}`}
        className={`relative group/play shrink-0 rounded-xl overflow-hidden border border-[var(--border)] cursor-pointer active:scale-95 transition ${
          compact ? 'h-11 w-11' : 'h-12 w-12'
        }`}
      >
        {coverUrl ? (
          <img src={coverUrl} alt={group.baseTitle} className="h-full w-full object-cover" />
        ) : (
          <div className={`h-full w-full bg-gradient-to-br ${gradCls} flex items-center justify-center`}>
            <Disc3
              size={18}
              className={`text-white/90 ${isPlaying ? 'animate-spin' : ''}`}
              style={isPlaying ? { animationDuration: '5s' } : undefined}
            />
          </div>
        )}

        <span
          className={`absolute inset-0 text-white flex items-center justify-center transition ${
            isCurrentTrack
              ? 'bg-[#8C271E]/75 opacity-100'
              : 'bg-black/45 opacity-0 group-hover/play:opacity-100 group-hover:opacity-90'
          }`}
        >
          {isPlaying ? (
            <Pause size={16} fill="currentColor" />
          ) : (
            <Play size={16} fill="currentColor" className="ml-0.5" />
          )}
        </span>
        {!isCurrentTrack && (
          <span className="sm:hidden absolute bottom-1 right-1 h-4.5 w-4.5 rounded-full bg-black/70 text-white flex items-center justify-center">
            <Play size={9} fill="currentColor" className="ml-0.5" />
          </span>
        )}
      </button>

      {/* Essential Info Only (Title + Clean Single Meta Line) */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3
            className={`text-[13.5px] font-semibold tracking-tight truncate ${
              isCurrentTrack
                ? 'text-[#8C271E] dark:text-[#F08B82]'
                : 'text-slate-900 dark:text-zinc-100'
            }`}
          >
            {group.baseTitle}
          </h3>
          {isOffline && (
            <span
              title="Disponible hors-ligne"
              className="shrink-0 inline-flex items-center text-emerald-600 dark:text-emerald-400"
            >
              <Check size={11} strokeWidth={2.6} />
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 mt-0.5 min-w-0 text-[11px] text-slate-500 dark:text-zinc-400">
          <span className="truncate">{secondaryParts.join(' · ')}</span>

          {(ratings.current !== null || ratings.potential !== null) && (
            <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-zinc-400">
              {ratings.current ?? '—'}
              {ratings.potential !== null && (
                <span className="text-[#8C271E] dark:text-[#F08B82]">↗{ratings.potential}</span>
              )}
            </span>
          )}

          {todoTotal > 0 && (
            <span className="shrink-0 inline-flex items-center gap-0.5 font-mono text-[10px] text-slate-400">
              <ListChecks size={10} />
              {todoDone}/{todoTotal}
            </span>
          )}
        </div>
      </div>

      {/* Right Actions: Optional Prod Pill + Star + More */}
      <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
        {group.prodTrack && group.prodTrack.id !== track.id && onPlayProd && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlayProd(group.prodTrack!);
            }}
            title="Écouter la prod"
            className={`mr-1 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold transition cursor-pointer ${
              isPlayingProd
                ? 'bg-emerald-600 text-white'
                : 'bg-[var(--surface-muted)] text-slate-600 dark:text-zinc-300 hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300'
            }`}
          >
            {isPlayingProd ? <Pause size={9} fill="currentColor" /> : <Music2 size={9} />}
            <span>Prod</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onToggleFavorite(group)}
          aria-label={group.isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          className={`h-8 w-8 rounded-full flex items-center justify-center transition cursor-pointer ${
            group.isFavorite
              ? 'text-amber-400'
              : 'text-slate-300 dark:text-zinc-600 sm:opacity-0 sm:group-hover:opacity-100 hover:text-amber-400'
          }`}
        >
          <Star size={14} fill={group.isFavorite ? 'currentColor' : 'none'} />
        </button>

        <button
          type="button"
          onClick={(e) => onOpenContextMenu(e, group, track.id, null)}
          aria-label="Options du morceau"
          className="h-8 w-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
        >
          <MoreHorizontal size={15} />
        </button>
      </div>
    </div>
  );
}
