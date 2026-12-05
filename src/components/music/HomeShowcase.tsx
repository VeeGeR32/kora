import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  Disc3,
  FileText,
  Layers,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
} from 'lucide-react';
import type {
  LyricsDoc,
  MusicDraft,
  MusicPlaylist,
  MusicProject,
  MusicTrack,
} from '../../types';
import { DRAFT_STATUS_META } from '../../lib/creativeRefs';
import type { TrackGroup } from '../../lib/musicVersioning';
import { getDeterministicGradientId } from '../../lib/musicVersioning';
import {
  getProjectTrackIndividualCovers,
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
  onRestoreBackup?: () => Promise<void> | void;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h >= 0 && h < 5) return 'Session de nuit';
  if (h >= 5 && h < 12) return 'Bonjour';
  if (h >= 12 && h < 18) return 'En studio';
  return 'Bonsoir';
}

function stripLyricsFirstLine(raw: string): string {
  const line = (raw || '')
    .replace(/\[[^\]]+\]/g, '')
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean);
  return line || '';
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
  iconSize = 16,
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
      <span className="w-[2px] h-full rounded-full bg-[#8C271E] dark:bg-[#F08B82] tv-eq-bar-1" />
      <span className="w-[2px] h-full rounded-full bg-[#8C271E] dark:bg-[#F08B82] tv-eq-bar-2" />
      <span className="w-[2px] h-full rounded-full bg-[#8C271E] dark:bg-[#F08B82] tv-eq-bar-3" />
    </span>
  );
}

export function HomeShowcase({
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
  onRestoreBackup,
}: HomeShowcaseProps) {
  const [tracksMode, setTracksMode] = useState<'recent' | 'favorites'>('recent');
  const [restoring, setRestoring] = useState(false);

  const trackById = useMemo(() => new Map(allTracks.map((t) => [t.id, t])), [allTracks]);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const greeting = useMemo(() => getGreeting(), []);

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

  const sortedDrafts = useMemo(
    () =>
      [...drafts].sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt || 0).getTime() -
          new Date(a.updatedAt || a.createdAt || 0).getTime()
      ),
    [drafts]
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

  const mainProject = activeProjects[0] || projects[0] || null;
  const mainProjectTracks = useMemo(
    () => (mainProject ? getProjectTracks(mainProject) : []),
    [mainProject, trackById]
  );

  const effectiveTracksMode =
    tracksMode === 'favorites' && favoriteGroups.length > 0 ? 'favorites' : 'recent';
  const displayedTracks = useMemo(
    () => (effectiveTracksMode === 'favorites' ? favoriteGroups : trackGroups).slice(0, 5),
    [effectiveTracksMode, favoriteGroups, trackGroups]
  );

  const totalStudioCount = trackGroups.length + projects.length + sortedLyrics.length + sortedDrafts.length;

  return (
    <div className="space-y-8">
      {/* Minimal Studio Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-950 dark:text-zinc-50 leading-tight">
            {greeting}
          </h1>
          {totalStudioCount > 0 && (
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              {trackGroups.length} son{trackGroups.length > 1 ? 's' : ''} · {projects.length} projet
              {projects.length > 1 ? 's' : ''} · {sortedLyrics.length} texte
              {sortedLyrics.length > 1 ? 's' : ''}
            </p>
          )}
        </div>

        {hasDriveSources && (
          <button
            type="button"
            disabled={syncingDrive}
            onClick={onSyncDrive}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:border-[var(--border-strong)] hover:text-slate-950 dark:hover:text-white disabled:opacity-50 transition cursor-pointer shrink-0"
          >
            <RefreshCw size={12} className={syncingDrive ? 'animate-spin text-[#8C271E]' : ''} />
            <span>{syncingDrive ? 'Synchronisation…' : 'Synchroniser'}</span>
          </button>
        )}
      </header>

      {/* Empty / Boot Sync State */}
      {totalStudioCount === 0 && syncingDrive && <TrackCardSkeletonGrid count={6} />}

      {/* 1-click Google Drive Backup Recovery Banner when projects are missing */}
      {projects.length === 0 && !syncingDrive && onRestoreBackup && (
        <section className="tempo-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Un projet manquant ?
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Restaure tes projets, tracklists, pense-bête et textes depuis ta sauvegarde Google Drive.
            </p>
          </div>
          <button
            type="button"
            disabled={restoring}
            onClick={async () => {
              setRestoring(true);
              try {
                await onRestoreBackup();
              } finally {
                setRestoring(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#8C271E] hover:bg-[#A32E24] text-white px-3.5 py-2 text-xs font-semibold disabled:opacity-50 transition cursor-pointer shrink-0"
          >
            <RotateCcw size={12} className={restoring ? 'animate-spin' : ''} />
            <span>{restoring ? 'Restauration…' : 'Restaurer depuis Drive'}</span>
          </button>
        </section>
      )}

      {totalStudioCount === 0 && !syncingDrive && (
        <section className="tempo-card rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            Ton studio est prêt.
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
            {!hasDriveSources
              ? 'Connecte ton dossier Google Drive pour retrouver tous tes sons, projets et textes au même endroit.'
              : 'Aucun son trouvé dans tes dossiers connectés pour le moment.'}
          </p>
          <button
            type="button"
            onClick={() => (!hasDriveSources ? onOpenDriveManager() : onSyncDrive())}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#8C271E] hover:bg-[#A32E24] text-white px-4 py-2 text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw size={13} />
            {!hasDriveSources ? 'Connecter Google Drive' : 'Synchroniser Google Drive'}
          </button>
        </section>
      )}

      {/* ================= TOP BALANCED SECTION: FOCUS PROJECT + QUICK TRACKS ================= */}
      {(mainProject || displayedTracks.length > 0) && (
        <section
          className={`grid grid-cols-1 ${
            mainProject && displayedTracks.length > 0 ? 'lg:grid-cols-12' : ''
          } gap-5 items-start`}
        >
          {/* Focus Project Card (clean, unified surface — zero visual clash) */}
          {mainProject &&
            (() => {
              const isPlayingProj =
                isPlaying && mainProjectTracks.some((t) => t.id === currentTrackId);
              const durLabel = fmtTotalMinutes(mainProjectTracks);
              const trackCovers = getProjectTrackIndividualCovers(mainProjectTracks);

              return (
                <div
                  className={
                    displayedTracks.length > 0 ? 'lg:col-span-5 space-y-3' : 'space-y-3'
                  }
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      Projet en cours
                    </h2>
                    <button
                      type="button"
                      onClick={onShowAllProjects}
                      className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition cursor-pointer"
                    >
                      <span>Tous</span>
                      <ChevronRight size={13} />
                    </button>
                  </div>

                  <div
                    onClick={() => onOpenProject(mainProject.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenProjectContextMenu(e, mainProject);
                    }}
                    className="tempo-card rounded-2xl p-4 space-y-4 hover:border-[var(--border-strong)] transition cursor-pointer group"
                  >
                    <div className="flex items-center gap-4">
                      <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-xl overflow-hidden shrink-0 border border-[var(--border)]">
                        <ProjectCoverArtwork
                          title={mainProject.title}
                          projectCoverUrl={mainProject.coverDataUrl}
                          trackCoverUrls={trackCovers}
                          gradientId={mainProject.coverGradient}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-slate-400 dark:text-zinc-500">
                              {fmtProjectKind(mainProject.kind)}
                            </p>
                            <h3 className="text-lg font-bold tracking-tight text-slate-950 dark:text-white truncate">
                              {mainProject.title}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenProjectContextMenu(e, mainProject);
                            }}
                            aria-label="Options du projet"
                            className="h-7 w-7 rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-center shrink-0 transition cursor-pointer"
                          >
                            <MoreHorizontal size={15} />
                          </button>
                        </div>

                        <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                          {mainProjectTracks.length} titre{mainProjectTracks.length > 1 ? 's' : ''}
                          {durLabel ? ` · ${durLabel}` : ''}
                        </p>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (mainProjectTracks.length === 0) {
                                onOpenProject(mainProject.id);
                                return;
                              }
                              if (isPlayingProj) onTogglePlay();
                              else onPlayTrack(mainProjectTracks[0], mainProjectTracks);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#8C271E] hover:bg-[#A32E24] text-white px-3.5 py-1.5 text-xs font-semibold active:scale-95 transition cursor-pointer"
                          >
                            {isPlayingProj ? (
                              <>
                                <Pause size={12} fill="currentColor" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play size={12} fill="currentColor" className="ml-0.5" />
                                <span>Écouter</span>
                              </>
                            )}
                          </button>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-zinc-400 group-hover:text-slate-900 dark:group-hover:text-zinc-100 transition">
                            <span>Ouvrir</span>
                            <ArrowUpRight size={13} />
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Clean 3-track quick play preview */}
                    {mainProjectTracks.length > 0 && (
                      <div className="pt-3 border-t border-[var(--border)] space-y-0.5">
                        {mainProjectTracks.slice(0, 3).map((trk, i) => {
                          const active = currentTrackId === trk.id;
                          const playingThis = active && isPlaying;
                          return (
                            <button
                              key={trk.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (active) onTogglePlay();
                                else onPlayTrack(trk, mainProjectTracks);
                              }}
                              className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-2 py-1.5 text-left transition cursor-pointer ${
                                active
                                  ? 'bg-[#8C271E]/10 dark:bg-[#8C271E]/20 text-[#8C271E] dark:text-[#F08B82]'
                                  : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04] text-slate-700 dark:text-zinc-300'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <span className="w-4 text-center font-mono text-[11px] opacity-55 shrink-0">
                                  {playingThis ? <MiniEqBars /> : i + 1}
                                </span>
                                <span className="text-xs font-medium truncate">
                                  {trk.manualGroupTitle || trk.title}
                                </span>
                              </span>
                              {playingThis ? (
                                <Pause size={11} fill="currentColor" className="shrink-0 opacity-80" />
                              ) : (
                                <Play size={11} fill="currentColor" className="shrink-0 opacity-45" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

          {/* Unified Quick Tracklist (Récents / Favoris toggle right inline) */}
          {displayedTracks.length > 0 && (
            <div className={mainProject ? 'lg:col-span-7 space-y-3' : 'space-y-3'}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTracksMode('recent')}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                      effectiveTracksMode === 'recent'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-zinc-950'
                        : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    Derniers sons
                  </button>
                  {favoriteGroups.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTracksMode('favorites')}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                        effectiveTracksMode === 'favorites'
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-zinc-950'
                          : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      <Star
                        size={11}
                        className={effectiveTracksMode === 'favorites' ? 'text-amber-400' : ''}
                        fill={effectiveTracksMode === 'favorites' ? 'currentColor' : 'none'}
                      />
                      <span>Favoris</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onShowAllTracks(effectiveTracksMode === 'favorites' ? 'favorites' : 'all')
                  }
                  className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition cursor-pointer"
                >
                  <span>Tout voir</span>
                  <ChevronRight size={13} />
                </button>
              </div>

              <div className="tempo-card rounded-2xl overflow-hidden divide-y divide-[var(--border)]">
                {displayedTracks.map((grp) => {
                  const trk = grp.latestTrack;
                  const queue = displayedTracks.map((g) => g.latestTrack);
                  const isCur = currentTrackId === trk.id;
                  const playingThis = isCur && isPlaying;
                  const meta = [
                    grp.hasMultipleVersions
                      ? `${grp.versions.length} ver.`
                      : grp.latestVersionLabel !== 'Original'
                      ? grp.latestVersionLabel
                      : null,
                    trk.bpm ? `${trk.bpm} BPM` : null,
                    fmtShortDate(trk.modifiedAt || trk.addedAt) || null,
                  ]
                    .filter(Boolean)
                    .slice(0, 2)
                    .join(' · ');

                  return (
                    <div
                      key={grp.groupKey}
                      onClick={() => onOpenTrack(grp, trk.id)}
                      onContextMenu={(e) => onOpenTrackContextMenu(e, grp, trk.id, null)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 transition cursor-pointer ${
                        isCur
                          ? 'bg-[#8C271E]/[0.06] dark:bg-[#8C271E]/[0.14]'
                          : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isCur) onTogglePlay();
                          else onPlayTrack(trk, queue);
                        }}
                        aria-label={playingThis ? 'Pause' : `Lire ${grp.baseTitle}`}
                        className="relative h-10 w-10 rounded-lg overflow-hidden shrink-0 border border-[var(--border)] cursor-pointer active:scale-95 transition group/cover"
                      >
                        <TrackThumb group={grp} projects={projects} iconSize={15} />
                        <span
                          className={`absolute inset-0 bg-black/45 text-white flex items-center justify-center transition ${
                            isCur ? 'opacity-100' : 'opacity-0 group-hover/cover:opacity-100'
                          }`}
                        >
                          {playingThis ? (
                            <Pause size={13} fill="currentColor" />
                          ) : (
                            <Play size={13} fill="currentColor" className="ml-0.5" />
                          )}
                        </span>
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p
                            className={`text-[13.5px] font-semibold truncate ${
                              isCur
                                ? 'text-[#8C271E] dark:text-[#F08B82]'
                                : 'text-slate-900 dark:text-zinc-100'
                            }`}
                          >
                            {grp.baseTitle}
                          </p>
                          {grp.isFavorite && (
                            <Star size={10} className="text-amber-400 shrink-0" fill="currentColor" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                          {meta || 'Morceau'}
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
                        className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer ${
                          isCur
                            ? 'bg-[#8C271E] text-white'
                            : 'bg-black/[0.045] dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200 hover:bg-[#8C271E] hover:text-white'
                        }`}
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
            </div>
          )}
        </section>
      )}

      {/* ================= PROJETS & PLAYLISTS (CLEAN HORIZONTAL RAIL) ================= */}
      {(projects.length > 0 || playlists.length > 0) && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Projets & Playlists
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onCreateProject}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8C271E] dark:text-[#F08B82] hover:opacity-80 transition cursor-pointer"
              >
                <Plus size={13} />
                <span>Nouveau</span>
              </button>
              <button
                type="button"
                onClick={onShowAllProjects}
                className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition cursor-pointer"
              >
                <span>Tout voir</span>
                <ChevronRight size={13} />
              </button>
            </div>
          </div>

          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {projects.slice(0, 8).map((proj) => {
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
                  className="w-[152px] sm:w-[168px] shrink-0 snap-start tempo-card rounded-2xl overflow-hidden hover:border-[var(--border-strong)] active:scale-[0.985] transition cursor-pointer group"
                >
                  <div className="relative aspect-square w-full overflow-hidden">
                    <ProjectCoverArtwork
                      title={proj.title}
                      projectCoverUrl={proj.coverDataUrl}
                      trackCoverUrls={getProjectTrackIndividualCovers(linkedTracks)}
                      gradientId={proj.coverGradient}
                    />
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
                      className={`absolute bottom-2 right-2 h-8 w-8 rounded-full bg-[#8C271E] hover:bg-[#A32E24] text-white flex items-center justify-center shadow-md active:scale-95 transition cursor-pointer ${
                        isPlayingProj ? 'opacity-100' : 'opacity-95 sm:opacity-0 sm:group-hover:opacity-100'
                      }`}
                    >
                      {isPlayingProj ? (
                        <Pause size={12} fill="currentColor" />
                      ) : (
                        <Play size={12} fill="currentColor" className="ml-0.5" />
                      )}
                    </button>
                  </div>
                  <div className="p-2.5">
                    <p className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {proj.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {fmtProjectKind(proj.kind)} · {linkedTracks.length} son
                      {linkedTracks.length > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
              );
            })}

            {playlists.slice(0, 4).map((pl) => {
              const ownQueue = getPlaylistTracks(pl);
              const isPlayingPl = isPlaying && ownQueue.some((t) => t.id === currentTrackId);

              return (
                <div
                  key={pl.id}
                  onClick={() => onOpenPlaylist(pl.id)}
                  className="w-[152px] sm:w-[168px] shrink-0 snap-start tempo-card rounded-2xl overflow-hidden hover:border-[var(--border-strong)] active:scale-[0.985] transition cursor-pointer group"
                >
                  <div className="relative aspect-square w-full overflow-hidden">
                    <ProjectCoverArtwork
                      title={pl.title}
                      projectCoverUrl={pl.coverDataUrl}
                      trackCoverUrls={getProjectTrackIndividualCovers(ownQueue)}
                      gradientId={pl.coverGradient}
                    />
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
                      className={`absolute bottom-2 right-2 h-8 w-8 rounded-full bg-[#8C271E] hover:bg-[#A32E24] text-white flex items-center justify-center shadow-md active:scale-95 transition cursor-pointer ${
                        isPlayingPl ? 'opacity-100' : 'opacity-95 sm:opacity-0 sm:group-hover:opacity-100'
                      }`}
                    >
                      {isPlayingPl ? (
                        <Pause size={12} fill="currentColor" />
                      ) : (
                        <Play size={12} fill="currentColor" className="ml-0.5" />
                      )}
                    </button>
                  </div>
                  <div className="p-2.5">
                    <p className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {pl.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      Playlist · {ownQueue.length} son{ownQueue.length > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ================= UNIFIED WRITING & DRAFTS ROW (SAME MINIMALIST GRAMMAR) ================= */}
      {(sortedLyrics.length > 0 || sortedDrafts.length > 0) && (
        <section
          className={`grid grid-cols-1 ${
            sortedLyrics.length > 0 && sortedDrafts.length > 0 ? 'lg:grid-cols-2' : ''
          } gap-5`}
        >
          {/* Textes récents */}
          {sortedLyrics.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Textes récents
                </h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onCreateLyricsDoc}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#8C271E] dark:text-[#F08B82] hover:opacity-80 transition cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Écrire</span>
                  </button>
                  <button
                    type="button"
                    onClick={onShowAllLyrics}
                    className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>Tout voir</span>
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>

              <div className="tempo-card rounded-2xl overflow-hidden divide-y divide-[var(--border)]">
                {sortedLyrics.slice(0, 4).map((doc) => {
                  const firstLine = stripLyricsFirstLine(doc.content);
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
                      className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition cursor-pointer"
                    >
                      {linkedGrp ? (
                        <div className="h-9 w-9 rounded-lg overflow-hidden border border-[var(--border)] shrink-0">
                          <TrackThumb group={linkedGrp} projects={projects} iconSize={14} />
                        </div>
                      ) : (
                        <div className="h-9 w-9 rounded-lg bg-[var(--surface-muted)] text-slate-500 dark:text-zinc-400 flex items-center justify-center shrink-0">
                          <FileText size={15} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {doc.title || 'Sans titre'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                          {firstLine || 'Page blanche'}
                        </p>
                      </div>
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500 shrink-0">
                        {fmtShortDate(doc.lastModified)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Brouillons récents */}
          {sortedDrafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Brouillons récents
                </h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onCreateDraft}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#8C271E] dark:text-[#F08B82] hover:opacity-80 transition cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Nouveau</span>
                  </button>
                  <button
                    type="button"
                    onClick={onShowAllDrafts}
                    className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>Tout voir</span>
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>

              <div className="tempo-card rounded-2xl overflow-hidden divide-y divide-[var(--border)]">
                {sortedDrafts.slice(0, 4).map((draft) => {
                  const linkedGrp = findGroupForDraft(draft);
                  const linkedProj = draft.linkedProjectId
                    ? projectById.get(draft.linkedProjectId) || null
                    : null;
                  const statusMeta = DRAFT_STATUS_META[draft.status];
                  const isCur = Boolean(linkedGrp && currentTrackId === linkedGrp.latestTrack.id);
                  const playingThis = isCur && isPlaying;
                  const meta = [
                    draft.referenceSlots.length > 0
                      ? `${draft.referenceSlots.length} réf${draft.referenceSlots.length > 1 ? 's' : ''}`
                      : null,
                    linkedProj?.title || linkedGrp?.baseTitle || null,
                    fmtShortDate(draft.updatedAt || draft.createdAt) || null,
                  ]
                    .filter(Boolean)
                    .slice(0, 2)
                    .join(' · ');

                  return (
                    <div
                      key={draft.id}
                      onClick={() => onOpenDraft(draft.id)}
                      className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition cursor-pointer"
                    >
                      {linkedGrp ? (
                        <div className="h-9 w-9 rounded-lg overflow-hidden border border-[var(--border)] shrink-0">
                          <TrackThumb group={linkedGrp} projects={projects} iconSize={14} />
                        </div>
                      ) : (
                        <div className="h-9 w-9 rounded-lg bg-[var(--surface-muted)] text-slate-500 dark:text-zinc-400 flex items-center justify-center shrink-0">
                          <Layers size={15} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                            {draft.title || 'Sans titre'}
                          </p>
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
                            title={statusMeta.label}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                          {meta || 'Brouillon'}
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
                          className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer ${
                            isCur
                              ? 'bg-[#8C271E] text-white'
                              : 'bg-black/[0.045] dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200 hover:bg-[#8C271E] hover:text-white'
                          }`}
                        >
                          {playingThis ? (
                            <Pause size={12} fill="currentColor" />
                          ) : (
                            <Play size={12} fill="currentColor" className="ml-0.5" />
                          )}
                        </button>
                      ) : (
                        <ChevronRight size={14} className="text-slate-400 shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
