import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Disc3, Pause, Play, Type } from 'lucide-react';
import type { LyricsDoc, MusicTrack } from '../../types';
import type { TrackGroup } from '../../lib/musicVersioning';
import { computeFourBarGrid } from '../../lib/audioAnalyzer';
import { parseLyricLines } from '../music/LyricLinesEditor';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { formatTvDuration } from './TvMediaCard';
import { focusFirstTvElement } from '../../lib/tvNavigation';

interface TvLyricsReaderProps {
  doc: LyricsDoc;
  linkedGroup: TrackGroup | null;
  allTracks: MusicTrack[];
  onBack: () => void;
}

type FontScale = 'md' | 'lg' | 'xl';

export function TvLyricsReader({ doc, linkedGroup, allTracks, onBack }: TvLyricsReaderProps) {
  const { currentTrack, isPlaying, duration, getLiveTime, playTrack, togglePlay, seek } =
    useAudioPlayer();

  const [fontScale, setFontScale] = useState<FontScale>('lg');
  const [liveSec, setLiveSec] = useState(0);
  const blockRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const lastScrolledRef = useRef(-1);

  useEffect(() => {
    const id = window.setTimeout(() => focusFirstTvElement(), 80);
    return () => window.clearTimeout(id);
  }, [doc.id]);

  const linkedTrack = useMemo(() => {
    if (linkedGroup) return linkedGroup.latestTrack;
    if (doc.linkedTrackId) return allTracks.find((t) => t.id === doc.linkedTrackId) || null;
    return null;
  }, [linkedGroup, doc.linkedTrackId, allTracks]);

  const isLinkedTrackActive = Boolean(
    currentTrack &&
      (currentTrack.id === linkedTrack?.id ||
        (linkedGroup && linkedGroup.allTrackIds.includes(currentTrack.id)))
  );

  useEffect(() => {
    if (!isLinkedTrackActive) return;
    setLiveSec(getLiveTime());
    if (!isPlaying) return;
    const id = window.setInterval(() => setLiveSec(getLiveTime()), 140);
    return () => window.clearInterval(id);
  }, [isLinkedTrackActive, isPlaying, getLiveTime]);

  const syncedBlocks = useMemo(() => {
    if (!doc.barBlocks || doc.barBlocks.length === 0 || !linkedTrack) return null;
    const refTrack = linkedGroup?.prodTrack || linkedTrack;
    const bpm = refTrack.bpm || linkedTrack.bpm;
    const dur = refTrack.durationSec || linkedTrack.durationSec || (isLinkedTrackActive ? duration : 0);
    if (!bpm || !dur) return null;
    const grid = computeFourBarGrid(dur, bpm, refTrack.barOffsetSec ?? linkedTrack.barOffsetSec ?? 0);
    const byIdx = new Map(doc.barBlocks.map((b) => [b.index, b]));
    const items = grid
      .map((g) => {
        const blk = byIdx.get(g.index);
        if (!blk || (blk.status === 'empty' && !blk.text.trim())) return null;
        return {
          ...g,
          sectionLabel: blk.sectionLabel || g.suggestedSection,
          note: blk.note,
          lines: blk.text.trim() ? parseLyricLines(blk.text) : [],
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    return items.length > 0 ? items : null;
  }, [doc.barBlocks, linkedTrack, linkedGroup?.prodTrack, isLinkedTrackActive, duration]);

  const plainLines = useMemo(() => parseLyricLines(doc.content || ''), [doc.content]);

  const activeBlockIdx = useMemo(() => {
    if (!syncedBlocks || !isLinkedTrackActive) return -1;
    const hit = syncedBlocks.find((b) => liveSec >= b.startSec - 0.12 && liveSec < b.endSec);
    return hit ? hit.index : -1;
  }, [syncedBlocks, isLinkedTrackActive, liveSec]);

  useEffect(() => {
    if (!isLinkedTrackActive || !isPlaying || activeBlockIdx < 0) return;
    if (activeBlockIdx === lastScrolledRef.current) return;
    lastScrolledRef.current = activeBlockIdx;
    blockRefs.current.get(activeBlockIdx)?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [isLinkedTrackActive, isPlaying, activeBlockIdx]);

  const textCls =
    fontScale === 'xl'
      ? 'text-4xl xl:text-5xl leading-snug'
      : fontScale === 'lg'
      ? 'text-2xl xl:text-3xl leading-relaxed'
      : 'text-xl leading-relaxed';

  return (
    <div className="space-y-6 pb-16 max-w-5xl mx-auto">
      {/* Teleprompter Top Bar */}
      <div
        data-tv-row="lyrics-toolbar"
        className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-white/[0.04] px-5 py-4"
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-2xl bg-white/[0.08] border border-white/12 px-4 py-2.5 text-sm font-bold text-white cursor-pointer shrink-0"
          >
            <ArrowLeft size={18} />
            <span>Retour</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold text-white truncate">
              {doc.title || 'Sans titre'}
            </h1>
            {linkedTrack && (
              <p className="text-xs text-[#F5A8A0] truncate flex items-center gap-1.5">
                <Disc3 size={12} />
                <span>
                  {linkedGroup?.baseTitle || linkedTrack.title}
                  {linkedTrack.bpm ? ` · ${Math.round(linkedTrack.bpm)} BPM` : ''}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {linkedTrack && (
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-autofocus="true"
              data-tv-scale="pill"
              onClick={() => {
                if (isLinkedTrackActive) togglePlay();
                else void playTrack(linkedTrack, 0);
              }}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#8C271E] hover:bg-[#A63126] text-white px-5 py-2.5 text-sm font-bold cursor-pointer shadow-lg shadow-[#8C271E]/30"
            >
              {isLinkedTrackActive && isPlaying ? (
                <>
                  <Pause size={18} className="fill-current" />
                  <span>Pause · {formatTvDuration(liveSec)}</span>
                </>
              ) : (
                <>
                  <Play size={18} className="fill-current" />
                  <span>Lancer le son</span>
                </>
              )}
            </button>
          )}

          {/* Font size controls */}
          <div className="flex items-center gap-1 rounded-2xl bg-black/40 border border-white/10 p-1">
            {(['md', 'lg', 'xl'] as FontScale[]).map((sz) => (
              <button
                key={sz}
                type="button"
                data-tv-focusable="true"
                data-tv-scale="pill"
                onClick={() => setFontScale(sz)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                  fontScale === sz ? 'bg-white text-black' : 'text-zinc-300'
                }`}
              >
                <Type size={sz === 'xl' ? 16 : sz === 'lg' ? 14 : 12} />
                <span>{sz === 'md' ? 'M' : sz === 'lg' ? 'L' : 'XL'}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Teleprompter Content */}
      {syncedBlocks ? (
        <div className="space-y-4">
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
                onClick={() => {
                  if (!linkedTrack) return;
                  if (isLinkedTrackActive) {
                    seek(blk.startSec);
                  } else {
                    void playTrack(linkedTrack, blk.startSec);
                  }
                }}
                className={`w-full rounded-3xl p-6 text-left border cursor-pointer transition-all ${
                  isActive
                    ? 'bg-[#8C271E]/32 border-[#E05A4E]/75 text-white shadow-xl shadow-[#8C271E]/25'
                    : 'bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono uppercase tracking-widest mb-3 text-[#F5A8A0]">
                  <span>
                    {blk.sectionLabel || `Mesures ${blk.startBar}–${blk.endBar}`}
                    {blk.note ? ` · ${blk.note}` : ''}
                  </span>
                  <span>{formatTvDuration(blk.startSec)}</span>
                </div>
                <div className="space-y-2">
                  {blk.lines.map((line, i) => (
                    <p
                      key={i}
                      className={`${textCls} font-semibold ${
                        line.fix ? 'text-amber-300' : isActive ? 'text-white' : 'text-zinc-100'
                      }`}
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
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8 xl:p-10 space-y-3">
          {plainLines.map((line, i) => (
            <p
              key={i}
              className={
                line.text.trim().startsWith('[')
                  ? 'text-sm font-mono uppercase tracking-[0.2em] text-[#F5A8A0] pt-5'
                  : `${textCls} font-semibold ${line.fix ? 'text-amber-300' : 'text-zinc-100'}`
              }
            >
              {line.text || '\u00A0'}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
