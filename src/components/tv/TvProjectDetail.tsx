import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ListMusic, Play, Shuffle } from 'lucide-react';
import type { MusicPlaylist, MusicProject, MusicTrack } from '../../types';
import type { TrackGroup } from '../../lib/musicVersioning';
import { parseTrackVersion } from '../../lib/musicVersioning';
import { getProjectTrackIndividualCovers } from '../../lib/trackCover';
import { getGradientClass } from '../music/MiniAudioPlayer';
import { ProjectCoverArtwork } from '../music/ProjectCoverArtwork';
import { TvTrackRow } from './TvMediaCard';
import { focusFirstTvElement } from '../../lib/tvNavigation';

interface TvProjectDetailProps {
  project?: MusicProject | null;
  playlist?: MusicPlaylist | null;
  allTracks: MusicTrack[];
  allProjects: MusicProject[];
  trackGroups: TrackGroup[];
  currentTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: MusicTrack, queue: MusicTrack[]) => void;
  onPlayShuffled: (tracks: MusicTrack[]) => void;
  onBack: () => void;
  onFocusCover?: (coverUrl: string | null) => void;
}

export function TvProjectDetail({
  project,
  playlist,
  allTracks,
  allProjects,
  trackGroups,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onPlayShuffled,
  onBack,
  onFocusCover,
}: TvProjectDetailProps) {
  const [selectedPackId, setSelectedPackId] = useState<string>('all');

  useEffect(() => {
    setSelectedPackId('all');
    const id = window.setTimeout(() => focusFirstTvElement(), 70);
    return () => window.clearTimeout(id);
  }, [project?.id, playlist?.id]);

  const trackById = useMemo(() => new Map(allTracks.map((t) => [t.id, t])), [allTracks]);
  const groupByTrackId = useMemo(() => {
    const map = new Map<string, TrackGroup>();
    for (const g of trackGroups) {
      for (const id of g.allTrackIds) map.set(id, g);
    }
    return map;
  }, [trackGroups]);

  const packs = project?.packs || [];

  const tracks = useMemo<MusicTrack[]>(() => {
    const ids = project
      ? selectedPackId === 'all'
        ? project.trackIds
        : packs.find((p) => p.id === selectedPackId)?.trackIds || project.trackIds
      : playlist
      ? playlist.ownTrackIds
      : [];
    const seen = new Set<string>();
    const out: MusicTrack[] = [];
    for (const id of ids) {
      const trk = trackById.get(id);
      if (trk && !seen.has(trk.id)) {
        seen.add(trk.id);
        out.push(trk);
      }
    }
    return out;
  }, [project, playlist, selectedPackId, packs, trackById]);

  const totalSec = useMemo(
    () => tracks.reduce((sum, t) => sum + (t.durationSec || 0), 0),
    [tracks]
  );

  const title = project?.title || playlist?.title || '';
  const badge = project ? project.kind.toUpperCase() : 'PLAYLIST';
  const trackCovers = project ? getProjectTrackIndividualCovers(tracks) : [];

  return (
    <div className="space-y-8 pb-12">
      {/* Header Hero */}
      <div className="flex flex-col lg:flex-row items-start lg:items-end gap-8">
        <div className="w-[210px] h-[210px] xl:w-[240px] xl:h-[240px] rounded-3xl overflow-hidden shadow-2xl border border-white/15 shrink-0 bg-zinc-900">
          {project ? (
            <ProjectCoverArtwork
              title={project.title}
              projectCoverUrl={project.coverDataUrl}
              trackCoverUrls={trackCovers}
              gradientId={project.coverGradient}
            />
          ) : playlist?.coverDataUrl ? (
            <img src={playlist.coverDataUrl} alt={playlist.title} className="h-full w-full object-cover" />
          ) : (
            <div
              className={`h-full w-full bg-gradient-to-br ${getGradientClass(
                playlist?.coverGradient || 'emerald'
              )} flex items-center justify-center`}
            >
              <ListMusic size={64} className="text-white/85" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] border border-white/12 px-4 py-1.5 text-sm font-semibold text-zinc-200 cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>Retour</span>
            </button>
            <span className="rounded-full bg-[#8C271E]/35 border border-[#E05A4E]/50 px-3 py-1 text-xs font-bold tracking-widest text-[#FFCCC6]">
              {badge}
            </span>
          </div>

          <h1 className="text-4xl xl:text-5xl font-extrabold tracking-tight text-white truncate">
            {title}
          </h1>

          <p className="text-base text-zinc-400">
            {tracks.length} titre{tracks.length > 1 ? 's' : ''}
            {totalSec > 0 ? ` · ${Math.max(1, Math.round(totalSec / 60))} min` : ''}
            {project?.notes ? ` · ${project.notes}` : ''}
            {playlist?.description ? ` · ${playlist.description}` : ''}
          </p>

          <div data-tv-row="detail-actions" className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-autofocus="true"
              data-tv-scale="pill"
              disabled={tracks.length === 0}
              onClick={() => {
                if (tracks.length > 0) onPlayTrack(tracks[0], tracks);
              }}
              className="inline-flex items-center gap-2.5 rounded-2xl bg-[#8C271E] hover:bg-[#A63126] text-white px-7 py-3.5 text-base font-bold cursor-pointer disabled:opacity-40 shadow-lg shadow-[#8C271E]/35"
            >
              <Play size={20} className="fill-current" />
              <span>Tout lire</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              disabled={tracks.length < 2}
              onClick={() => onPlayShuffled(tracks)}
              className="inline-flex items-center gap-2.5 rounded-2xl bg-white/[0.08] border border-white/15 text-white px-6 py-3.5 text-base font-semibold cursor-pointer disabled:opacity-40"
            >
              <Shuffle size={18} />
              <span>Aléatoire</span>
            </button>
          </div>
        </div>
      </div>

      {/* Optional Project Packs Filter Pills */}
      {packs.length > 0 && (
        <div data-tv-row="detail-packs" className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={() => setSelectedPackId('all')}
            className={`rounded-full px-4 py-2 text-sm font-bold border cursor-pointer ${
              selectedPackId === 'all'
                ? 'bg-white text-black border-white'
                : 'bg-white/[0.05] text-zinc-300 border-white/12'
            }`}
          >
            Tracklist complète ({project?.trackIds.length || 0})
          </button>
          {packs.map((pk) => (
            <button
              key={pk.id}
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={() => setSelectedPackId(pk.id)}
              className={`rounded-full px-4 py-2 text-sm font-bold border cursor-pointer ${
                selectedPackId === pk.id
                  ? 'bg-white text-black border-white'
                  : 'bg-white/[0.05] text-zinc-300 border-white/12'
              }`}
            >
              {pk.title} ({pk.trackIds.length})
            </button>
          ))}
        </div>
      )}

      {/* Tracklist */}
      <div className="space-y-2.5">
        {tracks.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-12 text-center text-zinc-400 text-lg">
            Aucun morceau dans cette sélection pour l’instant.
          </div>
        ) : (
          tracks.map((trk, idx) => {
            const grp = groupByTrackId.get(trk.id) || null;
            const parsed = parseTrackVersion(trk);
            return (
              <TvTrackRow
                key={trk.id}
                index={idx}
                track={trk}
                group={grp}
                projects={allProjects}
                isCurrent={currentTrackId === trk.id}
                isPlaying={isPlaying}
                versionLabel={parsed.versionLabel}
                onPlay={() => onPlayTrack(trk, tracks)}
                onFocusCover={onFocusCover}
              />
            );
          })
        )}
      </div>
    </div>
  );
}
