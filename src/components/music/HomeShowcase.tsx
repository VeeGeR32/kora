import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  Disc3,
  Feather,
  FileText,
  Layers,
  ListChecks,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Star,
} from 'lucide-react';
import type {
  LyricsDoc,
  MusicDraft,
  MusicPlaylist,
  MusicProject,
  MusicTrack,
} from '../../types';
import {
  DRAFT_STATUS_META,
  REFERENCE_ASPECT_META,
} from '../../lib/creativeRefs';
import type { TrackGroup } from '../../lib/musicVersioning';
import { getDeterministicGradientId } from '../../lib/musicVersioning';
import {
  getProjectTrackIndividualCovers,
  LYRICS_STATUS_META,
  resolveEffectiveTrackCover,
} from '../../lib/trackCover';
import type { HomeFilter } from '../Layout';
import { getGradientClass } from './MiniAudioPlayer';
import { ProjectCoverArtwork } from './ProjectCoverArtwork';
import { TrackCardSkeletonGrid } from '../ui/Skeleton';

interface HomeShowcaseProps {
  homeFilter: HomeFilter;
  onHomeFilterChange: (next: HomeFilter) => void;
  projects: MusicProject[];
  playlists: MusicPlaylist[];
  trackGroups: TrackGroup[];
  favoriteGroups: TrackGroup[];
  lyricsDocs: LyricsDoc[];
  drafts: MusicDraft[];
  allTracks: MusicTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  syncingDrive: boolean;
  hasDriveSources: boolean;
  onPlayTrack: (track: MusicTrack, queue?: MusicTrack[]) => void;
  onTogglePlay: () => void;
  onOpenProject: (projectId: string) => void;
  onOpenPlaylist: (playlistId: string) => void;
  onOpenTrack: (group: TrackGroup, trackId: string) => void;
  onOpenLyricsDoc: (docId: string) => void;
  onOpenDraft: (draftId: string) => void;
  onCreateProject: () => void;
  onCreateLyricsDoc: () => void;
  onCreateDraft: () => void;
  onShowAllProjects: () => void;
  onShowAllTracks: (presetFilter?: 'all' | 'favorites' | 'todo') => void;
  onShowAllLyrics: () => void;
  onShowAllDrafts: () => void;
  onOpenTrackContextMenu: (
    e: React.MouseEvent,
    group: TrackGroup,
    trackId: string,
    initialSection?: 'versions' | 'projects' | null
  ) => void;
  onOpenProjectContextMenu: (e: React.MouseEvent, project: MusicProject) => void;
  onOpenLyricsContextMenu: (e: React.MouseEvent, doc: LyricsDoc) => void;
  onOpenDriveManager: () => void;
  onSyncDrive: () => void;
}

const FILTER_TABS: { id: HomeFilter; label: string }[] = [
  { id: 'all', label: 'Studio' },
  { id: 'projects', label: 'Projets' },
  { id: 'tracks', label: 'Sons' },
  { id: 'lyrics', label: 'Textes' },
];

function getSessionGreeting(): { title: string; cue: string } {
  const h = new Date().getHours();
  if (h >= 0 && h < 5) return { title: 'Session de nuit', cue: 'Nocturne' };
  if (h >= 5 && h < 12) return { title: 'Matinée studio', cue: 'Matin' };
  if (h >= 12 && h < 18) return { title: 'En studio', cue: 'Session' };
  return { title: 'Soirée studio', cue: 'Soirée' };
}

function stripLyricsPreview(raw: string, maxLines = 4): string {
  return (raw || '')
    .replace(/\[[^\]]+\]/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, maxLines)
    .join('\n');
}

function fmtShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function fmtTotalMinutes(tracks: MusicTrack[]): string {
  const sec = tracks.reduce((acc, t) => acc + (t.durationSec || 0), 0);
  if (!sec || !isFinite(sec)) return '';
  const m = Math.round(sec / 60);
  if (m < 1) return `${Math.round(sec)}s`;
  return `${m} min`;
}

function fmtProjectKind(kind: MusicProject['kind']): string {
  switch (kind) {
    case 'single':
      return 'Single';
    case 'ep':
      return 'EP';
    case 'mixtape':
      return 'Mixtape';
    default:
      return 'Album';
  }
}

function TrackThumb({
  group,
  projects,
  className = 'h-full w-full',
  iconSize = 18,
}: {
  group: TrackGroup;
  projects: MusicProject[];
  className?: string;
  iconSize?: number;
}) {
  const effective = resolveEffectiveTrackCover(
    group.latestTrack,
    projects,
    group.groupKey,
    group.versions.map((v) => v.track)
  );
  const src = effective.coverDataUrl || effective.cloudCoverUrl || null;
  const gradCls = getGradientClass(
    effective.gradientId || group.latestTrack.coverGradient || getDeterministicGradientId(group.groupKey)
  );

  if (src) {
    return <img src={src} alt={group.baseTitle} className={`${className} object-cover`} />;
  }
  return (
    <div className={`${className} bg-gradient-to-br ${gradCls} flex items-center justify-center`}>
      <Disc3 size={iconSize} className="text-white/85" />
    </div>
  );
}

function MiniEqBars() {
  return (
    <span className="inline-flex items-end gap-[2px] h-3 w-3 justify-center" aria-hidden="true">
      <span className="w-[2px] h-full rounded-full bg-[#E04F42] tv-eq-bar-1" />
      <span className="w-[2px] h-full rounded-full bg-[#E04F42] tv-eq-bar-2" />
      <span className="w-[2px] h-full rounded-full bg-[#E04F42] tv-eq-bar-3" />
    </span>
  );
}

export function HomeShowcase({
  homeFilter,
  onHomeFilterChange,
  projects,
  playlists,
  trackGroups,
  favoriteGroups,
  lyricsDocs,
  drafts,
  allTracks,
  currentTrackId,
  isPlaying,
  syncingDrive,
  hasDriveSources,
  onPlayTrack,
  onTogglePlay,
  onOpenProject,
  onOpenPlaylist,
  onOpenTrack,
  onOpenLyricsDoc,
  onOpenDraft,
  onCreateProject,
  onCreateLyricsDoc,
  onCreateDraft,
  onShowAllProjects,
  onShowAllTracks,
  onShowAllLyrics,
  onShowAllDrafts,
  onOpenTrackContextMenu,
  onOpenProjectContextMenu,
  onOpenLyricsContextMenu,
  onOpenDriveManager,
  onSyncDrive,
}: HomeShowcaseProps) {
  const trackById = useMemo(() => new Map(allTracks.map((t) => [t.id, t])), [allTracks]);
  const greeting = useMemo(() => getSessionGreeting(), []);

  const getProjectTracks = (proj: MusicProject): MusicTrack[] => {
    const out: MusicTrack[] = [];
    const seen = new Set<string>();
    for (const id of proj.trackIds) {
      const trk = trackById.get(id);
      if (trk && !seen.has(trk.id)) {
        seen.add(trk.id);
        out.push(trk);
      }
    }
    return out;
  };

  const getPlaylistTracks = (pl: MusicPlaylist): MusicTrack[] =>
    pl.ownTrackIds
      .map((id) => trackById.get(id))
      .filter((t): t is MusicTrack => Boolean(t));

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status !== 'sorti'),
    [projects]
  );
  const archivedProjects = useMemo(
    () => projects.filter((p) => p.status === 'sorti'),
    [projects]
  );

  const sortedLyrics = useMemo(
    () =>
      lyricsDocs
        .filter((d) => !d.deletedAt)
        .sort(
          (a, b) =>
            new Date(b.lastModified || 0).getTime() - new Date(a.lastModified || 0).getTime()
        ),
    [lyricsDocs]
  );

  const orphanLyrics = useMemo(
    () => sortedLyrics.filter((d) => !d.linkedTrackId),
    [sortedLyrics]
  );

  const todoGroups = useMemo(
    () => trackGroups.filter((g) => g.todoTotal > 0 && g.todoDone < g.todoTotal),
    [trackGroups]
  );

  const sortedDrafts = useMemo(
    () =>
      [...drafts].sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt || 0).getTime() -
          new Date(a.updatedAt || a.createdAt || 0).getTime()
      ),
    [drafts]
  );

  const projectById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const findGroupForDraft = (draft: MusicDraft): TrackGroup | null => {
    if (draft.linkedTrackGroupKey) {
      const exact = trackGroups.find((g) => g.groupKey === draft.linkedTrackGroupKey);
      if (exact) return exact;
    }
    if (draft.linkedTrackId) {
      return trackGroups.find((g) => g.allTrackIds.includes(draft.linkedTrackId!)) || null;
    }
    return null;
  };

  const findGroupForLyrics = (doc: LyricsDoc): TrackGroup | null => {
    if (!doc.linkedTrackId) return null;
    return trackGroups.find((g) => g.allTrackIds.includes(doc.linkedTrackId!)) || null;
  };

  // Hero "Pièce Maîtresse" tailored to the selected Studio lens
  const hero = useMemo(() => {
    if (homeFilter === 'lyrics') {
      const doc = sortedLyrics[0];
      if (!doc) return null;
      return { kind: 'lyrics' as const, doc, linkedGroup: findGroupForLyrics(doc) };
    }
    if (homeFilter === 'tracks') {
      const grp = todoGroups[0] || favoriteGroups[0] || trackGroups[0];
      if (!grp) return null;
      return { kind: 'track' as const, group: grp };
    }
    const mainProj = activeProjects[0] || projects[0];
    if (mainProj) {
      return { kind: 'project' as const, project: mainProj, tracks: getProjectTracks(mainProj) };
    }
    const fallbackTrack = favoriteGroups[0] || trackGroups[0];
    if (fallbackTrack) {
      return { kind: 'track' as const, group: fallbackTrack };
    }
    const fallbackDoc = sortedLyrics[0];
    if (fallbackDoc) {
      return { kind: 'lyrics' as const, doc: fallbackDoc, linkedGroup: findGroupForLyrics(fallbackDoc) };
    }
    return null;
  }, [homeFilter, activeProjects, projects, todoGroups, favoriteGroups, trackGroups, sortedLyrics, trackById]);

  const totalStudioCount = trackGroups.length + projects.length + sortedLyrics.length;

  // ===== SECTION HEADER (EDITORIAL STUDIO STYLE) =====
  const renderSectionHeader = (
    eyebrow: string,
    title: string,
    onShowAll?: () => void,
    extraAction?: React.ReactNode
  ) => (
    <div className="flex items-end justify-between gap-2">
      <div className="min-w-0">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8C271E] dark:text-[#E56B5F] font-semibold">
          {eyebrow}
        </p>
        <h2 className="text-[17px] sm:text-lg font-bold tracking-tight text-slate-950 dark:text-zinc-50 truncate">
          {title}
        </h2>
      </div>
      <div className="flex items-center gap-2 shrink-0 pb-0.5">
        {extraAction}
        {onShowAll && (
          <button
            type="button"
            onClick={onShowAll}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-[#8C271E] dark:hover:text-[#F08B82] transition cursor-pointer"
          >
            <span>Tout voir</span>
            <ChevronRight size={13} />
          </button>
        )}
      </div>
    </div>
  );

  // ===== EDITORIAL PROJECT SLEEVE DECK =====
  const renderProjectsDeck = (
    eyebrow: string,
    title: string,
    projList: MusicProject[],
    plList: MusicPlaylist[],
    showCreateBtn = false
  ) => {
    const slicedProjs = projList.slice(0, 8);
    const slicedPls = plList.slice(0, Math.max(0, 8 - slicedProjs.length));
    if (slicedProjs.length === 0 && slicedPls.length === 0 && !showCreateBtn) return null;

    return (
      <section className="space-y-3">
        {renderSectionHeader(
          eyebrow,
          title,
          projects.length + playlists.length > 0 ? onShowAllProjects : undefined,
          showCreateBtn ? (
            <button
              type="button"
              onClick={onCreateProject}
              title="Créer un nouveau projet"
              aria-label="Créer un nouveau projet"
              className="h-7 px-2.5 rounded-full bg-[#8C271E]/10 dark:bg-[#8C271E]/22 text-[#8C271E] dark:text-[#F08B82] hover:bg-[#8C271E] hover:text-white inline-flex items-center gap-1 text-[11px] font-semibold transition cursor-pointer"
            >
              <Plus size={12} />
              <span>Nouveau</span>
            </button>
          ) : null
        )}

        {slicedProjs.length === 0 && slicedPls.length === 0 ? (
          <div className="tempo-card rounded-2xl p-6 text-center space-y-2.5">
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Aucun projet sur l’établi pour l’instant.
            </p>
            <button
              type="button"
              onClick={onCreateProject}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#8C271E] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus size={13} /> Lancer un projet
            </button>
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1.5 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {slicedProjs.map((proj) => {
              const linkedTracks = getProjectTracks(proj);
              const isPlayingProj =
                isPlaying && linkedTracks.some((t) => t.id === currentTrackId);
              const doneSteps = proj.steps.filter((s) => s.done).length;
              const totalSteps = proj.steps.length;
              const pct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;
              const durLabel = fmtTotalMinutes(linkedTracks);

              return (
                <div
                  key={proj.id}
                  onClick={() => onOpenProject(proj.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenProjectContextMenu(e, proj);
                  }}
                  className="w-[162px] sm:w-[184px] shrink-0 snap-start group cursor-pointer tempo-card rounded-2xl overflow-hidden transition hover:border-[#8C271E]/45 active:scale-[0.985]"
                >
                  <div className="relative aspect-square w-full overflow-hidden">
                    <ProjectCoverArtwork
                      title={proj.title}
                      projectCoverUrl={proj.coverDataUrl}
                      trackCoverUrls={getProjectTrackIndividualCovers(linkedTracks)}
                      gradientId={proj.coverGradient}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/65 via-black/20 to-transparent" />

                    <span className="absolute top-2.5 left-2.5 rounded-md bg-black/50 backdrop-blur-md px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-white/95">
                      {fmtProjectKind(proj.kind)}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenProjectContextMenu(e, proj);
                      }}
                      aria-label={`Options de ${proj.title}`}
                      title="Dupliquer, partager ou supprimer"
                      className="absolute top-2.5 right-2.5 h-7 w-7 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center active:scale-95 transition cursor-pointer"
                    >
                      <MoreHorizontal size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (linkedTracks.length === 0) {
                          onOpenProject(proj.id);
                          return;
                        }
                        if (isPlayingProj) onTogglePlay();
                        else onPlayTrack(linkedTracks[0], linkedTracks);
                      }}
                      aria-label={`Lire ${proj.title}`}
                      className="absolute bottom-2.5 right-2.5 h-9 w-9 rounded-full bg-[#8C271E] hover:bg-[#A32E24] text-white flex items-center justify-center shadow-lg shadow-black/40 active:scale-95 transition cursor-pointer"
                    >
                      {isPlayingProj ? (
                        <Pause size={14} fill="currentColor" />
                      ) : (
                        <Play size={14} fill="currentColor" className="ml-0.5" />
                      )}
                    </button>
                  </div>

                  <div className="p-3 space-y-1.5">
                    <p className="text-[13px] font-bold text-slate-900 dark:text-zinc-50 truncate leading-tight">
                      {proj.title}
                    </p>
                    <p className="font-mono text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                      {linkedTracks.length} son{linkedTracks.length > 1 ? 's' : ''}
                      {durLabel ? ` · ${durLabel}` : ''}
                    </p>
                    {totalSteps > 0 && (
                      <div className="pt-0.5 space-y-1">
                        <div className="h-1 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[#8C271E] dark:bg-[#E04F42]"
                          />
                        </div>
                        <p className="font-mono text-[9.5px] text-slate-400 dark:text-zinc-500">
                          {doneSteps}/{totalSteps} étapes
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {slicedPls.map((pl) => {
              const ownQueue = getPlaylistTracks(pl);
              const isPlayingPl =
                isPlaying && ownQueue.some((t) => t.id === currentTrackId);
              return (
                <div
                  key={pl.id}
                  onClick={() => onOpenPlaylist(pl.id)}
                  className="w-[162px] sm:w-[184px] shrink-0 snap-start group cursor-pointer tempo-card rounded-2xl overflow-hidden transition hover:border-[#8C271E]/45 active:scale-[0.985]"
                >
                  <div className="relative aspect-square w-full overflow-hidden">
                    <ProjectCoverArtwork
                      title={pl.title}
                      projectCoverUrl={pl.coverDataUrl}
                      trackCoverUrls={getProjectTrackIndividualCovers(ownQueue)}
                      gradientId={pl.coverGradient}
                    />
                    <span className="absolute top-2.5 left-2.5 rounded-md bg-[#8C271E]/90 backdrop-blur-md px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-white">
                      Playlist
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (ownQueue.length === 0) {
                          onOpenPlaylist(pl.id);
                          return;
                        }
                        if (isPlayingPl) onTogglePlay();
                        else onPlayTrack(ownQueue[0], ownQueue);
                      }}
                      aria-label={`Lire ${pl.title}`}
                      className="absolute bottom-2.5 right-2.5 h-9 w-9 rounded-full bg-[#8C271E] hover:bg-[#A32E24] text-white flex items-center justify-center shadow-lg shadow-black/40 active:scale-95 transition cursor-pointer"
                    >
                      {isPlayingPl ? (
                        <Pause size={14} fill="currentColor" />
                      ) : (
                        <Play size={14} fill="currentColor" className="ml-0.5" />
                      )}
                    </button>
                  </div>
                  <div className="p-3 space-y-1">
                    <p className="text-[13px] font-bold text-slate-900 dark:text-zinc-50 truncate leading-tight">
                      {pl.title}
                    </p>
                    <p className="font-mono text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                      {ownQueue.length} son{ownQueue.length > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  // ===== PRIVATE STUDIO TAPE TRACKLIST (REPLACES REPETITIVE SQUARE CAROUSEL) =====
  const renderStudioTracklist = (
    eyebrow: string,
    title: string,
    groups: TrackGroup[],
    presetFilter: 'all' | 'favorites' | 'todo',
    limit = 5
  ) => {
    const sliced = groups.slice(0, limit);
    if (sliced.length === 0) return null;
    const queue = sliced.map((g) => g.latestTrack);

    return (
      <section className="space-y-3">
        {renderSectionHeader(eyebrow, title, () => onShowAllTracks(presetFilter))}

        <div className="tempo-card rounded-2xl overflow-hidden divide-y divide-slate-200/60 dark:divide-white/[0.06]">
          {sliced.map((grp, idx) => {
            const trk = grp.latestTrack;
            const isCur = currentTrackId === trk.id;
            const playingThis = isCur && isPlaying;
            const metaParts = [
              grp.hasMultipleVersions
                ? `${grp.versions.length} versions`
                : grp.latestVersionLabel !== 'Original'
                ? grp.latestVersionLabel
                : null,
              trk.bpm ? `${trk.bpm} BPM` : null,
              trk.musicalKey || null,
              grp.todoTotal > 0 && grp.todoDone < grp.todoTotal
                ? `TODO ${grp.todoDone}/${grp.todoTotal}`
                : null,
              !grp.hasMultipleVersions && !trk.bpm ? fmtShortDate(trk.modifiedAt || trk.addedAt) : null,
            ].filter(Boolean);

            return (
              <div
                key={grp.groupKey}
                onClick={() => onOpenTrack(grp, trk.id)}
                onContextMenu={(e) => onOpenTrackContextMenu(e, grp, trk.id, null)}
                className={`flex items-center gap-3 px-3.5 py-2.5 transition cursor-pointer ${
                  isCur
                    ? 'bg-[#8C271E]/[0.08] dark:bg-[#8C271E]/[0.16]'
                    : 'hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03]'
                }`}
              >
                <div className="w-5 text-center shrink-0">
                  {playingThis ? (
                    <MiniEqBars />
                  ) : (
                    <span
                      className={`font-mono text-[11px] font-medium ${
                        isCur ? 'text-[#8C271E] dark:text-[#F08B82]' : 'text-slate-400 dark:text-zinc-500'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  )}
                </div>

                <div className="h-11 w-11 rounded-lg overflow-hidden border border-slate-200/70 dark:border-white/10 shrink-0 shadow-xs">
                  <TrackThumb group={grp} projects={projects} iconSize={16} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p
                      className={`text-[13.5px] font-semibold truncate leading-snug ${
                        isCur
                          ? 'text-[#8C271E] dark:text-[#F08B82]'
                          : 'text-slate-900 dark:text-zinc-100'
                      }`}
                    >
                      {grp.baseTitle}
                    </p>
                    {grp.isFavorite && (
                      <Star size={11} className="text-amber-400 shrink-0" fill="currentColor" />
                    )}
                  </div>
                  <p className="font-mono text-[10.5px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                    {metaParts.join(' · ') || 'Morceau'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isCur) onTogglePlay();
                    else onPlayTrack(trk, queue);
                  }}
                  aria-label={playingThis ? 'Pause' : `Lire ${grp.baseTitle}`}
                  className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer ${
                    isCur
                      ? 'bg-[#8C271E] text-white shadow-sm shadow-[#8C271E]/30'
                      : 'bg-slate-900/[0.06] dark:bg-white/[0.07] text-slate-800 dark:text-zinc-100 hover:bg-[#8C271E] hover:text-white'
                  }`}
                >
                  {playingThis ? (
                    <Pause size={13} fill="currentColor" />
                  ) : (
                    <Play size={13} fill="currentColor" className="ml-0.5" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  // ===== RECENT DRAFTS (BROUILLONS RÉCENTS — CLICKABLE LIKE SONGS) =====
  const renderRecentDraftsSection = (limit = 5) => {
    const sliced = sortedDrafts.slice(0, limit);

    return (
      <section className="space-y-3">
        {renderSectionHeader(
          'En préparation',
          'Brouillons récents',
          sortedDrafts.length > 0 ? onShowAllDrafts : undefined,
          <button
            type="button"
            onClick={onCreateDraft}
            title="Créer un nouveau brouillon"
            aria-label="Créer un nouveau brouillon"
            className="h-7 px-2.5 rounded-full bg-[#8C271E]/10 dark:bg-[#8C271E]/22 text-[#8C271E] dark:text-[#F08B82] hover:bg-[#8C271E] hover:text-white inline-flex items-center gap-1 text-[11px] font-semibold transition cursor-pointer"
          >
            <Plus size={12} />
            <span>Nouveau</span>
          </button>
        )}

        {sliced.length === 0 ? (
          <div className="tempo-card rounded-2xl p-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                Aucun brouillon récent
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Assemble tes références en un brouillon et relie-le à un son ou un projet.
              </p>
            </div>
            <button
              type="button"
              onClick={onCreateDraft}
              className="inline-flex items-center gap-1 rounded-full bg-[#8C271E] text-white px-3.5 py-2 text-xs font-semibold shrink-0 cursor-pointer"
            >
              <Plus size={12} /> Créer
            </button>
          </div>
        ) : (
          <div className="tempo-card rounded-2xl overflow-hidden divide-y divide-slate-200/60 dark:divide-white/[0.06]">
            {sliced.map((draft, idx) => {
              const linkedGrp = findGroupForDraft(draft);
              const linkedProj = draft.linkedProjectId
                ? projectById.get(draft.linkedProjectId) || null
                : null;
              const statusMeta = DRAFT_STATUS_META[draft.status];
              const isCur = Boolean(linkedGrp && currentTrackId === linkedGrp.latestTrack.id);
              const playingThis = isCur && isPlaying;

              const uniqueRoles = Array.from(
                new Set(draft.referenceSlots.map((s) => REFERENCE_ASPECT_META[s.role].shortLabel))
              );
              const metaParts = [
                draft.referenceSlots.length > 0
                  ? `${draft.referenceSlots.length} réf${draft.referenceSlots.length > 1 ? 's' : ''}${
                      uniqueRoles.length > 0 ? ` (${uniqueRoles.slice(0, 3).join(', ')})` : ''
                    }`
                  : null,
                linkedProj ? linkedProj.title : null,
                linkedGrp ? linkedGrp.baseTitle : null,
                fmtShortDate(draft.updatedAt || draft.createdAt),
              ].filter(Boolean);

              return (
                <div
                  key={draft.id}
                  onClick={() => onOpenDraft(draft.id)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 transition cursor-pointer ${
                    isCur
                      ? 'bg-[#8C271E]/[0.08] dark:bg-[#8C271E]/[0.16]'
                      : 'hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="w-5 text-center shrink-0">
                    {playingThis ? (
                      <MiniEqBars />
                    ) : (
                      <span
                        className={`font-mono text-[11px] font-medium ${
                          isCur
                            ? 'text-[#8C271E] dark:text-[#F08B82]'
                            : 'text-slate-400 dark:text-zinc-500'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    )}
                  </div>

                  {linkedGrp ? (
                    <div className="h-11 w-11 rounded-lg overflow-hidden border border-slate-200/70 dark:border-white/10 shrink-0 shadow-xs">
                      <TrackThumb group={linkedGrp} projects={projects} iconSize={16} />
                    </div>
                  ) : (
                    <div className="h-11 w-11 rounded-lg bg-[#8C271E]/12 dark:bg-[#8C271E]/22 border border-[#8C271E]/20 text-[#8C271E] dark:text-[#F08B82] flex items-center justify-center shrink-0">
                      <Layers size={17} />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p
                        className={`text-[13.5px] font-semibold truncate leading-snug ${
                          isCur
                            ? 'text-[#8C271E] dark:text-[#F08B82]'
                            : 'text-slate-900 dark:text-zinc-100'
                        }`}
                      >
                        {draft.title || 'Sans titre'}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.2 text-[9px] font-semibold shrink-0 ${statusMeta.badgeClass}`}
                      >
                        <span className={`h-1 w-1 rounded-full ${statusMeta.dotClass}`} />
                        {statusMeta.label}
                      </span>
                    </div>
                    <p className="font-mono text-[10.5px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {metaParts.join(' · ') || 'Brouillon'}
                    </p>
                  </div>

                  {linkedGrp ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isCur) onTogglePlay();
                        else onPlayTrack(linkedGrp.latestTrack, [linkedGrp.latestTrack]);
                      }}
                      aria-label={playingThis ? 'Pause' : `Lire ${linkedGrp.baseTitle}`}
                      className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer ${
                        isCur
                          ? 'bg-[#8C271E] text-white shadow-sm shadow-[#8C271E]/30'
                          : 'bg-slate-900/[0.06] dark:bg-white/[0.07] text-slate-800 dark:text-zinc-100 hover:bg-[#8C271E] hover:text-white'
                      }`}
                    >
                      {playingThis ? (
                        <Pause size={13} fill="currentColor" />
                      ) : (
                        <Play size={13} fill="currentColor" className="ml-0.5" />
                      )}
                    </button>
                  ) : (
                    <ChevronRight size={15} className="text-slate-400 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  // ===== CURATED FAVORITES COMPACT STRIP =====
  const renderFavoritesStrip = (groups: TrackGroup[]) => {
    const sliced = groups.slice(0, 8);
    if (sliced.length === 0) return null;
    const queue = sliced.map((g) => g.latestTrack);

    return (
      <section className="space-y-3">
        {renderSectionHeader('Sélection', 'Coups de cœur', () => onShowAllTracks('favorites'))}

        <div className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-1 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {sliced.map((grp) => {
            const trk = grp.latestTrack;
            const isCur = currentTrackId === trk.id;
            const playingThis = isCur && isPlaying;
            return (
              <div
                key={grp.groupKey}
                onClick={() => onOpenTrack(grp, trk.id)}
                onContextMenu={(e) => onOpenTrackContextMenu(e, grp, trk.id, null)}
                className={`w-[220px] sm:w-[238px] shrink-0 snap-start rounded-2xl p-2.5 flex items-center gap-3 border transition cursor-pointer active:scale-[0.985] ${
                  isCur
                    ? 'bg-[#8C271E]/12 dark:bg-[#8C271E]/22 border-[#8C271E]/45'
                    : 'bg-gradient-to-br from-amber-500/[0.06] via-[var(--surface)] to-[#8C271E]/[0.05] dark:from-amber-500/[0.07] dark:via-[#161111] dark:to-[#8C271E]/[0.12] border-amber-500/20 dark:border-white/[0.08] hover:border-[#8C271E]/40'
                }`}
              >
                <div className="relative h-12 w-12 rounded-xl overflow-hidden shrink-0 shadow-sm border border-black/10 dark:border-white/10">
                  <TrackThumb group={grp} projects={projects} iconSize={18} />
                  <span className="absolute top-1 left-1 h-4 w-4 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-amber-400">
                    <Star size={8} fill="currentColor" />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-xs font-bold truncate ${
                      isCur ? 'text-[#8C271E] dark:text-[#F08B82]' : 'text-slate-900 dark:text-zinc-100'
                    }`}
                  >
                    {grp.baseTitle}
                  </p>
                  <p className="font-mono text-[10px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                    {grp.hasMultipleVersions
                      ? `${grp.versions.length} versions`
                      : fmtShortDate(trk.modifiedAt || trk.addedAt) || 'Favori'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isCur) onTogglePlay();
                    else onPlayTrack(trk, queue);
                  }}
                  aria-label={playingThis ? 'Pause' : `Lire ${grp.baseTitle}`}
                  className="h-8 w-8 rounded-full bg-[#8C271E] text-white flex items-center justify-center shrink-0 shadow-xs active:scale-95 transition cursor-pointer"
                >
                  {playingThis ? (
                    <Pause size={12} fill="currentColor" />
                  ) : (
                    <Play size={12} fill="currentColor" className="ml-0.5" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  // ===== AUTHENTIC WRITER'S NOTEBOOK LYRICS DECK =====
  const renderLyricsNotebook = (
    eyebrow: string,
    title: string,
    docs: LyricsDoc[],
    showCreateBtn = false
  ) => {
    const sliced = docs.slice(0, 8);
    if (sliced.length === 0 && !showCreateBtn) return null;

    return (
      <section className="space-y-3">
        {renderSectionHeader(
          eyebrow,
          title,
          sortedLyrics.length > 0 ? onShowAllLyrics : undefined,
          showCreateBtn ? (
            <button
              type="button"
              onClick={onCreateLyricsDoc}
              title="Nouveau texte"
              aria-label="Nouveau texte"
              className="h-7 px-2.5 rounded-full bg-[#8C271E]/10 dark:bg-[#8C271E]/22 text-[#8C271E] dark:text-[#F08B82] hover:bg-[#8C271E] hover:text-white inline-flex items-center gap-1 text-[11px] font-semibold transition cursor-pointer"
            >
              <Feather size={11} />
              <span>Écrire</span>
            </button>
          ) : null
        )}

        {sliced.length === 0 ? (
          <div className="tempo-card rounded-2xl p-6 text-center space-y-2.5">
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Ton carnet d’écriture est encore vierge.
            </p>
            <button
              type="button"
              onClick={onCreateLyricsDoc}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#8C271E] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Feather size={12} /> Ouvrir une page
            </button>
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1.5 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {sliced.map((doc) => {
              const st = LYRICS_STATUS_META[doc.status || 1];
              const preview = stripLyricsPreview(doc.content, 4);
              const linkedGrp = findGroupForLyrics(doc);

              return (
                <div
                  key={doc.id}
                  onClick={() => onOpenLyricsDoc(doc.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenLyricsContextMenu(e, doc);
                  }}
                  className="w-[232px] sm:w-[254px] shrink-0 snap-start group cursor-pointer rounded-2xl border border-[#8C271E]/15 dark:border-white/[0.08] border-l-[3px] border-l-[#8C271E] bg-[#fcf9f6] dark:bg-[#171212] p-4 flex flex-col justify-between gap-3.5 shadow-sm hover:border-[#8C271E]/45 active:scale-[0.985] transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${st.badge}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                      {st.label}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                        {fmtShortDate(doc.lastModified)}
                      </span>
                      {linkedGrp && (
                        <div className="h-6 w-6 rounded-md overflow-hidden border border-black/10 dark:border-white/15 shrink-0">
                          <TrackThumb group={linkedGrp} projects={projects} iconSize={10} />
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="text-[12.5px] leading-[1.6] text-slate-700 dark:text-zinc-300 line-clamp-4 whitespace-pre-line italic font-normal min-h-[5.2rem]">
                    {preview || 'Page blanche — pose tes premières mesures…'}
                  </p>

                  <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate">
                        {doc.title || 'Sans titre'}
                      </p>
                      <p className="font-mono text-[10px] text-slate-400 dark:text-zinc-500 truncate">
                        {linkedGrp ? `Lié à ${linkedGrp.baseTitle}` : 'Texte libre'}
                      </p>
                    </div>
                    <ArrowUpRight
                      size={14}
                      className="text-slate-400 group-hover:text-[#8C271E] dark:group-hover:text-[#F08B82] shrink-0 transition"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  // ===== OPEN TODO STUDIO CHECKLIST BLOCK =====
  const renderTodoPulse = () => {
    const sliced = todoGroups.slice(0, 3);
    if (sliced.length === 0) return null;

    return (
      <section className="space-y-3">
        {renderSectionHeader('Chantiers', 'À peaufiner', () => onShowAllTracks('todo'))}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {sliced.map((grp) => {
            const trk = grp.latestTrack;
            const pct = grp.todoTotal > 0 ? Math.round((grp.todoDone / grp.todoTotal) * 100) : 0;
            const remaining = grp.todoTotal - grp.todoDone;
            return (
              <button
                key={grp.groupKey}
                type="button"
                onClick={() => onOpenTrack(grp, trk.id)}
                className="tempo-card rounded-2xl p-3.5 text-left space-y-2.5 hover:border-[#8C271E]/45 active:scale-[0.985] transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="h-10 w-10 rounded-lg overflow-hidden shrink-0 border border-black/10 dark:border-white/10">
                    <TrackThumb group={grp} projects={projects} iconSize={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate">
                      {grp.baseTitle}
                    </p>
                    <p className="font-mono text-[10px] text-[#8C271E] dark:text-[#F08B82] flex items-center gap-1 mt-0.5">
                      <ListChecks size={10} />
                      <span>
                        {remaining} tâche{remaining > 1 ? 's' : ''} restante{remaining > 1 ? 's' : ''}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                  <div
                    style={{ width: `${Math.max(8, pct)}%` }}
                    className="h-full rounded-full bg-[#8C271E] dark:bg-[#E04F42]"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-6">
      {/* ================= STUDIO SESSION OPENER + EDITORIAL FILTER RAIL ================= */}
      <div className="space-y-3.5">
        <div className="flex items-end justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h1 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-slate-950 dark:text-zinc-50 leading-none">
              {greeting.title}
            </h1>
            {totalStudioCount > 0 && (
              <p className="font-mono text-[11px] text-slate-500 dark:text-zinc-400 pt-1">
                {projects.length} projet{projects.length > 1 ? 's' : ''} · {trackGroups.length} son
                {trackGroups.length > 1 ? 's' : ''} · {sortedLyrics.length} texte
                {sortedLyrics.length > 1 ? 's' : ''}
              </p>
            )}
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#8C271E]/10 dark:bg-[#8C271E]/22 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8C271E] dark:text-[#F08B82] shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8C271E] dark:bg-[#E04F42]" />
            {greeting.cue}
          </span>
        </div>

        {/* Understated Studio Segment Tabs (replaces Spotify pills!) */}
        <div className="inline-flex w-full sm:w-auto items-center rounded-xl bg-slate-900/[0.045] dark:bg-white/[0.045] p-1 border border-slate-200/70 dark:border-white/[0.06]">
          {FILTER_TABS.map((tab) => {
            const active = homeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onHomeFilterChange(tab.id)}
                className={`flex-1 sm:flex-none rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#221919] text-[#8C271E] dark:text-[#F08B82] shadow-xs ring-1 ring-black/[0.04] dark:ring-[#8C271E]/35'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty Sync State */}
      {totalStudioCount === 0 && syncingDrive && <TrackCardSkeletonGrid count={6} />}

      {totalStudioCount === 0 && !syncingDrive && (
        <div className="tempo-card rounded-3xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800 dark:text-zinc-100">
            Ton studio Rodwav est prêt.
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto">
            {!hasDriveSources
              ? 'Connecte ton dossier Google Drive pour retrouver tous tes sons, versions, projets et textes ici.'
              : 'Aucun son trouvé dans tes dossiers connectés pour le moment.'}
          </p>
          <button
            type="button"
            onClick={() => (!hasDriveSources ? onOpenDriveManager() : onSyncDrive())}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#8C271E] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw size={13} />
            {!hasDriveSources ? 'Connecter Google Drive' : 'Synchroniser Google Drive'}
          </button>
        </div>
      )}

      {/* ================= HERO "PIÈCE MAÎTRESSE" — ATMOSPHERIC STUDIO ANCHOR ================= */}
      {hero && (
        <section>
          {hero.kind === 'project' &&
            (() => {
              const p = hero.project;
              const trks = hero.tracks;
              const isPlayingProj = isPlaying && trks.some((t) => t.id === currentTrackId);
              const doneSteps = p.steps.filter((s) => s.done).length;
              const totalSteps = p.steps.length;
              const pct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;
              const durLabel = fmtTotalMinutes(trks);
              const trackCovers = getProjectTrackIndividualCovers(trks);
              const ambientCover = p.coverDataUrl || trackCovers[0] || null;

              return (
                <div
                  onClick={() => onOpenProject(p.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenProjectContextMenu(e, p);
                  }}
                  className="relative rounded-3xl overflow-hidden border border-[#8C271E]/25 dark:border-[#8C271E]/35 bg-[#161010] text-white shadow-xl shadow-[#8C271E]/10 dark:shadow-black/50 cursor-pointer group"
                >
                  {/* Atmospheric Cover Bleed */}
                  {ambientCover ? (
                    <img
                      src={ambientCover}
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover scale-125 blur-3xl opacity-45"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${getGradientClass(p.coverGradient)} opacity-60`}
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#160f0f]/80 via-[#120d0d]/82 to-[#0b0808]/95"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-[#E04F42] via-[#8C271E] to-transparent"
                  />

                  <div className="relative z-10 p-4 sm:p-6 space-y-4">
                    {/* Top Eyebrow Row */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F08B82]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#E04F42] animate-pulse" />
                        Pièce maîtresse · {fmtProjectKind(p.kind)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenProjectContextMenu(e, p);
                        }}
                        aria-label={`Options de ${p.title}`}
                        title="Dupliquer, partager ou supprimer"
                        className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/18 text-white/85 flex items-center justify-center active:scale-95 transition cursor-pointer"
                      >
                        <MoreHorizontal size={15} />
                      </button>
                    </div>

                    {/* Main Cover + Info */}
                    <div className="flex items-center gap-4 sm:gap-5">
                      <div className="h-24 w-24 sm:h-32 sm:w-32 rounded-2xl overflow-hidden shadow-2xl shadow-black/60 ring-1 ring-white/15 shrink-0 transition group-hover:scale-[1.02]">
                        <ProjectCoverArtwork
                          title={p.title}
                          projectCoverUrl={p.coverDataUrl}
                          trackCoverUrls={trackCovers}
                          gradientId={p.coverGradient}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-tight truncate">
                          {p.title}
                        </h2>
                        <p className="font-mono text-[11px] text-zinc-300/85 truncate">
                          {trks.length} titre{trks.length > 1 ? 's' : ''}
                          {durLabel ? ` · ${durLabel}` : ''}
                          {totalSteps > 0 ? ` · ${doneSteps}/${totalSteps} TODO` : ''}
                        </p>

                        {/* Action Row */}
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (trks.length === 0) {
                                onOpenProject(p.id);
                                return;
                              }
                              if (isPlayingProj) onTogglePlay();
                              else onPlayTrack(trks[0], trks);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full bg-white text-zinc-950 hover:bg-zinc-100 px-4 py-2 text-xs font-bold shadow-md active:scale-95 transition cursor-pointer"
                          >
                            {isPlayingProj ? (
                              <>
                                <Pause size={13} fill="currentColor" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play size={13} fill="currentColor" className="ml-0.5" />
                                <span>Écouter</span>
                              </>
                            )}
                          </button>

                          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/16 border border-white/10 px-3 py-2 text-xs font-semibold text-white/90 transition">
                            <span>Ouvrir</span>
                            <ArrowUpRight size={13} />
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Tracklist Preview Strip OR Progress Bar */}
                    {(trks.length > 0 || totalSteps > 0) && (
                      <div className="pt-3 border-t border-white/10 space-y-2.5">
                        {trks.length > 0 && (
                          <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                            {trks.slice(0, 4).map((trk, i) => {
                              const active = currentTrackId === trk.id;
                              return (
                                <button
                                  key={trk.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (active) onTogglePlay();
                                    else onPlayTrack(trk, trks);
                                  }}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] shrink-0 transition cursor-pointer ${
                                    active
                                      ? 'bg-[#8C271E] text-white font-semibold'
                                      : 'bg-white/[0.07] hover:bg-white/[0.14] text-zinc-200'
                                  }`}
                                >
                                  <span className="font-mono text-[10px] opacity-65">
                                    {String(i + 1).padStart(2, '0')}
                                  </span>
                                  <span className="max-w-[130px] truncate">
                                    {trk.manualGroupTitle || trk.title}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {totalSteps > 0 && (
                          <div className="flex items-center gap-2.5">
                            <div className="flex-1 h-1 rounded-full bg-white/12 overflow-hidden">
                              <div
                                style={{ width: `${pct}%` }}
                                className="h-full rounded-full bg-gradient-to-r from-[#8C271E] to-[#F08B82]"
                              />
                            </div>
                            <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                              {pct}%
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

          {hero.kind === 'track' &&
            (() => {
              const grp = hero.group;
              const trk = grp.latestTrack;
              const isCur = currentTrackId === trk.id;
              const playingThis = isCur && isPlaying;
              const eff = resolveEffectiveTrackCover(
                trk,
                projects,
                grp.groupKey,
                grp.versions.map((v) => v.track)
              );
              const ambientCover = eff.coverDataUrl || eff.cloudCoverUrl || null;

              return (
                <div
                  onClick={() => onOpenTrack(grp, trk.id)}
                  onContextMenu={(e) => onOpenTrackContextMenu(e, grp, trk.id, null)}
                  className="relative rounded-3xl overflow-hidden border border-[#8C271E]/25 dark:border-[#8C271E]/35 bg-[#161010] text-white shadow-xl cursor-pointer group"
                >
                  {ambientCover && (
                    <img
                      src={ambientCover}
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover scale-125 blur-3xl opacity-45"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#160f0f]/82 via-[#120d0d]/85 to-[#0b0808]/95"
                  />
                  <div className="relative z-10 p-4 sm:p-6 flex items-center gap-4 sm:gap-5">
                    <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/15 shrink-0">
                      <TrackThumb group={grp} projects={projects} iconSize={28} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F08B82]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#E04F42]" />
                        {grp.todoTotal > grp.todoDone ? 'Priorité studio' : 'En rotation'}
                      </span>
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                        {grp.baseTitle}
                      </h2>
                      <p className="font-mono text-[11px] text-zinc-300/85 truncate">
                        {[
                          grp.hasMultipleVersions
                            ? `${grp.versions.length} versions`
                            : grp.latestVersionLabel,
                          trk.bpm ? `${trk.bpm} BPM` : null,
                          trk.musicalKey || null,
                          grp.todoTotal > 0 ? `TODO ${grp.todoDone}/${grp.todoTotal}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isCur) onTogglePlay();
                            else onPlayTrack(trk);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white text-zinc-950 px-4 py-2 text-xs font-bold shadow-md active:scale-95 transition cursor-pointer"
                        >
                          {playingThis ? (
                            <>
                              <Pause size={13} fill="currentColor" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play size={13} fill="currentColor" className="ml-0.5" />
                              <span>Écouter</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

          {hero.kind === 'lyrics' &&
            (() => {
              const doc = hero.doc;
              const preview = stripLyricsPreview(doc.content, 5);
              return (
                <div
                  onClick={() => onOpenLyricsDoc(doc.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenLyricsContextMenu(e, doc);
                  }}
                  className="rounded-3xl border border-[#8C271E]/25 dark:border-[#8C271E]/35 border-l-4 border-l-[#8C271E] bg-[#fcf9f6] dark:bg-[#171111] p-5 sm:p-6 space-y-3.5 shadow-lg cursor-pointer hover:border-[#8C271E]/50 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8C271E] dark:text-[#F08B82]">
                      <Feather size={11} />
                      Reprendre l’écriture
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-400 dark:text-zinc-500">
                      {fmtShortDate(doc.lastModified)}
                    </span>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="min-w-0 flex-1 space-y-2">
                      <h2 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white truncate">
                        {doc.title || 'Sans titre'}
                      </h2>
                      <p className="text-[13px] leading-[1.65] text-slate-600 dark:text-zinc-300 italic whitespace-pre-line line-clamp-5">
                        {preview || 'Page blanche — continue ton texte…'}
                      </p>
                    </div>
                    {hero.linkedGroup ? (
                      <div className="h-16 w-16 rounded-xl overflow-hidden border border-black/10 dark:border-white/15 shrink-0 shadow-md">
                        <TrackThumb group={hero.linkedGroup} projects={projects} iconSize={20} />
                      </div>
                    ) : (
                      <div className="h-12 w-12 rounded-xl bg-[#8C271E]/12 dark:bg-[#8C271E]/22 text-[#8C271E] dark:text-[#F08B82] flex items-center justify-center shrink-0">
                        <FileText size={20} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
        </section>
      )}

      {/* ================= VARIED EDITORIAL STUDIO BODY ================= */}
      {homeFilter === 'all' && (
        <div className="space-y-7">
          {renderProjectsDeck('Sur l’établi', 'Projets & Playlists', projects, playlists, true)}
          {renderRecentDraftsSection(5)}
          {renderStudioTracklist('Écoute studio', 'Derniers sons', trackGroups, 'all', 5)}
          {renderLyricsNotebook('Écriture', 'Carnet de textes', sortedLyrics, true)}
          {renderFavoritesStrip(favoriteGroups)}
          {renderTodoPulse()}
        </div>
      )}

      {homeFilter === 'projects' && (
        <div className="space-y-7">
          {renderProjectsDeck('En studio', 'Projets en cours', activeProjects, [], true)}
          {(playlists.length > 0 || archivedProjects.length > 0) &&
            renderProjectsDeck('Archives & Sélections', 'Playlists & Sortis', archivedProjects, playlists, false)}
        </div>
      )}

      {homeFilter === 'tracks' && (
        <div className="space-y-7">
          {renderTodoPulse()}
          {renderFavoritesStrip(favoriteGroups)}
          {renderStudioTracklist('Bibliothèque', 'Derniers sons', trackGroups, 'all', 8)}
        </div>
      )}

      {homeFilter === 'lyrics' && (
        <div className="space-y-7">
          {renderLyricsNotebook('Écriture', 'Textes récents', sortedLyrics, true)}
          {orphanLyrics.length > 0 &&
            renderLyricsNotebook('Brouillons', 'Textes libres (sans son)', orphanLyrics, false)}
        </div>
      )}
    </div>
  );
}
