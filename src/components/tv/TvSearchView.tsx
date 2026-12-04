import { useEffect, useMemo, useState } from 'react';
import { Delete, Search, Space, X } from 'lucide-react';
import type { LyricsDoc, MusicPlaylist, MusicProject, MusicTrack } from '../../types';
import type { TrackGroup } from '../../lib/musicVersioning';
import { TvLyricsCard, TvPlaylistCard, TvProjectCard, TvRail, TvTrackRow } from './TvMediaCard';
import { focusFirstTvElement } from '../../lib/tvNavigation';

interface TvSearchViewProps {
  trackGroups: TrackGroup[];
  projects: MusicProject[];
  playlists: MusicPlaylist[];
  lyricsDocs: LyricsDoc[];
  allTracks: MusicTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: MusicTrack, queue: MusicTrack[]) => void;
  onOpenProject: (projectId: string) => void;
  onOpenPlaylist: (playlistId: string) => void;
  onOpenLyrics: (docId: string) => void;
  onFocusCover?: (coverUrl: string | null) => void;
}

const KEYBOARD_ROWS: string[][] = [
  ['A', 'Z', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['Q', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'M'],
  ['W', 'X', 'C', 'V', 'B', 'N', '0', '1', '2', '3'],
  ['4', '5', '6', '7', '8', '9'],
];

export function TvSearchView({
  trackGroups,
  projects,
  playlists,
  lyricsDocs,
  allTracks,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onOpenProject,
  onOpenPlaylist,
  onOpenLyrics,
  onFocusCover,
}: TvSearchViewProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const id = window.setTimeout(() => focusFirstTvElement(), 70);
    return () => window.clearTimeout(id);
  }, []);

  const normQuery = query.trim().toLowerCase();

  const matchedTracks = useMemo(() => {
    if (!normQuery) return trackGroups.slice(0, 8);
    return trackGroups
      .filter(
        (g) =>
          g.baseTitle.toLowerCase().includes(normQuery) ||
          (g.latestTrack.artist || '').toLowerCase().includes(normQuery) ||
          (g.latestTrack.feat || '').toLowerCase().includes(normQuery) ||
          g.latestTrack.tags.some((t) => t.toLowerCase().includes(normQuery))
      )
      .slice(0, 20);
  }, [trackGroups, normQuery]);

  const matchedProjects = useMemo(() => {
    if (!normQuery) return projects.slice(0, 6);
    return projects.filter((p) => p.title.toLowerCase().includes(normQuery));
  }, [projects, normQuery]);

  const matchedPlaylists = useMemo(() => {
    if (!normQuery) return playlists.slice(0, 6);
    return playlists.filter((p) => p.title.toLowerCase().includes(normQuery));
  }, [playlists, normQuery]);

  const matchedLyrics = useMemo(() => {
    const active = lyricsDocs.filter((d) => !d.deletedAt);
    if (!normQuery) return active.slice(0, 6);
    return active
      .filter(
        (d) =>
          (d.title || '').toLowerCase().includes(normQuery) ||
          (d.content || '').toLowerCase().includes(normQuery)
      )
      .slice(0, 10);
  }, [lyricsDocs, normQuery]);

  const matchedQueue = useMemo(() => matchedTracks.map((g) => g.latestTrack), [matchedTracks]);

  const appendChar = (ch: string) => setQuery((q) => (q + ch).slice(0, 48));
  const backspace = () => setQuery((q) => q.slice(0, -1));

  return (
    <div className="space-y-8 pb-12">
      {/* Top Search Input + D-Pad Virtual Keyboard */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 space-y-4">
          <div className="relative">
            <Search size={22} className="absolute left-5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              data-tv-focusable="true"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un son, projet, parole…"
              className="w-full rounded-2xl border border-white/15 bg-white/[0.06] pl-14 pr-12 py-4 text-xl font-semibold text-white placeholder:text-zinc-500"
            />
            {query && (
              <button
                type="button"
                data-tv-focusable="true"
                data-tv-scale="pill"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/10 text-zinc-200 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* TV On-Screen Keyboard */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4 space-y-2">
            {KEYBOARD_ROWS.map((row, rIdx) => (
              <div
                key={rIdx}
                data-tv-row={`kb-row-${rIdx}`}
                className="flex flex-wrap items-center gap-1.5"
              >
                {row.map((key, kIdx) => (
                  <button
                    key={key}
                    type="button"
                    data-tv-focusable="true"
                    data-tv-autofocus={rIdx === 0 && kIdx === 0 ? 'true' : undefined}
                    data-tv-scale="pill"
                    onClick={() => appendChar(key.toLowerCase())}
                    className="h-11 w-11 rounded-xl bg-white/[0.07] hover:bg-white/[0.15] border border-white/10 text-base font-bold text-white flex items-center justify-center cursor-pointer"
                  >
                    {key}
                  </button>
                ))}
                {rIdx === 3 && (
                  <>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      data-tv-scale="pill"
                      onClick={() => appendChar(' ')}
                      className="h-11 px-4 rounded-xl bg-white/[0.09] border border-white/12 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Space size={15} />
                      <span>Espace</span>
                    </button>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      data-tv-scale="pill"
                      onClick={backspace}
                      className="h-11 px-4 rounded-xl bg-white/[0.09] border border-white/12 text-xs font-bold text-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Delete size={15} />
                      <span>Effacer</span>
                    </button>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      data-tv-scale="pill"
                      onClick={() => setQuery('')}
                      className="h-11 px-3.5 rounded-xl bg-[#8C271E]/35 border border-[#E05A4E]/40 text-xs font-bold text-[#FFCCC6] cursor-pointer"
                    >
                      Vider
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right: Matching Tracks */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="text-xl font-bold text-white">
              {normQuery ? `Sons correspondants (${matchedTracks.length})` : 'Suggestions rapides'}
            </h2>
          </div>
          {matchedTracks.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-10 text-center text-zinc-400">
              Aucun son trouvé pour « {query} ».
            </div>
          ) : (
            <div className="space-y-2">
              {matchedTracks.slice(0, 8).map((grp) => (
                <TvTrackRow
                  key={grp.groupKey}
                  track={grp.latestTrack}
                  group={grp}
                  projects={projects}
                  isCurrent={Boolean(currentTrackId && grp.allTrackIds.includes(currentTrackId))}
                  isPlaying={isPlaying}
                  versionLabel={grp.latestVersionLabel}
                  onPlay={() => onPlayTrack(grp.latestTrack, matchedQueue)}
                  onFocusCover={onFocusCover}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Matching Projects & Playlists */}
      {(matchedProjects.length > 0 || matchedPlaylists.length > 0) && (
        <TvRail
          rowId="search-projects"
          title="Projets & Playlists"
          count={matchedProjects.length + matchedPlaylists.length}
        >
          {matchedProjects.map((p) => (
            <TvProjectCard
              key={p.id}
              project={p}
              allTracks={allTracks}
              trackCount={p.trackIds.length}
              isCurrentProject={Boolean(currentTrackId && p.trackIds.includes(currentTrackId))}
              isPlaying={isPlaying}
              onSelect={() => onOpenProject(p.id)}
              onFocusCover={onFocusCover}
            />
          ))}
          {matchedPlaylists.map((pl) => (
            <TvPlaylistCard
              key={pl.id}
              playlist={pl}
              trackCount={pl.ownTrackIds.length}
              onSelect={() => onOpenPlaylist(pl.id)}
              onFocusCover={onFocusCover}
            />
          ))}
        </TvRail>
      )}

      {/* Matching Lyrics */}
      {matchedLyrics.length > 0 && (
        <TvRail rowId="search-lyrics" title="Paroles & Textes" count={matchedLyrics.length}>
          {matchedLyrics.map((doc) => {
            const linked = doc.linkedTrackId
              ? trackGroups.find((g) => g.allTrackIds.includes(doc.linkedTrackId!))
              : null;
            return (
              <TvLyricsCard
                key={doc.id}
                doc={doc}
                linkedTitle={linked?.baseTitle}
                onSelect={() => onOpenLyrics(doc.id)}
              />
            );
          })}
        </TvRail>
      )}
    </div>
  );
}
