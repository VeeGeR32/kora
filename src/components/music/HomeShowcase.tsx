import React, { useMemo } from 'react';
import {
  ChevronRight,
  Disc3,
  FileText,
  ListMusic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Star,
} from 'lucide-react';
import type { LyricsDoc, MusicProject, MusicTrack, MusicPlaylist } from '../../types';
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
  onCreateProject: () => void;
  onCreateLyricsDoc: () => void;
  onShowAllProjects: () => void;
  onShowAllTracks: (presetFilter?: 'all' | 'favorites' | 'todo') => void;
  onShowAllLyrics: () => void;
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

const FILTER_PILLS: { id: HomeFilter; label: string }[] = [
  { id: 'all', label: 'Tout' },
  { id: 'projects', label: 'Projets' },
  { id: 'tracks', label: 'Sons' },
  { id: 'lyrics', label: 'Textes' },
];

function stripLyricsPreview(raw: string): string {
  return (raw || '')
    .replace(/\[[^\]]+\]/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 4)
    .join('\n');
}

function fmtShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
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

type QuickTileItem =
  | { kind: 'project'; id: string; project: MusicProject; tracks: MusicTrack[] }
  | { kind: 'playlist'; id: string; playlist: MusicPlaylist; tracks: MusicTrack[] }
  | { kind: 'track'; id: string; group: TrackGroup }
  | { kind: 'lyrics'; id: string; doc: LyricsDoc; linkedGroup: TrackGroup | null };

export function HomeShowcase({
  homeFilter,
  onHomeFilterChange,
  projects,
  playlists,
  trackGroups,
  favoriteGroups,
  lyricsDocs,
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
  onCreateProject,
  onCreateLyricsDoc,
  onShowAllProjects,
  onShowAllTracks,
  onShowAllLyrics,
  onOpenTrackContextMenu,
  onOpenProjectContextMenu,
  onOpenLyricsContextMenu,
  onOpenDriveManager,
  onSyncDrive,
}: HomeShowcaseProps) {
  const trackById = useMemo(() => new Map(allTracks.map((t) => [t.id, t])), [allTracks]);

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

  const findGroupForLyrics = (doc: LyricsDoc): TrackGroup | null => {
    if (!doc.linkedTrackId) return null;
    return trackGroups.find((g) => g.allTrackIds.includes(doc.linkedTrackId!)) || null;
  };

  // ===== BLOCK 1: 2×4 SPOTIFY QUICK-ACCESS GRID (MAX 8 COMPACT TILES) =====
  const quickTiles = useMemo<QuickTileItem[]>(() => {
    const items: QuickTileItem[] = [];
    if (homeFilter === 'projects') {
      for (const p of [...activeProjects, ...archivedProjects]) {
        if (items.length >= 8) break;
        items.push({ kind: 'project', id: `p_${p.id}`, project: p, tracks: getProjectTracks(p) });
      }
      for (const pl of playlists) {
        if (items.length >= 8) break;
        items.push({ kind: 'playlist', id: `pl_${pl.id}`, playlist: pl, tracks: getPlaylistTracks(pl) });
      }
      return items;
    }

    if (homeFilter === 'tracks') {
      const seen = new Set<string>();
      for (const g of [...favoriteGroups, ...trackGroups]) {
        if (items.length >= 8) break;
        if (seen.has(g.groupKey)) continue;
        seen.add(g.groupKey);
        items.push({ kind: 'track', id: `t_${g.groupKey}`, group: g });
      }
      return items;
    }

    if (homeFilter === 'lyrics') {
      for (const doc of sortedLyrics.slice(0, 8)) {
        items.push({
          kind: 'lyrics',
          id: `l_${doc.id}`,
          doc,
          linkedGroup: findGroupForLyrics(doc),
        });
      }
      return items;
    }

    // Default 'all': smart mix of top active Projects (up to 4) + Favorite & Recent Tracks (up to 8 total)
    const topProjects = activeProjects.length > 0 ? activeProjects : projects;
    for (const p of topProjects.slice(0, 4)) {
      items.push({ kind: 'project', id: `p_${p.id}`, project: p, tracks: getProjectTracks(p) });
    }
    const seenTracks = new Set<string>();
    for (const g of [...favoriteGroups, ...trackGroups]) {
      if (items.length >= 8) break;
      if (seenTracks.has(g.groupKey)) continue;
      seenTracks.add(g.groupKey);
      items.push({ kind: 'track', id: `t_${g.groupKey}`, group: g });
    }
    if (items.length < 8) {
      for (const doc of sortedLyrics) {
        if (items.length >= 8) break;
        items.push({
          kind: 'lyrics',
          id: `l_${doc.id}`,
          doc,
          linkedGroup: findGroupForLyrics(doc),
        });
      }
    }
    return items;
  }, [homeFilter, projects, activeProjects, archivedProjects, playlists, favoriteGroups, trackGroups, sortedLyrics, trackById]);

  // ===== BLOCK 2: FEATURED SPOTLIGHT WIDE CARD =====
  const spotlight = useMemo(() => {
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

  // ===== HORIZONTAL CAROUSEL RENDERERS =====
  const renderShelfHeader = (
    title: string,
    onShowAll?: () => void,
    extraAction?: React.ReactNode
  ) => (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-[15px] sm:text-base font-bold tracking-tight text-slate-900 dark:text-zinc-50 truncate">
        {title}
      </h2>
      <div className="flex items-center gap-2 shrink-0">
        {extraAction}
        {onShowAll && (
          <button
            type="button"
            onClick={onShowAll}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-[#8C271E] dark:hover:text-[#F08B82] transition cursor-pointer"
          >
            <span>Tout afficher</span>
            <ChevronRight size={13} />
          </button>
        )}
      </div>
    </div>
  );

  const renderProjectsCarousel = (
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
        {renderShelfHeader(
          title,
          projects.length + playlists.length > 0 ? onShowAllProjects : undefined,
          showCreateBtn ? (
            <button
              type="button"
              onClick={onCreateProject}
              title="Créer un nouveau projet"
              aria-label="Créer un nouveau projet"
              className="h-7 w-7 rounded-full bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-[#8C271E] hover:text-white inline-flex items-center justify-center transition cursor-pointer"
            >
              <Plus size={14} />
            </button>
          ) : null
        )}

        {slicedProjs.length === 0 && slicedPls.length === 0 ? (
          <div className="tempo-card rounded-2xl p-6 text-center space-y-2.5">
            <p className="text-xs text-slate-400">
              Aucun projet pour l’instant.
            </p>
            <button
              type="button"
              onClick={onCreateProject}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#8C271E] text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus size={13} /> Créer un projet
            </button>
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {slicedProjs.map((proj) => {
              const linkedTracks = getProjectTracks(proj);
              const isPlayingProj =
                isPlaying && linkedTracks.some((t) => t.id === currentTrackId);
              return (
                <div
                  key={proj.id}
                  onClick={() => onOpenProject(proj.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenProjectContextMenu(e, proj);
                  }}
                  className="w-[144px] sm:w-[168px] shrink-0 snap-start group cursor-pointer space-y-2"
                >
                  <div className="relative aspect-square w-full rounded-2xl overflow-hidden shadow-md border border-slate-200/70 dark:border-white/[0.08] transition group-hover:scale-[1.02] group-active:scale-[0.98]">
                    <ProjectCoverArtwork
                      title={proj.title}
                      projectCoverUrl={proj.coverDataUrl}
                      trackCoverUrls={getProjectTrackIndividualCovers(linkedTracks)}
                      gradientId={proj.coverGradient}
                    />
                    <span className="absolute top-2 left-2 rounded-full bg-black/45 backdrop-blur-md px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white">
                      {proj.kind}
                    </span>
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
                      className="absolute bottom-2 right-2 h-9 w-9 rounded-full bg-[#8C271E]/95 hover:bg-[#8C271E] text-white flex items-center justify-center shadow-lg active:scale-95 transition cursor-pointer"
                    >
                      {isPlayingProj ? (
                        <Pause size={14} fill="currentColor" />
                      ) : (
                        <Play size={14} fill="currentColor" className="ml-0.5" />
                      )}
                    </button>
                  </div>
                  <div className="px-0.5">
                    <p className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {proj.title}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-zinc-500 truncate">
                      {linkedTracks.length} son{linkedTracks.length > 1 ? 's' : ''}
                    </p>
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
                  className="w-[144px] sm:w-[168px] shrink-0 snap-start group cursor-pointer space-y-2"
                >
                  <div className="relative aspect-square w-full rounded-2xl overflow-hidden shadow-md border border-slate-200/70 dark:border-white/[0.08] transition group-hover:scale-[1.02] group-active:scale-[0.98]">
                    <ProjectCoverArtwork
                      title={pl.title}
                      projectCoverUrl={pl.coverDataUrl}
                      trackCoverUrls={getProjectTrackIndividualCovers(ownQueue)}
                      gradientId={pl.coverGradient}
                    />
                    <span className="absolute top-2 left-2 rounded-full bg-[#8C271E]/85 backdrop-blur-md px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white">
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
                      className="absolute bottom-2 right-2 h-9 w-9 rounded-full bg-[#8C271E]/95 hover:bg-[#8C271E] text-white flex items-center justify-center shadow-lg active:scale-95 transition cursor-pointer"
                    >
                      {isPlayingPl ? (
                        <Pause size={14} fill="currentColor" />
                      ) : (
                        <Play size={14} fill="currentColor" className="ml-0.5" />
                      )}
                    </button>
                  </div>
                  <div className="px-0.5">
                    <p className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {pl.title}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-zinc-500 truncate">
                      Playlist · {ownQueue.length} son{ownQueue.length > 1 ? 's' : ''}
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

  const renderTracksCarousel = (
    title: string,
    groups: TrackGroup[],
    presetFilter: 'all' | 'favorites' | 'todo'
  ) => {
    const sliced = groups.slice(0, 10);
    if (sliced.length === 0) return null;
    const queue = sliced.map((g) => g.latestTrack);

    return (
      <section className="space-y-3">
        {renderShelfHeader(title, () => onShowAllTracks(presetFilter))}

        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {sliced.map((grp) => {
            const trk = grp.latestTrack;
            const isCur = currentTrackId === trk.id;
            const playingThis = isCur && isPlaying;

            return (
              <div
                key={grp.groupKey}
                onClick={() => onOpenTrack(grp, trk.id)}
                onContextMenu={(e) => onOpenTrackContextMenu(e, grp, trk.id, null)}
                className="w-[144px] sm:w-[168px] shrink-0 snap-start group cursor-pointer space-y-2"
              >
                <div
                  className={`relative aspect-square w-full rounded-2xl overflow-hidden shadow-md border transition group-hover:scale-[1.02] group-active:scale-[0.98] ${
                    isCur
                      ? 'border-[#8C271E] ring-1 ring-[#8C271E]/50'
                      : 'border-slate-200/70 dark:border-white/[0.08]'
                  }`}
                >
                  <TrackThumb group={grp} projects={projects} iconSize={26} />
                  {grp.isFavorite && (
                    <span className="absolute top-2 left-2 h-6 w-6 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-amber-400">
                      <Star size={11} fill="currentColor" />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isCur) onTogglePlay();
                      else onPlayTrack(trk, queue);
                    }}
                    aria-label={playingThis ? 'Pause' : `Lire ${grp.baseTitle}`}
                    className="absolute bottom-2 right-2 h-9 w-9 rounded-full bg-[#8C271E]/95 hover:bg-[#8C271E] text-white flex items-center justify-center shadow-lg active:scale-95 transition cursor-pointer"
                  >
                    {playingThis ? (
                      <Pause size={14} fill="currentColor" />
                    ) : (
                      <Play size={14} fill="currentColor" className="ml-0.5" />
                    )}
                  </button>
                </div>
                <div className="px-0.5">
                  <p
                    className={`text-xs sm:text-[13px] font-semibold truncate ${
                      isCur ? 'text-[#8C271E] dark:text-[#E56B5F]' : 'text-slate-900 dark:text-zinc-100'
                    }`}
                  >
                    {grp.baseTitle}
                  </p>
                  <p className="text-[11px] text-slate-400 dark:text-zinc-500 truncate">
                    {grp.hasMultipleVersions
                      ? `${grp.versions.length} versions`
                      : grp.latestVersionLabel !== 'Original'
                      ? grp.latestVersionLabel
                      : fmtShortDate(trk.modifiedAt || trk.addedAt) || 'Morceau'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  const renderLyricsCarousel = (title: string, docs: LyricsDoc[], showCreateBtn = false) => {
    const sliced = docs.slice(0, 8);
    if (sliced.length === 0 && !showCreateBtn) return null;

    return (
      <section className="space-y-3">
        {renderShelfHeader(
          title,
          sortedLyrics.length > 0 ? onShowAllLyrics : undefined,
          showCreateBtn ? (
            <button
              type="button"
              onClick={onCreateLyricsDoc}
              title="Nouveau texte"
              aria-label="Nouveau texte"
              className="h-7 w-7 rounded-full bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-[#8C271E] hover:text-white inline-flex items-center justify-center transition cursor-pointer"
            >
              <Plus size={14} />
            </button>
          ) : null
        )}

        {sliced.length === 0 ? (
          <div className="tempo-card rounded-2xl p-6 text-center space-y-2.5">
            <p className="text-xs text-slate-400">Aucun texte pour l’instant.</p>
            <button
              type="button"
              onClick={onCreateLyricsDoc}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#8C271E] text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus size={13} /> Écrire un texte
            </button>
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {sliced.map((doc) => {
              const st = LYRICS_STATUS_META[doc.status || 1];
              const preview = stripLyricsPreview(doc.content);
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
                  className="w-[144px] sm:w-[168px] shrink-0 snap-start group cursor-pointer space-y-2"
                >
                  <div className="relative aspect-square w-full rounded-2xl overflow-hidden tempo-card p-3 flex flex-col justify-between transition group-hover:scale-[1.02] group-active:scale-[0.98] group-hover:border-[#8C271E]/40">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${st.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                      {linkedGrp && (
                        <div className="h-6 w-6 rounded-md overflow-hidden border border-slate-200/70 dark:border-white/10 shrink-0">
                          <TrackThumb group={linkedGrp} projects={projects} iconSize={11} />
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-zinc-400 line-clamp-4 whitespace-pre-line font-normal">
                      {preview || 'Page blanche…'}
                    </p>
                  </div>
                  <div className="px-0.5">
                    <p className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {doc.title || 'Sans titre'}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-zinc-500 truncate">
                      {linkedGrp ? linkedGrp.baseTitle : fmtShortDate(doc.lastModified) || 'Texte libre'}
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

  return (
    <div className="space-y-6">
      {/* Desktop Filter Pills Row (on mobile these live cleanly next to the PFP in the fixed header!) */}
      <div className="hidden md:flex items-center gap-2">
        {FILTER_PILLS.map((pill) => {
          const active = homeFilter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => onHomeFilterChange(pill.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#8C271E] text-white shadow-xs shadow-[#8C271E]/25'
                  : 'bg-slate-100 dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12]'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Empty Sync State */}
      {quickTiles.length === 0 && syncingDrive && <TrackCardSkeletonGrid count={6} />}

      {quickTiles.length === 0 && !syncingDrive && trackGroups.length === 0 && projects.length === 0 && sortedLyrics.length === 0 && (
        <div className="tempo-card rounded-3xl p-8 text-center space-y-3">
          <p className="text-xs text-slate-400">
            {!hasDriveSources
              ? 'Connecte ton dossier Google Drive pour retrouver tous tes sons, projets et textes ici.'
              : 'Aucun son trouvé dans tes dossiers connectés.'}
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

      {/* ================= BLOCK 1: 2×4 SPOTIFY QUICK-ACCESS GRID ================= */}
      {quickTiles.length > 0 && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {quickTiles.map((item) => {
            if (item.kind === 'project') {
              const p = item.project;
              const playingThis =
                isPlaying && item.tracks.some((t) => t.id === currentTrackId);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenProject(p.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenProjectContextMenu(e, p);
                  }}
                  className="h-12 sm:h-14 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.11] border border-slate-200/50 dark:border-white/[0.06] flex items-center gap-2.5 pr-2.5 overflow-hidden text-left transition active:scale-[0.98] cursor-pointer"
                >
                  <div className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 overflow-hidden">
                    <ProjectCoverArtwork
                      title={p.title}
                      projectCoverUrl={p.coverDataUrl}
                      trackCoverUrls={getProjectTrackIndividualCovers(item.tracks)}
                      gradientId={p.coverGradient}
                    />
                  </div>
                  <span className="flex-1 min-w-0 text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-tight line-clamp-2">
                    {p.title}
                  </span>
                  {playingThis && (
                    <span className="h-2 w-2 rounded-full bg-[#E04F42] animate-pulse shrink-0" />
                  )}
                </button>
              );
            }

            if (item.kind === 'playlist') {
              const pl = item.playlist;
              const playingThis =
                isPlaying && item.tracks.some((t) => t.id === currentTrackId);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenPlaylist(pl.id)}
                  className="h-12 sm:h-14 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.11] border border-slate-200/50 dark:border-white/[0.06] flex items-center gap-2.5 pr-2.5 overflow-hidden text-left transition active:scale-[0.98] cursor-pointer"
                >
                  <div className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 overflow-hidden flex items-center justify-center bg-[#8C271E]/20">
                    {pl.coverDataUrl || item.tracks.length > 0 ? (
                      <ProjectCoverArtwork
                        title={pl.title}
                        projectCoverUrl={pl.coverDataUrl}
                        trackCoverUrls={getProjectTrackIndividualCovers(item.tracks)}
                        gradientId={pl.coverGradient}
                      />
                    ) : (
                      <ListMusic size={18} className="text-[#8C271E]" />
                    )}
                  </div>
                  <span className="flex-1 min-w-0 text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-tight line-clamp-2">
                    {pl.title}
                  </span>
                  {playingThis && (
                    <span className="h-2 w-2 rounded-full bg-[#E04F42] animate-pulse shrink-0" />
                  )}
                </button>
              );
            }

            if (item.kind === 'track') {
              const grp = item.group;
              const trk = grp.latestTrack;
              const isCur = currentTrackId === trk.id;
              const playingThis = isCur && isPlaying;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenTrack(grp, trk.id)}
                  onContextMenu={(e) => onOpenTrackContextMenu(e, grp, trk.id, null)}
                  className={`h-12 sm:h-14 rounded-xl border flex items-center gap-2.5 pr-2.5 overflow-hidden text-left transition active:scale-[0.98] cursor-pointer ${
                    isCur
                      ? 'bg-[#8C271E]/12 dark:bg-[#8C271E]/22 border-[#8C271E]/40'
                      : 'bg-slate-100/90 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.11] border-slate-200/50 dark:border-white/[0.06]'
                  }`}
                >
                  <div className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 overflow-hidden">
                    <TrackThumb group={grp} projects={projects} iconSize={16} />
                  </div>
                  <span
                    className={`flex-1 min-w-0 text-xs font-semibold leading-tight line-clamp-2 ${
                      isCur ? 'text-[#8C271E] dark:text-[#F08B82]' : 'text-slate-900 dark:text-zinc-100'
                    }`}
                  >
                    {grp.baseTitle}
                  </span>
                  {playingThis && (
                    <span className="h-2 w-2 rounded-full bg-[#E04F42] animate-pulse shrink-0" />
                  )}
                </button>
              );
            }

            // Lyrics quick tile
            const doc = item.doc;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenLyricsDoc(doc.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenLyricsContextMenu(e, doc);
                }}
                className="h-12 sm:h-14 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.11] border border-slate-200/50 dark:border-white/[0.06] flex items-center gap-2.5 pr-2.5 overflow-hidden text-left transition active:scale-[0.98] cursor-pointer"
              >
                <div className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 overflow-hidden bg-[#8C271E]/12 dark:bg-[#8C271E]/22 flex items-center justify-center text-[#8C271E] dark:text-[#F08B82]">
                  {item.linkedGroup ? (
                    <TrackThumb group={item.linkedGroup} projects={projects} iconSize={16} />
                  ) : (
                    <FileText size={18} />
                  )}
                </div>
                <span className="flex-1 min-w-0 text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-tight line-clamp-2">
                  {doc.title || 'Sans titre'}
                </span>
              </button>
            );
          })}
        </section>
      )}

      {/* ================= BLOCK 2: WIDE FEATURED SPOTLIGHT CARD ================= */}
      {spotlight && (
        <section>
          {spotlight.kind === 'project' && (() => {
            const p = spotlight.project;
            const trks = spotlight.tracks;
            const isPlayingProj = isPlaying && trks.some((t) => t.id === currentTrackId);
            const doneSteps = p.steps.filter((s) => s.done).length;
            const totalSteps = p.steps.length;
            return (
              <div
                onClick={() => onOpenProject(p.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenProjectContextMenu(e, p);
                }}
                className="tempo-card rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 sm:gap-4 hover:border-[#8C271E]/40 transition cursor-pointer"
              >
                <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-xl overflow-hidden shadow-md border border-slate-200/70 dark:border-white/10 shrink-0">
                  <ProjectCoverArtwork
                    title={p.title}
                    projectCoverUrl={p.coverDataUrl}
                    trackCoverUrls={getProjectTrackIndividualCovers(trks)}
                    gradientId={p.coverGradient}
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#8C271E] dark:text-[#E56B5F]">
                    En cours · {p.kind}
                  </span>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 truncate">
                    {p.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                    {trks.length} titre{trks.length > 1 ? 's' : ''}
                    {totalSteps > 0 ? ` · TODO ${doneSteps}/${totalSteps}` : ''}
                  </p>
                </div>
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
                  aria-label={isPlayingProj ? 'Pause' : `Lire ${p.title}`}
                  className="h-11 w-11 rounded-full bg-[#8C271E] hover:bg-[#A32E24] text-white flex items-center justify-center shrink-0 shadow-md shadow-[#8C271E]/30 active:scale-95 transition cursor-pointer"
                >
                  {isPlayingProj ? (
                    <Pause size={17} fill="currentColor" />
                  ) : (
                    <Play size={17} fill="currentColor" className="ml-0.5" />
                  )}
                </button>
              </div>
            );
          })()}

          {spotlight.kind === 'track' && (() => {
            const grp = spotlight.group;
            const trk = grp.latestTrack;
            const isCur = currentTrackId === trk.id;
            const playingThis = isCur && isPlaying;
            return (
              <div
                onClick={() => onOpenTrack(grp, trk.id)}
                onContextMenu={(e) => onOpenTrackContextMenu(e, grp, trk.id, null)}
                className="tempo-card rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 sm:gap-4 hover:border-[#8C271E]/40 transition cursor-pointer"
              >
                <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-xl overflow-hidden shadow-md border border-slate-200/70 dark:border-white/10 shrink-0">
                  <TrackThumb group={grp} projects={projects} iconSize={24} />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#8C271E] dark:text-[#E56B5F]">
                    {grp.todoTotal > grp.todoDone ? 'À travailler' : 'À la une'}
                  </span>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 truncate">
                    {grp.baseTitle}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                    {[
                      grp.hasMultipleVersions ? `${grp.versions.length} versions` : grp.latestVersionLabel,
                      grp.todoTotal > 0 ? `TODO ${grp.todoDone}/${grp.todoTotal}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isCur) onTogglePlay();
                    else onPlayTrack(trk);
                  }}
                  aria-label={playingThis ? 'Pause' : `Lire ${grp.baseTitle}`}
                  className="h-11 w-11 rounded-full bg-[#8C271E] hover:bg-[#A32E24] text-white flex items-center justify-center shrink-0 shadow-md shadow-[#8C271E]/30 active:scale-95 transition cursor-pointer"
                >
                  {playingThis ? (
                    <Pause size={17} fill="currentColor" />
                  ) : (
                    <Play size={17} fill="currentColor" className="ml-0.5" />
                  )}
                </button>
              </div>
            );
          })()}

          {spotlight.kind === 'lyrics' && (() => {
            const doc = spotlight.doc;
            const preview = stripLyricsPreview(doc.content);
            return (
              <div
                onClick={() => onOpenLyricsDoc(doc.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenLyricsContextMenu(e, doc);
                }}
                className="tempo-card rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 sm:gap-4 hover:border-[#8C271E]/40 transition cursor-pointer"
              >
                <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-xl overflow-hidden bg-[#8C271E]/12 dark:bg-[#8C271E]/22 flex items-center justify-center text-[#8C271E] dark:text-[#F08B82] border border-slate-200/70 dark:border-white/10 shrink-0">
                  {spotlight.linkedGroup ? (
                    <TrackThumb group={spotlight.linkedGroup} projects={projects} iconSize={24} />
                  ) : (
                    <FileText size={26} />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#8C271E] dark:text-[#E56B5F]">
                    Dernier texte
                  </span>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 truncate">
                    {doc.title || 'Sans titre'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-2 leading-snug">
                    {preview || 'Continuer l’écriture…'}
                  </p>
                </div>
                <span className="h-10 w-10 rounded-full bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
                  <ChevronRight size={18} />
                </span>
              </div>
            );
          })()}
        </section>
      )}

      {/* ================= BLOCK 3: HORIZONTAL SQUARE-CARD CAROUSELS + "TOUT AFFICHER" ================= */}
      {homeFilter === 'all' && (
        <div className="space-y-6">
          {renderProjectsCarousel('Projets', projects, playlists, true)}
          {renderTracksCarousel('Favoris', favoriteGroups, 'favorites')}
          {renderTracksCarousel('Sons récents', trackGroups, 'all')}
          {renderLyricsCarousel('Textes récents', sortedLyrics, true)}
        </div>
      )}

      {homeFilter === 'projects' && (
        <div className="space-y-6">
          {renderProjectsCarousel('Projets en cours', activeProjects, [], true)}
          {(playlists.length > 0 || archivedProjects.length > 0) &&
            renderProjectsCarousel('Playlists & Archives', archivedProjects, playlists, false)}
        </div>
      )}

      {homeFilter === 'tracks' && (
        <div className="space-y-6">
          {renderTracksCarousel('Favoris', favoriteGroups, 'favorites')}
          {renderTracksCarousel('Ajouts récents', trackGroups, 'all')}
          {renderTracksCarousel('À travailler (TODO)', todoGroups, 'todo')}
        </div>
      )}

      {homeFilter === 'lyrics' && (
        <div className="space-y-6">
          {renderLyricsCarousel('Textes récents', sortedLyrics, true)}
          {orphanLyrics.length > 0 &&
            renderLyricsCarousel('Textes libres (sans son)', orphanLyrics, false)}
        </div>
      )}
    </div>
  );
}
