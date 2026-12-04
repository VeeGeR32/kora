import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Disc3,
  FileText,
  FolderOpen,
  ListChecks,
  ListMusic,
  Pause,
  Play,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { LyricsDoc, MusicPlaylist, MusicProject, MusicTrack } from '../../types';
import type { TrackGroup } from '../../lib/musicVersioning';
import { getDeterministicGradientId } from '../../lib/musicVersioning';
import {
  getProjectTrackIndividualCovers,
  resolveEffectiveTrackCover,
} from '../../lib/trackCover';
import { parseLyricLines } from './LyricLinesEditor';
import { getGradientClass } from './MiniAudioPlayer';
import { ProjectCoverArtwork } from './ProjectCoverArtwork';

interface RecentSearchEntry {
  kind: 'track' | 'project' | 'playlist' | 'lyrics';
  id: string;
  title: string;
  subtitle: string;
  groupKey?: string;
}

const RECENT_SEARCH_KEY = 'rodwav_recent_searches_v1';

function loadRecentSearches(): RecentSearchEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveRecentSearches(items: RecentSearchEntry[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(items.slice(0, 12)));
  } catch {
    // ignore storage quota errors
  }
}

function norm(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

type SearchResultItem =
  | {
      kind: 'track';
      id: string;
      title: string;
      subtitle: string;
      group: TrackGroup;
      track: MusicTrack;
      score: number;
    }
  | {
      kind: 'project';
      id: string;
      title: string;
      subtitle: string;
      project: MusicProject;
      score: number;
    }
  | {
      kind: 'playlist';
      id: string;
      title: string;
      subtitle: string;
      playlist: MusicPlaylist;
      score: number;
    }
  | {
      kind: 'lyrics';
      id: string;
      title: string;
      subtitle: string;
      matchedLine?: string;
      doc: LyricsDoc;
      score: number;
    };

interface SearchPageProps {
  resetNonce?: number;
  avatarSrc?: string;
  initials: string;
  projects: MusicProject[];
  playlists: MusicPlaylist[];
  trackGroups: TrackGroup[];
  favoriteGroups: TrackGroup[];
  lyricsDocs: LyricsDoc[];
  allTracks: MusicTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  onOpenMobileDrawer?: () => void;
  onPlayTrack: (track: MusicTrack) => void;
  onTogglePlay: () => void;
  onOpenTrack: (group: TrackGroup, trackId: string) => void;
  onOpenProject: (projectId: string) => void;
  onOpenPlaylist: (playlistId: string) => void;
  onOpenLyricsDoc: (docId: string) => void;
  onBrowseAllTracks: (preset?: 'all' | 'favorites' | 'todo' | 'archived') => void;
  onBrowseAllProjects: () => void;
  onBrowseAllLyrics: () => void;
}

export function SearchPage({
  resetNonce = 0,
  avatarSrc,
  initials,
  projects,
  playlists,
  trackGroups,
  favoriteGroups,
  lyricsDocs,
  allTracks,
  currentTrackId,
  isPlaying,
  onOpenMobileDrawer,
  onPlayTrack,
  onTogglePlay,
  onOpenTrack,
  onOpenProject,
  onOpenPlaylist,
  onOpenLyricsDoc,
  onBrowseAllTracks,
  onBrowseAllProjects,
  onBrowseAllLyrics,
}: SearchPageProps) {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [resultFilter, setResultFilter] = useState<'all' | 'tracks' | 'projects' | 'lyrics'>('all');
  const [recentSearches, setRecentSearches] = useState<RecentSearchEntry[]>(loadRecentSearches);
  const inputRef = useRef<HTMLInputElement>(null);

  const trackById = useMemo(() => new Map(allTracks.map((t) => [t.id, t])), [allTracks]);

  const activeLyrics = useMemo(
    () => lyricsDocs.filter((d) => !d.deletedAt),
    [lyricsDocs]
  );

  const todoCount = useMemo(
    () => trackGroups.filter((g) => g.todoTotal > 0).length,
    [trackGroups]
  );

  const archivedCount = useMemo(
    () =>
      trackGroups.filter(
        (g) =>
          g.latestTrack.status === 'masterise' ||
          Boolean(
            g.latestTrack.linkedProjectId &&
              projects.some(
                (p) => p.id === g.latestTrack.linkedProjectId && p.status === 'sorti'
              )
          )
      ).length,
    [trackGroups, projects]
  );

  const addRecent = (entry: RecentSearchEntry) => {
    setRecentSearches((prev) => {
      const next = [
        entry,
        ...prev.filter((x) => !(x.kind === entry.kind && x.id === entry.id)),
      ].slice(0, 12);
      saveRecentSearches(next);
      return next;
    });
  };

  const removeRecent = (kind: RecentSearchEntry['kind'], id: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((x) => !(x.kind === kind && x.id === id));
      saveRecentSearches(next);
      return next;
    });
  };

  const clearRecents = () => {
    setRecentSearches([]);
    saveRecentSearches([]);
  };

  // Reset back to the root Search menu whenever the navbar Search icon is tapped
  useEffect(() => {
    if (resetNonce <= 0) return;
    setQuery('');
    setSearchFocused(false);
    setResultFilter('all');
    inputRef.current?.blur();
  }, [resetNonce]);

  const results = useMemo<SearchResultItem[]>(() => {
    const q = norm(query.trim());
    if (!q) return [];
    const out: SearchResultItem[] = [];

    // 1. Tracks
    if (resultFilter === 'all' || resultFilter === 'tracks') {
      for (const g of trackGroups) {
        const t = g.latestTrack;
        const haystack = norm(
          [
            g.baseTitle,
            t.title,
            t.sourceFilename || '',
            t.description || '',
            t.tags.join(' '),
            t.bpm ? `${t.bpm} bpm` : '',
            t.musicalKey || '',
            ...g.versions.map((v) => `${v.track.title} ${v.versionLabel}`),
          ].join(' ')
        );
        if (haystack.includes(q)) {
          const titleNorm = norm(g.baseTitle);
          const score = titleNorm.startsWith(q) ? 100 : titleNorm.includes(q) ? 82 : 48;
          out.push({
            kind: 'track',
            id: t.id,
            title: g.baseTitle,
            subtitle:
              [
                'Morceau',
                g.hasMultipleVersions ? `${g.versions.length} versions` : null,
                t.bpm ? `${t.bpm} BPM` : null,
              ]
                .filter(Boolean)
                .join(' · '),
            group: g,
            track: t,
            score,
          });
        }
      }
    }

    // 2. Projects & Packs
    if (resultFilter === 'all' || resultFilter === 'projects') {
      for (const p of projects) {
        const packTitles = (p.packs || []).map((pk) => `${pk.title} ${pk.description || ''}`).join(' ');
        const pHay = norm([p.title, p.notes || '', p.kind, packTitles].join(' '));
        if (pHay.includes(q)) {
          const titleNorm = norm(p.title);
          out.push({
            kind: 'project',
            id: p.id,
            title: p.title,
            subtitle: `${p.kind.toUpperCase()} · ${p.trackIds.length} titre${p.trackIds.length > 1 ? 's' : ''}`,
            project: p,
            score: titleNorm.startsWith(q) ? 95 : titleNorm.includes(q) ? 78 : 44,
          });
        }
      }

      for (const pl of playlists) {
        const plHay = norm([pl.title, pl.description || ''].join(' '));
        if (plHay.includes(q)) {
          const titleNorm = norm(pl.title);
          out.push({
            kind: 'playlist',
            id: pl.id,
            title: pl.title,
            subtitle: `Playlist · ${pl.ownTrackIds.length} son${pl.ownTrackIds.length > 1 ? 's' : ''}`,
            playlist: pl,
            score: titleNorm.startsWith(q) ? 90 : 70,
          });
        }
      }
    }

    // 3. Lyrics + deep line matching
    if (resultFilter === 'all' || resultFilter === 'lyrics') {
      for (const doc of activeLyrics) {
        const titleNorm = norm(doc.title || '');
        const lines = parseLyricLines(doc.content || '');
        const matchingLine = lines.find((ln) => norm(ln.text).includes(q));
        if (titleNorm.includes(q) || matchingLine) {
          out.push({
            kind: 'lyrics',
            id: doc.id,
            title: doc.title || 'Sans titre',
            subtitle: 'Texte / Paroles',
            matchedLine: matchingLine?.text.trim(),
            doc,
            score: titleNorm.startsWith(q) ? 92 : titleNorm.includes(q) ? 74 : 62,
          });
        }
      }
    }

    out.sort((a, b) => b.score - a.score);
    return out.slice(0, 35);
  }, [query, resultFilter, trackGroups, projects, playlists, activeLyrics]);

  const renderTrackThumb = (grp: TrackGroup) => {
    const effective = resolveEffectiveTrackCover(
      grp.latestTrack,
      projects,
      grp.groupKey,
      grp.versions.map((v) => v.track)
    );
    const src = effective.coverDataUrl || effective.cloudCoverUrl || null;
    const gradCls = getGradientClass(
      effective.gradientId || grp.latestTrack.coverGradient || getDeterministicGradientId(grp.groupKey)
    );
    if (src) {
      return <img src={src} alt={grp.baseTitle} className="h-full w-full object-cover" />;
    }
    return (
      <div className={`h-full w-full bg-gradient-to-br ${gradCls} flex items-center justify-center`}>
        <Disc3 size={18} className="text-white/85" />
      </div>
    );
  };

  const latestTrackCover = useMemo(() => {
    const first = trackGroups[0];
    if (!first) return null;
    const eff = resolveEffectiveTrackCover(
      first.latestTrack,
      projects,
      first.groupKey,
      first.versions.map((v) => v.track)
    );
    return eff.coverDataUrl || eff.cloudCoverUrl || null;
  }, [trackGroups, projects]);

  const latestProjectCover = projects[0]?.coverDataUrl || null;
  const favTrackCover = useMemo(() => {
    const first = favoriteGroups[0];
    if (!first) return null;
    const eff = resolveEffectiveTrackCover(
      first.latestTrack,
      projects,
      first.groupKey,
      first.versions.map((v) => v.track)
    );
    return eff.coverDataUrl || eff.cloudCoverUrl || null;
  }, [favoriteGroups, projects]);

  const isTypingMode = searchFocused || query.trim().length > 0;

  const browseCards = [
    {
      id: 'all-tracks',
      label: 'Tous les sons',
      count: `${trackGroups.length}`,
      bg: 'from-[#9A2A20] to-[#6E1A13]',
      cover: latestTrackCover,
      icon: Disc3,
      onClick: () => onBrowseAllTracks('all'),
    },
    {
      id: 'projects',
      label: 'Projets',
      count: `${projects.length + playlists.length}`,
      bg: 'from-[#5B21B6] to-[#3B0764]',
      cover: latestProjectCover,
      icon: FolderOpen,
      onClick: onBrowseAllProjects,
    },
    {
      id: 'favorites',
      label: 'Favoris',
      count: `${favoriteGroups.length}`,
      bg: 'from-[#B45309] to-[#78350F]',
      cover: favTrackCover,
      icon: Star,
      onClick: () => onBrowseAllTracks('favorites'),
    },
    {
      id: 'lyrics',
      label: 'Textes',
      count: `${activeLyrics.length}`,
      bg: 'from-[#0F766E] to-[#115E59]',
      cover: null,
      icon: FileText,
      onClick: onBrowseAllLyrics,
    },
    {
      id: 'todo',
      label: 'À travailler',
      count: `${todoCount}`,
      bg: 'from-[#BE123C] to-[#881337]',
      cover: null,
      icon: ListChecks,
      onClick: () => onBrowseAllTracks('todo'),
    },
    {
      id: 'archived',
      label: 'Archives',
      count: `${archivedCount}`,
      bg: 'from-[#334155] to-[#1E293B]',
      cover: null,
      icon: Archive,
      onClick: () => onBrowseAllTracks('archived'),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Header shown in Search Menu (Browse Mode) */}
      {!isTypingMode && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenMobileDrawer?.()}
            aria-label="Ouvrir le menu"
            className="md:hidden rounded-full shrink-0 active:scale-95 transition cursor-pointer"
          >
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Menu"
                className="h-8 w-8 rounded-full object-cover border border-slate-200 dark:border-zinc-700"
              />
            ) : (
              <span className="h-8 w-8 rounded-full bg-[#8C271E] text-white text-[11px] font-bold flex items-center justify-center">
                {initials}
              </span>
            )}
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Rechercher
          </h1>
        </div>
      )}

      {/* Single Persistent Real Input — 1 single tap immediately opens mobile keyboard! */}
      <div key="search-bar-row" className="flex items-center gap-2.5">
        <div
          onClick={() => inputRef.current?.focus()}
          className={`flex-1 flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 transition cursor-text ${
            isTypingMode
              ? 'bg-slate-100 dark:bg-zinc-900 border border-[#8C271E]/35 dark:border-white/15'
              : 'bg-slate-900/6 dark:bg-white border border-transparent shadow-xs'
          }`}
        >
          <Search
            size={18}
            className={`shrink-0 ${
              isTypingMode
                ? 'text-slate-400'
                : 'text-slate-500 dark:text-zinc-800'
            }`}
          />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            value={query}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isTypingMode
                ? 'Sons, projets, packs ou paroles…'
                : 'Rechercher un son, un projet, des paroles…'
            }
            className={`flex-1 min-w-0 bg-transparent text-[15px] sm:text-sm font-medium outline-none [&::-webkit-search-cancel-button]:hidden ${
              isTypingMode
                ? 'text-slate-900 dark:text-white placeholder:text-slate-400'
                : 'text-slate-800 dark:text-zinc-900 placeholder:text-slate-500 dark:placeholder:text-zinc-700'
            }`}
          />
          {query && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Effacer"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0 p-0.5"
            >
              <X size={15} />
            </button>
          )}
        </div>
        {isTypingMode && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSearchFocused(false);
              setResultFilter('all');
              inputRef.current?.blur();
            }}
            className="text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white px-1 py-2 shrink-0 cursor-pointer"
          >
            Annuler
          </button>
        )}
      </div>

      {/* ================= FOCUSED SEARCH VIEW ================= */}
      {isTypingMode ? (
        !query.trim() ? (
          <div className="space-y-3 pt-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              Recherches récentes
            </h2>

            {recentSearches.length === 0 ? (
              <div className="py-12 text-center space-y-1">
                <p className="text-sm font-semibold text-slate-700 dark:text-zinc-200">
                  Écoute ce que tu cherches
                </p>
                <p className="text-xs text-slate-400">
                  Recherche un morceau, un projet, un pack ou même une phrase de paroles.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  {recentSearches.map((item) => {
                    const grp =
                      item.kind === 'track'
                        ? trackGroups.find(
                            (g) => g.groupKey === item.groupKey || g.allTrackIds.includes(item.id)
                          ) || null
                        : null;
                    const proj =
                      item.kind === 'project'
                        ? projects.find((p) => p.id === item.id) || null
                        : null;
                    const pl =
                      item.kind === 'playlist'
                        ? playlists.find((p) => p.id === item.id) || null
                        : null;
                    const doc =
                      item.kind === 'lyrics'
                        ? activeLyrics.find((d) => d.id === item.id) || null
                        : null;

                    return (
                      <div
                        key={`${item.kind}_${item.id}`}
                        onClick={() => {
                          if (item.kind === 'track' && grp) {
                            onOpenTrack(grp, grp.latestTrack.id);
                          } else if (item.kind === 'project' && proj) {
                            onOpenProject(proj.id);
                          } else if (item.kind === 'playlist' && pl) {
                            onOpenPlaylist(pl.id);
                          } else if (item.kind === 'lyrics' && doc) {
                            onOpenLyricsDoc(doc.id);
                          }
                        }}
                        className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="h-11 w-11 rounded-md overflow-hidden bg-slate-200 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
                            {grp ? (
                              renderTrackThumb(grp)
                            ) : proj ? (
                              <ProjectCoverArtwork
                                title={proj.title}
                                projectCoverUrl={proj.coverDataUrl}
                                trackCoverUrls={getProjectTrackIndividualCovers(
                                  proj.trackIds
                                    .map((id) => trackById.get(id))
                                    .filter((t): t is MusicTrack => Boolean(t))
                                )}
                                gradientId={proj.coverGradient}
                              />
                            ) : pl ? (
                              <ListMusic size={17} className="text-[#8C271E]" />
                            ) : (
                              <FileText size={17} className="text-emerald-500" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-400 truncate">{item.subtitle}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeRecent(item.kind, item.id);
                          }}
                          aria-label="Retirer"
                          className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer shrink-0"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={clearRecents}
                    className="rounded-full border border-slate-300 dark:border-zinc-700 px-4 py-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:border-slate-500 dark:hover:border-zinc-500 transition cursor-pointer"
                  >
                    Effacer les dernières recherches
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          /* Live Search Results */
          <div className="space-y-3">
            {/* Quick Type Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(
                [
                  ['all', 'Tout'],
                  ['tracks', 'Sons'],
                  ['projects', 'Projets'],
                  ['lyrics', 'Textes'],
                ] as const
              ).map(([fid, label]) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => setResultFilter(fid)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold shrink-0 transition cursor-pointer ${
                    resultFilter === fid
                      ? 'bg-[#8C271E] text-white'
                      : 'bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {results.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Aucun résultat pour « {query.trim()} ».
              </div>
            ) : (
              <div className="space-y-1">
                {results.map((item) => {
                  if (item.kind === 'track') {
                    const isCur = currentTrackId === item.track.id;
                    const playingThis = isCur && isPlaying;
                    return (
                      <div
                        key={`t_${item.id}`}
                        onClick={() => {
                          addRecent({
                            kind: 'track',
                            id: item.track.id,
                            title: item.title,
                            subtitle: item.subtitle,
                            groupKey: item.group.groupKey,
                          });
                          onOpenTrack(item.group, item.track.id);
                        }}
                        className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="h-11 w-11 rounded-md overflow-hidden shrink-0">
                            {renderTrackThumb(item.group)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-sm font-semibold truncate ${
                                isCur
                                  ? 'text-[#8C271E] dark:text-[#F08B82]'
                                  : 'text-slate-900 dark:text-zinc-100'
                              }`}
                            >
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-400 truncate">{item.subtitle}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isCur) onTogglePlay();
                            else onPlayTrack(item.track);
                          }}
                          aria-label={playingThis ? 'Pause' : `Lire ${item.title}`}
                          className="h-9 w-9 rounded-full bg-[#8C271E]/12 dark:bg-[#8C271E]/25 text-[#8C271E] dark:text-[#F08B82] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          {playingThis ? (
                            <Pause size={14} fill="currentColor" />
                          ) : (
                            <Play size={14} fill="currentColor" className="ml-0.5" />
                          )}
                        </button>
                      </div>
                    );
                  }

                  if (item.kind === 'project') {
                    const projTracks = item.project.trackIds
                      .map((id) => trackById.get(id))
                      .filter((t): t is MusicTrack => Boolean(t));
                    return (
                      <div
                        key={`p_${item.id}`}
                        onClick={() => {
                          addRecent({
                            kind: 'project',
                            id: item.project.id,
                            title: item.title,
                            subtitle: item.subtitle,
                          });
                          onOpenProject(item.project.id);
                        }}
                        className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer"
                      >
                        <div className="h-11 w-11 rounded-md overflow-hidden shrink-0">
                          <ProjectCoverArtwork
                            title={item.project.title}
                            projectCoverUrl={item.project.coverDataUrl}
                            trackCoverUrls={getProjectTrackIndividualCovers(projTracks)}
                            gradientId={item.project.coverGradient}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-400 truncate">{item.subtitle}</p>
                        </div>
                      </div>
                    );
                  }

                  if (item.kind === 'playlist') {
                    return (
                      <div
                        key={`pl_${item.id}`}
                        onClick={() => {
                          addRecent({
                            kind: 'playlist',
                            id: item.playlist.id,
                            title: item.title,
                            subtitle: item.subtitle,
                          });
                          onOpenPlaylist(item.playlist.id);
                        }}
                        className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer"
                      >
                        <div className="h-11 w-11 rounded-md bg-[#8C271E]/15 text-[#8C271E] dark:text-[#F08B82] flex items-center justify-center shrink-0">
                          <ListMusic size={18} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-400 truncate">{item.subtitle}</p>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`l_${item.id}`}
                      onClick={() => {
                        addRecent({
                          kind: 'lyrics',
                          id: item.doc.id,
                          title: item.title,
                          subtitle: item.subtitle,
                        });
                        onOpenLyricsDoc(item.doc.id);
                      }}
                      className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer"
                    >
                      <div className="h-11 w-11 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <FileText size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          {item.matchedLine ? `« ${item.matchedLine} »` : item.subtitle}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )
      ) : (
        /* ================= BROWSE MODE (SEARCH MENU) ================= */
        <div className="space-y-5 pt-1">
          {/* Parcourir tout — 2-Column Colorful Category Grid */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              Parcourir tout
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {browseCards.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={card.onClick}
                    className={`relative h-24 sm:h-28 rounded-lg bg-gradient-to-br ${card.bg} p-3.5 text-left text-white overflow-hidden shadow-sm hover:brightness-110 active:scale-[0.98] transition cursor-pointer`}
                  >
                    <div className="relative z-10 space-y-0.5 max-w-[75%]">
                      <p className="text-sm sm:text-base font-bold leading-tight">{card.label}</p>
                      <p className="font-mono text-[11px] text-white/75">{card.count}</p>
                    </div>

                    {card.cover ? (
                      <img
                        src={card.cover}
                        alt=""
                        className="absolute -right-2 -bottom-2 h-16 w-16 sm:h-18 sm:w-18 rounded-md object-cover shadow-lg rotate-[20deg] border border-white/15 pointer-events-none"
                      />
                    ) : (
                      <Icon
                        size={52}
                        strokeWidth={1.6}
                        className="absolute -right-2 -bottom-2 text-white/20 rotate-[18deg] pointer-events-none"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Recent Searches Quick List (if any) */}
          {recentSearches.length > 0 && (
            <section className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                  Recherches récentes
                </h2>
                <button
                  type="button"
                  onClick={clearRecents}
                  className="text-xs font-medium text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  Effacer
                </button>
              </div>
              <div className="space-y-1">
                {recentSearches.slice(0, 5).map((item) => {
                  const grp =
                    item.kind === 'track'
                      ? trackGroups.find(
                          (g) => g.groupKey === item.groupKey || g.allTrackIds.includes(item.id)
                        ) || null
                      : null;
                  const proj =
                    item.kind === 'project'
                      ? projects.find((p) => p.id === item.id) || null
                      : null;
                  const pl =
                    item.kind === 'playlist'
                      ? playlists.find((p) => p.id === item.id) || null
                      : null;
                  const doc =
                    item.kind === 'lyrics'
                      ? activeLyrics.find((d) => d.id === item.id) || null
                      : null;
                  return (
                    <div
                      key={`rec_${item.kind}_${item.id}`}
                      onClick={() => {
                        if (item.kind === 'track' && grp) onOpenTrack(grp, grp.latestTrack.id);
                        else if (item.kind === 'project' && proj) onOpenProject(proj.id);
                        else if (item.kind === 'playlist' && pl) onOpenPlaylist(pl.id);
                        else if (item.kind === 'lyrics' && doc) onOpenLyricsDoc(doc.id);
                      }}
                      className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="h-10 w-10 rounded-md overflow-hidden bg-slate-200 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
                          {grp ? (
                            renderTrackThumb(grp)
                          ) : proj ? (
                            <ProjectCoverArtwork
                              title={proj.title}
                              projectCoverUrl={proj.coverDataUrl}
                              trackCoverUrls={getProjectTrackIndividualCovers(
                                proj.trackIds
                                  .map((id) => trackById.get(id))
                                  .filter((t): t is MusicTrack => Boolean(t))
                              )}
                              gradientId={proj.coverGradient}
                            />
                          ) : pl ? (
                            <ListMusic size={16} className="text-[#8C271E]" />
                          ) : (
                            <FileText size={16} className="text-emerald-500" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">{item.subtitle}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeRecent(item.kind, item.id);
                        }}
                        aria-label="Retirer"
                        className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer shrink-0"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
