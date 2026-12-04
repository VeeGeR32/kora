import React, { useEffect, useState } from 'react';
import { ChevronRight, Disc3, FileText, ListMusic, Play, Star } from 'lucide-react';
import type { LyricsDoc, MusicPlaylist, MusicProject, MusicTrack } from '../../types';
import type { TrackGroup } from '../../lib/musicVersioning';
import { getDeterministicGradientId } from '../../lib/musicVersioning';
import {
  getProjectTrackIndividualCovers,
  LYRICS_STATUS_META,
  resolveEffectiveTrackCover,
} from '../../lib/trackCover';
import { getMediaObjectUrl } from '../../lib/mediaDb';
import { getGradientClass } from '../music/MiniAudioPlayer';
import { ProjectCoverArtwork } from '../music/ProjectCoverArtwork';

export function formatTvDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function TvEqualizer({
  playing,
  size = 'md',
}: {
  playing: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const h = size === 'sm' ? 'h-3.5' : size === 'lg' ? 'h-6' : 'h-4';
  const w = size === 'sm' ? 'w-[2.5px]' : size === 'lg' ? 'w-[4px]' : 'w-[3px]';
  return (
    <span className={`inline-flex items-end gap-[2.5px] ${h}`} aria-hidden="true">
      <span
        className={`${w} h-full rounded-full bg-current ${playing ? 'tv-eq-bar-1' : 'scale-y-40'}`}
      />
      <span
        className={`${w} h-full rounded-full bg-current ${playing ? 'tv-eq-bar-2' : 'scale-y-65'}`}
      />
      <span
        className={`${w} h-full rounded-full bg-current ${playing ? 'tv-eq-bar-3' : 'scale-y-35'}`}
      />
      <span
        className={`${w} h-full rounded-full bg-current ${playing ? 'tv-eq-bar-4' : 'scale-y-55'}`}
      />
    </span>
  );
}

export function TvTrackArtwork({
  track,
  group,
  projects,
  className = 'h-full w-full',
  iconSize = 36,
}: {
  track: MusicTrack;
  group?: TrackGroup | null;
  projects: MusicProject[];
  className?: string;
  iconSize?: number;
}) {
  const siblings = group
    ? [...group.versions.map((v) => v.track), ...group.prodTracks.map((p) => p.track)]
    : undefined;
  const effective = resolveEffectiveTrackCover(track, projects, group?.groupKey, siblings);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!effective.coverDataUrl && effective.coverMediaId) {
      void getMediaObjectUrl(effective.coverMediaId).then((url) => {
        if (alive) setBlobUrl(url);
      });
    } else {
      setBlobUrl(null);
    }
    return () => {
      alive = false;
    };
  }, [effective.coverDataUrl, effective.coverMediaId]);

  const src = effective.coverDataUrl || blobUrl || effective.cloudCoverUrl || null;
  const gradCls = getGradientClass(
    effective.gradientId ||
      track.coverGradient ||
      getDeterministicGradientId(group?.groupKey || track.id)
  );

  if (src) {
    return <img src={src} alt={group?.baseTitle || track.title} className={`${className} object-cover`} />;
  }

  return (
    <div className={`${className} bg-gradient-to-br ${gradCls} flex items-center justify-center`}>
      <Disc3 size={iconSize} className="text-white/80" />
    </div>
  );
}

export function TvRail({
  rowId,
  title,
  count,
  actionLabel,
  onAction,
  children,
}: {
  rowId: string;
  title: string;
  count?: number;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-4 px-1">
        <div className="flex items-baseline gap-3">
          <h2 className="text-2xl font-bold tracking-tight text-white">{title}</h2>
          {typeof count === 'number' && (
            <span className="font-mono text-sm font-semibold text-zinc-500">{count}</span>
          )}
        </div>
        {actionLabel && onAction && (
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={onAction}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] hover:bg-white/[0.12] px-4 py-1.5 text-sm font-semibold text-zinc-200 cursor-pointer"
          >
            <span>{actionLabel}</span>
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      <div
        data-tv-row={rowId}
        className="tv-rail-scroll flex items-stretch gap-5 overflow-x-auto py-3 px-2 -mx-2"
      >
        {children}
      </div>
    </section>
  );
}

export function TvTrackCard({
  group,
  projects,
  isCurrent,
  isPlaying,
  autofocus = false,
  onSelect,
  onFocusCover,
}: {
  group: TrackGroup;
  projects: MusicProject[];
  isCurrent: boolean;
  isPlaying: boolean;
  autofocus?: boolean;
  onSelect: () => void;
  onFocusCover?: (coverUrl: string | null) => void;
}) {
  const effective = resolveEffectiveTrackCover(
    group.latestTrack,
    projects,
    group.groupKey,
    group.versions.map((v) => v.track)
  );
  const coverSrc = effective.coverDataUrl || effective.cloudCoverUrl || null;

  return (
    <button
      type="button"
      data-tv-focusable="true"
      data-tv-scale="card"
      data-tv-autofocus={autofocus ? 'true' : undefined}
      onClick={onSelect}
      onFocus={() => onFocusCover?.(coverSrc)}
      className={`group shrink-0 w-[216px] xl:w-[238px] rounded-3xl p-3.5 text-left border cursor-pointer flex flex-col gap-3 ${
        isCurrent
          ? 'bg-[#8C271E]/24 border-[#E05A4E]/60'
          : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/10'
      }`}
    >
      <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-zinc-900 shadow-lg">
        <TvTrackArtwork track={group.latestTrack} group={group} projects={projects} iconSize={44} />

        {/* Subtle gradient overlay */}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

        {/* Top badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
          {group.hasMultipleVersions ? (
            <span className="rounded-full bg-black/70 backdrop-blur-md px-2.5 py-0.5 text-[11px] font-mono font-bold text-white border border-white/15">
              {group.versions.length}v
            </span>
          ) : (
            <span />
          )}
          {group.isFavorite && (
            <span className="h-7 w-7 rounded-full bg-black/70 backdrop-blur-md flex items-center justify-center text-amber-400 border border-white/15">
              <Star size={14} className="fill-amber-400" />
            </span>
          )}
        </div>

        {/* Bottom Play/EQ pill */}
        <div className="absolute bottom-2.5 right-2.5">
          {isCurrent ? (
            <span className="h-10 w-10 rounded-full bg-[#8C271E] text-white shadow-lg flex items-center justify-center">
              <TvEqualizer playing={isPlaying} size="sm" />
            </span>
          ) : (
            <span className="h-10 w-10 rounded-full bg-white text-black shadow-lg flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity">
              <Play size={18} className="fill-black ml-0.5" />
            </span>
          )}
        </div>
      </div>

      <div className="min-w-0 space-y-1 px-0.5">
        <p className="text-base font-bold text-white truncate">{group.baseTitle}</p>
        <p className="text-xs text-zinc-400 truncate flex items-center gap-1.5">
          <span className="truncate">{group.latestTrack.artist || 'Rodwav'}</span>
          {group.latestVersionLabel && group.latestVersionLabel !== 'Original' && (
            <>
              <span>·</span>
              <span className="font-mono text-[#F5A8A0] shrink-0">{group.latestVersionLabel}</span>
            </>
          )}
        </p>
      </div>
    </button>
  );
}

export function TvProjectCard({
  project,
  allTracks,
  trackCount,
  isCurrentProject,
  isPlaying,
  onSelect,
  onFocusCover,
}: {
  project: MusicProject;
  allTracks: MusicTrack[];
  trackCount: number;
  isCurrentProject: boolean;
  isPlaying: boolean;
  onSelect: () => void;
  onFocusCover?: (coverUrl: string | null) => void;
}) {
  const projectTracks = project.trackIds
    .map((id) => allTracks.find((t) => t.id === id))
    .filter((t): t is MusicTrack => Boolean(t));
  const trackCovers = getProjectTrackIndividualCovers(projectTracks);
  const coverPreview = project.coverDataUrl || trackCovers[0] || null;

  return (
    <button
      type="button"
      data-tv-focusable="true"
      data-tv-scale="card"
      onClick={onSelect}
      onFocus={() => onFocusCover?.(coverPreview)}
      className={`group shrink-0 w-[232px] xl:w-[258px] rounded-3xl p-3.5 text-left border cursor-pointer flex flex-col gap-3 ${
        isCurrentProject
          ? 'bg-[#8C271E]/24 border-[#E05A4E]/60'
          : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/10'
      }`}
    >
      <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-zinc-900 shadow-lg">
        <ProjectCoverArtwork
          title={project.title}
          projectCoverUrl={project.coverDataUrl}
          trackCoverUrls={trackCovers}
          gradientId={project.coverGradient}
        />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent" />
        <span className="absolute top-2.5 left-2.5 rounded-full bg-black/70 backdrop-blur-md px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white border border-white/15">
          {project.kind}
        </span>
        {isCurrentProject && (
          <span className="absolute bottom-2.5 right-2.5 h-10 w-10 rounded-full bg-[#8C271E] text-white shadow-lg flex items-center justify-center">
            <TvEqualizer playing={isPlaying} size="sm" />
          </span>
        )}
      </div>

      <div className="min-w-0 space-y-1 px-0.5">
        <p className="text-lg font-bold text-white truncate">{project.title}</p>
        <p className="text-xs text-zinc-400">
          {trackCount} titre{trackCount > 1 ? 's' : ''}
          {project.status === 'sorti' ? ' · Sorti' : project.status === 'pret' ? ' · Prêt' : ''}
        </p>
      </div>
    </button>
  );
}

export function TvPlaylistCard({
  playlist,
  trackCount,
  onSelect,
  onFocusCover,
}: {
  playlist: MusicPlaylist;
  trackCount: number;
  onSelect: () => void;
  onFocusCover?: (coverUrl: string | null) => void;
}) {
  const gradCls = getGradientClass(playlist.coverGradient || 'emerald');
  return (
    <button
      type="button"
      data-tv-focusable="true"
      data-tv-scale="card"
      onClick={onSelect}
      onFocus={() => onFocusCover?.(playlist.coverDataUrl || null)}
      className="group shrink-0 w-[216px] xl:w-[238px] rounded-3xl p-3.5 text-left border bg-white/[0.05] hover:bg-white/[0.09] border-white/10 cursor-pointer flex flex-col gap-3"
    >
      <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-zinc-900 shadow-lg">
        {playlist.coverDataUrl ? (
          <img src={playlist.coverDataUrl} alt={playlist.title} className="h-full w-full object-cover" />
        ) : (
          <div className={`h-full w-full bg-gradient-to-br ${gradCls} flex items-center justify-center`}>
            <ListMusic size={48} className="text-white/85" />
          </div>
        )}
        <span className="absolute top-2.5 left-2.5 rounded-full bg-black/70 backdrop-blur-md px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300 border border-white/15">
          Playlist
        </span>
      </div>

      <div className="min-w-0 space-y-1 px-0.5">
        <p className="text-base font-bold text-white truncate">{playlist.title}</p>
        <p className="text-xs text-zinc-400">
          {trackCount} titre{trackCount > 1 ? 's' : ''}
        </p>
      </div>
    </button>
  );
}

export function TvLyricsCard({
  doc,
  linkedTitle,
  onSelect,
}: {
  doc: LyricsDoc;
  linkedTitle?: string | null;
  onSelect: () => void;
}) {
  const statusMeta = LYRICS_STATUS_META[doc.status || 1];
  const preview = (doc.content || '')
    .replace(/\[[^\]]+\]/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 4)
    .join('\n');

  return (
    <button
      type="button"
      data-tv-focusable="true"
      data-tv-scale="card"
      onClick={onSelect}
      className="shrink-0 w-[300px] xl:w-[330px] rounded-3xl p-5 text-left border border-white/12 bg-white/[0.05] hover:bg-white/[0.09] cursor-pointer flex flex-col justify-between gap-4"
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-300">
            <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
            {statusMeta.label}
          </span>
          <FileText size={16} className="text-zinc-500" />
        </div>
        <h3 className="text-lg font-bold text-white truncate">{doc.title || 'Sans titre'}</h3>
        <p className="text-sm text-zinc-400 whitespace-pre-line line-clamp-4 leading-relaxed min-h-[5.5rem]">
          {preview || 'Feuille de paroles vide…'}
        </p>
      </div>
      {linkedTitle && (
        <div className="pt-2 border-t border-white/10 text-xs text-[#F5A8A0] font-medium truncate">
          Lié à · {linkedTitle}
        </div>
      )}
    </button>
  );
}

export function TvTrackRow({
  index,
  track,
  group,
  projects,
  isCurrent,
  isPlaying,
  versionLabel,
  autofocus = false,
  onPlay,
  onFocusCover,
}: {
  index?: number;
  track: MusicTrack;
  group?: TrackGroup | null;
  projects: MusicProject[];
  isCurrent: boolean;
  isPlaying: boolean;
  versionLabel?: string;
  autofocus?: boolean;
  onPlay: () => void;
  onFocusCover?: (coverUrl: string | null) => void;
}) {
  const effective = resolveEffectiveTrackCover(
    track,
    projects,
    group?.groupKey,
    group?.versions.map((v) => v.track)
  );
  const coverSrc = effective.coverDataUrl || effective.cloudCoverUrl || null;
  const title = group?.baseTitle || track.manualGroupTitle || track.title;

  return (
    <button
      type="button"
      data-tv-focusable="true"
      data-tv-scale="pill"
      data-tv-autofocus={autofocus ? 'true' : undefined}
      onClick={onPlay}
      onFocus={() => onFocusCover?.(coverSrc)}
      className={`w-full rounded-2xl px-4 py-3 flex items-center gap-4 text-left border cursor-pointer ${
        isCurrent
          ? 'bg-[#8C271E]/28 border-[#E05A4E]/60 text-white'
          : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-100'
      }`}
    >
      {typeof index === 'number' && (
        <div className="w-8 flex items-center justify-center shrink-0">
          {isCurrent ? (
            <span className="text-[#F5A8A0]">
              <TvEqualizer playing={isPlaying} size="sm" />
            </span>
          ) : (
            <span className="font-mono text-sm text-zinc-500">{index + 1}</span>
          )}
        </div>
      )}

      <div className="h-14 w-14 rounded-xl overflow-hidden shrink-0 bg-zinc-900">
        <TvTrackArtwork track={track} group={group} projects={projects} iconSize={24} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          <p className={`text-lg font-bold truncate ${isCurrent ? 'text-[#FFCCC6]' : 'text-white'}`}>
            {title}
          </p>
          {versionLabel && versionLabel !== 'Original' && (
            <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs font-mono font-semibold text-zinc-200 shrink-0">
              {versionLabel}
            </span>
          )}
          {group?.hasMultipleVersions && (
            <span className="rounded-md bg-[#8C271E]/35 border border-[#8C271E]/50 px-2 py-0.5 text-[11px] font-mono text-[#F5A8A0] shrink-0">
              {group.versions.length} versions
            </span>
          )}
        </div>
        <p className="text-sm text-zinc-400 truncate mt-0.5">
          {track.artist || 'Rodwav'}
          {track.feat ? ` ft. ${track.feat}` : ''}
          {track.bpm ? ` · ${Math.round(track.bpm)} BPM` : ''}
          {track.musicalKey ? ` · ${track.musicalKey}` : ''}
        </p>
      </div>

      <div className="flex items-center gap-4 shrink-0">
        {(group?.isFavorite || track.isFavorite) && (
          <Star size={18} className="text-amber-400 fill-amber-400" />
        )}
        <span className="font-mono text-sm text-zinc-400 tabular-nums w-12 text-right">
          {formatTvDuration(track.durationSec)}
        </span>
      </div>
    </button>
  );
}
