import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Disc3,
  ExternalLink,
  FileText,
  FolderKanban,
  Layers,
  Link2,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import type {
  MusicDraft,
  MusicDraftStatus,
  MusicReference,
  ReferenceAspect,
} from '../../types';
import { useApp } from '../../context/AppContext';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { groupMusicTracks, type TrackGroup } from '../../lib/musicVersioning';
import {
  DRAFT_STATUS_META,
  DRAFT_STATUS_ORDER,
  extractHostnameLabel,
  PLATFORM_META,
  REFERENCE_ASPECT_META,
  REFERENCE_ASPECTS_ORDER,
} from '../../lib/creativeRefs';

interface InspisStudioViewProps {
  initialTab?: 'references' | 'drafts';
  openTabRequest?: { tab: 'references' | 'drafts'; nonce: number } | null;
  openDraftRequest?: { draftId: string; nonce: number } | null;
  resetNonce?: number;
  onOpenTrack: (groupKey: string, trackId: string) => void;
  onOpenProject: (projectId: string) => void;
  onOpenLyricsDoc: (docId: string) => void;
  onRequestCreateReference: (
    onSaved?: (refId: string) => void,
    defaultAspects?: ReferenceAspect[]
  ) => void;
  onRequestEditReference: (ref: MusicReference) => void;
}

function fmtShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export function InspisStudioView({
  initialTab = 'references',
  openTabRequest = null,
  openDraftRequest = null,
  resetNonce = 0,
  onOpenTrack,
  onOpenProject,
  onOpenLyricsDoc,
  onRequestCreateReference,
  onRequestEditReference,
}: InspisStudioViewProps) {
  const {
    state,
    musicReferences,
    musicDrafts,
    addMusicReference,
    deleteMusicReference,
    importQuickNotesAsReferences,
    addMusicDraft,
    updateMusicDraft,
    deleteMusicDraft,
    addReferenceToDraft,
    updateDraftReferenceSlot,
    removeReferenceFromDraft,
    linkTrackToDraft,
    unlinkTrackFromDraft,
    linkProjectToDraft,
    addLyricsDoc,
    notify,
  } = useApp();
  const player = useAudioPlayer();

  const [activeTab, setActiveTab] = useState<'references' | 'drafts'>(initialTab);
  const [openDraftId, setOpenDraftId] = useState<string | null>(null);

  // References filters & quick-add bar
  const [refSearch, setRefSearch] = useState('');
  const [refAspectFilter, setRefAspectFilter] = useState<ReferenceAspect | 'all'>('all');
  const [refSourceFilter, setRefSourceFilter] = useState<'all' | 'links' | 'app-track' | 'text'>('all');
  const [quickInput, setQuickInput] = useState('');
  const [quickAspects, setQuickAspects] = useState<ReferenceAspect[]>([]);
  const [assigningRefId, setAssigningRefId] = useState<string | null>(null);
  const [assignRole, setAssignRole] = useState<ReferenceAspect>('idee');

  // Drafts list filters
  const [draftSearch, setDraftSearch] = useState('');
  const [draftStatusFilter, setDraftStatusFilter] = useState<MusicDraftStatus | 'all'>('all');
  const [draftProjectFilter, setDraftProjectFilter] = useState<string>('all');

  // Draft detail inline pickers
  const [refPickerOpen, setRefPickerOpen] = useState(false);
  const [refPickerSearch, setRefPickerSearch] = useState('');
  const [refPickerAspect, setRefPickerAspect] = useState<ReferenceAspect | 'all'>('all');
  const [refPickerRole, setRefPickerRole] = useState<ReferenceAspect>('flow');
  const [refPickerNote, setRefPickerNote] = useState('');

  const [trackLinkModalOpen, setTrackLinkModalOpen] = useState(false);
  const [trackLinkSearch, setTrackLinkSearch] = useState('');
  const [linkMarkV1, setLinkMarkV1] = useState(true);
  const [linkRenameTrack, setLinkRenameTrack] = useState(false);

  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [lyricsPickerOpen, setLyricsPickerOpen] = useState(false);
  const [editingSlotNoteId, setEditingSlotNoteId] = useState<string | null>(null);
  const [editingSlotNoteDraft, setEditingSlotNoteDraft] = useState('');

  useEffect(() => {
    if (openTabRequest) {
      setActiveTab(openTabRequest.tab);
      setOpenDraftId(null);
    }
  }, [openTabRequest?.nonce]);

  useEffect(() => {
    if (openDraftRequest && openDraftRequest.draftId) {
      setActiveTab('drafts');
      setOpenDraftId(openDraftRequest.draftId);
    }
  }, [openDraftRequest?.nonce]);

  useEffect(() => {
    if (resetNonce > 0) {
      setOpenDraftId(null);
    }
  }, [resetNonce]);

  const allGroups = useMemo(
    () => groupMusicTracks(state.musicTracks),
    [state.musicTracks]
  );

  const groupByKey = useMemo(
    () => new Map(allGroups.map((g) => [g.groupKey, g])),
    [allGroups]
  );

  const trackById = useMemo(
    () => new Map(state.musicTracks.map((t) => [t.id, t])),
    [state.musicTracks]
  );

  const refById = useMemo(
    () => new Map(musicReferences.map((r) => [r.id, r])),
    [musicReferences]
  );

  const projectById = useMemo(
    () => new Map(state.musicProjects.map((p) => [p.id, p])),
    [state.musicProjects]
  );

  const activeLyricsDocs = useMemo(
    () => state.lyricsDocs.filter((d) => !d.deletedAt),
    [state.lyricsDocs]
  );

  // Count how many legacy QuickNotes are not yet imported as References
  const unimportedQuickNotesCount = useMemo(() => {
    const importedIds = new Set(
      musicReferences.map((r) => r.sourceQuickNoteId).filter(Boolean)
    );
    let count = 0;
    for (const proj of state.musicProjects) {
      for (const n of proj.quickNotes || []) {
        if (!importedIds.has(`proj:${proj.id}:${n.id}`)) count += 1;
      }
    }
    for (const trk of state.musicTracks) {
      for (const n of trk.quickNotes || []) {
        if (!importedIds.has(`trk:${trk.id}:${n.id}`)) count += 1;
      }
    }
    return count;
  }, [musicReferences, state.musicProjects, state.musicTracks]);

  const resolveGroupForDraft = (draft: MusicDraft): TrackGroup | null => {
    if (draft.linkedTrackGroupKey) {
      const exact = groupByKey.get(draft.linkedTrackGroupKey);
      if (exact) return exact;
    }
    if (draft.linkedTrackId) {
      return allGroups.find((g) => g.allTrackIds.includes(draft.linkedTrackId!)) || null;
    }
    return null;
  };

  const resolvePlayableRefTrack = (ref: MusicReference) => {
    if (!ref.linkedTrackId) return { track: null, group: null };
    const trk = trackById.get(ref.linkedTrackId) || null;
    const grp = trk
      ? allGroups.find((g) => g.allTrackIds.includes(trk.id)) || null
      : null;
    return { track: grp?.latestTrack || trk, group: grp };
  };

  // Usage counts per reference
  const refUsageCount = useMemo(() => {
    const counts = new Map<string, { drafts: number; tracks: number }>();
    for (const r of musicReferences) {
      counts.set(r.id, {
        drafts: 0,
        tracks: r.linkedTrackGroupKeys?.length || 0,
      });
    }
    for (const d of musicDrafts) {
      const seen = new Set<string>();
      for (const s of d.referenceSlots) {
        if (seen.has(s.referenceId)) continue;
        seen.add(s.referenceId);
        const cur = counts.get(s.referenceId);
        if (cur) cur.drafts += 1;
      }
    }
    return counts;
  }, [musicReferences, musicDrafts]);

  const filteredRefs = useMemo(() => {
    const q = refSearch.trim().toLowerCase();
    return musicReferences.filter((r) => {
      if (refAspectFilter !== 'all' && !r.aspects.includes(refAspectFilter)) {
        return false;
      }
      if (refSourceFilter === 'links' && !r.url) return false;
      if (refSourceFilter === 'app-track' && !r.linkedTrackId) return false;
      if (refSourceFilter === 'text' && (r.url || r.linkedTrackId)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.note && r.note.toLowerCase().includes(q)) ||
        (r.url && r.url.toLowerCase().includes(q)) ||
        r.aspects.some((a) => REFERENCE_ASPECT_META[a].label.toLowerCase().includes(q))
      );
    });
  }, [musicReferences, refSearch, refAspectFilter, refSourceFilter]);

  const filteredDrafts = useMemo(() => {
    const q = draftSearch.trim().toLowerCase();
    return musicDrafts.filter((d) => {
      if (draftStatusFilter !== 'all' && d.status !== draftStatusFilter) {
        return false;
      }
      if (draftProjectFilter === 'none' && d.linkedProjectId) return false;
      if (
        draftProjectFilter !== 'all' &&
        draftProjectFilter !== 'none' &&
        d.linkedProjectId !== draftProjectFilter
      ) {
        return false;
      }
      if (!q) return true;
      const projTitle = d.linkedProjectId
        ? projectById.get(d.linkedProjectId)?.title.toLowerCase() || ''
        : '';
      const grpTitle = resolveGroupForDraft(d)?.baseTitle.toLowerCase() || '';
      const slotMatch = d.referenceSlots.some((s) => {
        const ref = refById.get(s.referenceId);
        return (
          ref?.title.toLowerCase().includes(q) ||
          (s.note && s.note.toLowerCase().includes(q))
        );
      });
      return (
        d.title.toLowerCase().includes(q) ||
        (d.notes && d.notes.toLowerCase().includes(q)) ||
        projTitle.includes(q) ||
        grpTitle.includes(q) ||
        slotMatch
      );
    });
  }, [
    musicDrafts,
    draftSearch,
    draftStatusFilter,
    draftProjectFilter,
    projectById,
    refById,
    groupByKey,
  ]);

  const activeDraft = useMemo(
    () => (openDraftId ? musicDrafts.find((d) => d.id === openDraftId) || null : null),
    [musicDrafts, openDraftId]
  );

  // Quick-add reference inline
  const handleQuickAddRef = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = quickInput.trim();
    if (!clean) return;
    addMusicReference({
      title: clean,
      aspects: quickAspects.length > 0 ? quickAspects : undefined,
    });
    setQuickInput('');
    setQuickAspects([]);
  };

  // Random combo generator when lacking inspiration
  const handleCreateRandomComboDraft = () => {
    if (musicReferences.length === 0) {
      notify('Ajoute d’abord quelques références dans ton dossier !');
      setActiveTab('references');
      return;
    }
    const pickOne = (aspect: ReferenceAspect, usedIds: Set<string>) => {
      const pool = musicReferences.filter(
        (r) => r.aspects.includes(aspect) && !usedIds.has(r.id)
      );
      if (pool.length === 0) return null;
      return pool[Math.floor(Math.random() * pool.length)];
    };

    const used = new Set<string>();
    const slots: MusicDraft['referenceSlots'] = [];
    const targetAspects: ReferenceAspect[] = ['idee', 'flow', 'prod', 'visuel'];
    for (const asp of targetAspects) {
      const picked = pickOne(asp, used);
      if (picked) {
        used.add(picked.id);
        slots.push({
          id: `dslot_${Math.random().toString(36).slice(2, 9)}`,
          referenceId: picked.id,
          role: asp,
        });
      }
    }
    // Fallback if user has refs without specific aspect tags
    if (slots.length === 0) {
      const shuffled = [...musicReferences].sort(() => Math.random() - 0.5).slice(0, 3);
      shuffled.forEach((r) => {
        slots.push({
          id: `dslot_${Math.random().toString(36).slice(2, 9)}`,
          referenceId: r.id,
          role: r.aspects[0] || 'idee',
        });
      });
    }

    const newId = addMusicDraft({
      title: `Mix d’inspis · ${new Date().toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
      })}`,
      status: 'idee',
      referenceSlots: slots,
    });
    setActiveTab('drafts');
    setOpenDraftId(newId);
  };

  const handlePlayToggle = (track: NonNullable<ReturnType<typeof resolvePlayableRefTrack>['track']>) => {
    if (player.currentTrack?.id === track.id) {
      player.togglePlay();
    } else {
      void player.playTrack(track, 0);
    }
  };

  // ================= DRAFT DETAIL VIEW =================
  if (activeDraft) {
    const linkedGroup = resolveGroupForDraft(activeDraft);
    const linkedProject = activeDraft.linkedProjectId
      ? projectById.get(activeDraft.linkedProjectId) || null
      : null;
    const linkedLyrics = activeDraft.linkedLyricsId
      ? activeLyricsDocs.find((l) => l.id === activeDraft.linkedLyricsId) || null
      : null;

    const pickerRefs = musicReferences.filter((r) => {
      if (refPickerAspect !== 'all' && !r.aspects.includes(refPickerAspect)) {
        return false;
      }
      const q = refPickerSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.note && r.note.toLowerCase().includes(q)) ||
        (r.url && r.url.toLowerCase().includes(q))
      );
    });

    const filteredLinkGroups = allGroups.filter((g) => {
      const q = trackLinkSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        g.baseTitle.toLowerCase().includes(q) ||
        g.versions.some((v) => v.track.title.toLowerCase().includes(q))
      );
    });

    const isPlayingLinked = Boolean(
      linkedGroup &&
        player.currentTrack?.id === linkedGroup.latestTrack.id &&
        player.isPlaying
    );

    return (
      <div className="space-y-5 pb-12">
        {/* Top Navigation Row */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setOpenDraftId(null);
              setRefPickerOpen(false);
              setTrackLinkModalOpen(false);
              setProjectPickerOpen(false);
              setLyricsPickerOpen(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800/80 transition cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Brouillons</span>
          </button>

          <button
            type="button"
            onClick={() => {
              deleteMusicDraft(activeDraft.id);
              setOpenDraftId(null);
            }}
            title="Supprimer ce brouillon"
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
          >
            <Trash2 size={13.5} />
            <span className="hidden sm:inline">Supprimer</span>
          </button>
        </div>

        {/* Draft Header Card (Title + Manual Status + Notes) */}
        <div className="tempo-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={activeDraft.title}
              onChange={(e) =>
                updateMusicDraft(activeDraft.id, { title: e.target.value })
              }
              onBlur={() => {
                if (!activeDraft.title.trim()) {
                  updateMusicDraft(activeDraft.id, { title: 'Nouveau brouillon' });
                }
              }}
              placeholder="Titre du brouillon…"
              className="flex-1 min-w-0 bg-transparent text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-zinc-50 outline-none border-b border-transparent focus:border-[#8C271E]/50 pb-0.5"
            />

            {/* Independent Manual Status Picker */}
            <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/90 dark:bg-zinc-900 p-1 self-start sm:self-auto shrink-0">
              {DRAFT_STATUS_ORDER.map((st) => {
                const meta = DRAFT_STATUS_META[st];
                const isActive = activeDraft.status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      updateMusicDraft(activeDraft.id, { status: st })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      isActive
                        ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-50 shadow-xs'
                        : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          <textarea
            rows={2}
            value={activeDraft.notes || ''}
            onChange={(e) =>
              updateMusicDraft(activeDraft.id, { notes: e.target.value })
            }
            placeholder="Direction globale, structure souhaitée, mood, idée de refrain…"
            className="w-full rounded-2xl border border-slate-200/75 dark:border-zinc-800/80 bg-slate-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5 text-xs text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 outline-none focus:border-[#8C271E]/50 resize-none leading-relaxed"
          />
        </div>

        {/* Connections Grid: Drive Song · Project · Lyrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* 1. Connected Drive Song */}
          <div className="tempo-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                <Disc3 size={12.5} className="text-[#8C271E] dark:text-[#F08B82]" />
                Son Drive lié
              </span>
              {linkedGroup && (
                <button
                  type="button"
                  onClick={() => unlinkTrackFromDraft(activeDraft.id)}
                  title="Délier ce son"
                  className="text-[10.5px] text-slate-400 hover:text-rose-500 inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Unlink size={10.5} /> Délier
                </button>
              )}
            </div>

            {linkedGroup ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#8C271E]/8 dark:bg-[#8C271E]/18 border border-[#8C271E]/25 p-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => handlePlayToggle(linkedGroup.latestTrack)}
                    className="h-8 w-8 rounded-full bg-[#8C271E] text-white flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90"
                  >
                    {isPlayingLinked ? (
                      <Pause size={13} fill="currentColor" />
                    ) : (
                      <Play size={13} fill="currentColor" className="ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenTrack(linkedGroup.groupKey, linkedGroup.latestTrack.id)
                    }
                    className="min-w-0 text-left cursor-pointer group"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-zinc-50 truncate group-hover:underline">
                      {linkedGroup.baseTitle}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                      {linkedGroup.latestVersionLabel}
                      {linkedGroup.versions.length > 1
                        ? ` · ${linkedGroup.versions.length} versions`
                        : ''}
                    </p>
                  </button>
                </div>
                <ChevronRight size={14} className="text-slate-400 shrink-0" />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTrackLinkSearch('');
                  setTrackLinkModalOpen(true);
                }}
                className="w-full rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 hover:border-[#8C271E] py-3 px-3 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-[#8C271E] dark:hover:text-[#F08B82] flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Link2 size={13} />
                Connecter un son (v1…)
              </button>
            )}
          </div>

          {/* 2. Connected Project */}
          <div className="tempo-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                <FolderKanban size={12.5} className="text-amber-500" />
                Projet (EP, Mixtape…)
              </span>
              {linkedProject && (
                <button
                  type="button"
                  onClick={() => linkProjectToDraft(activeDraft.id, null)}
                  className="text-[10.5px] text-slate-400 hover:text-rose-500 inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Unlink size={10.5} /> Délier
                </button>
              )}
            </div>

            {linkedProject ? (
              <button
                type="button"
                onClick={() => onOpenProject(linkedProject.id)}
                className="w-full flex items-center justify-between gap-2 rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5 text-left hover:bg-amber-500/15 transition cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-zinc-50 truncate">
                    {linkedProject.title}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-amber-700 dark:text-amber-300 font-semibold">
                    {linkedProject.kind} · {linkedProject.trackIds.length} son
                    {linkedProject.trackIds.length > 1 ? 's' : ''}
                  </p>
                </div>
                <ChevronRight size={14} className="text-amber-600 dark:text-amber-300 shrink-0" />
              </button>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProjectPickerOpen((v) => !v)}
                  className="w-full rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 hover:border-amber-500 py-3 px-3 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-300 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Plus size={13} />
                  Rattacher à un projet
                </button>
                {projectPickerOpen && (
                  <div className="mt-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1.5 shadow-lg space-y-0.5 max-h-44 overflow-y-auto">
                    {state.musicProjects.length === 0 ? (
                      <p className="py-3 text-center text-[11px] text-slate-400">
                        Aucun projet créé
                      </p>
                    ) : (
                      state.musicProjects.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            linkProjectToDraft(activeDraft.id, p.id);
                            setProjectPickerOpen(false);
                          }}
                          className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <span className="truncate font-medium">{p.title}</span>
                          <span className="text-[10px] uppercase text-slate-400 shrink-0">
                            {p.kind}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Connected Lyrics (Optional) */}
          <div className="tempo-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                <FileText size={12.5} className="text-emerald-500" />
                Texte / Paroles
              </span>
              {linkedLyrics && (
                <button
                  type="button"
                  onClick={() =>
                    updateMusicDraft(activeDraft.id, { linkedLyricsId: undefined })
                  }
                  className="text-[10.5px] text-slate-400 hover:text-rose-500 inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Unlink size={10.5} /> Délier
                </button>
              )}
            </div>

            {linkedLyrics ? (
              <button
                type="button"
                onClick={() => onOpenLyricsDoc(linkedLyrics.id)}
                className="w-full flex items-center justify-between gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-2.5 text-left hover:bg-emerald-500/15 transition cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-zinc-50 truncate">
                    {linkedLyrics.title}
                  </p>
                  <p className="text-[10px] text-emerald-700 dark:text-emerald-300">
                    Ouvrir dans Textes
                  </p>
                </div>
                <ChevronRight size={14} className="text-emerald-600 dark:text-emerald-300 shrink-0" />
              </button>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => setLyricsPickerOpen((v) => !v)}
                  className="w-full rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 hover:border-emerald-500 py-3 px-3 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <FileText size={13} />
                  Lier / Créer un texte
                </button>
                {lyricsPickerOpen && (
                  <div className="mt-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1.5 shadow-lg space-y-1 max-h-44 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => {
                        const newDocId = addLyricsDoc({
                          title: activeDraft.title || 'Nouveau texte',
                          linkedProjectId: activeDraft.linkedProjectId,
                          linkedTrackId: activeDraft.linkedTrackId,
                        });
                        updateMusicDraft(activeDraft.id, { linkedLyricsId: newDocId });
                        setLyricsPickerOpen(false);
                        onOpenLyricsDoc(newDocId);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                    >
                      <Plus size={12.5} />
                      Créer un texte « {activeDraft.title} »
                    </button>
                    {activeLyricsDocs.slice(0, 12).map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => {
                          updateMusicDraft(activeDraft.id, { linkedLyricsId: doc.id });
                          setLyricsPickerOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <span className="truncate">{doc.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Recipe / Picked References Card */}
        <div className="tempo-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
                <Sparkles size={14} className="text-amber-500" />
                Références piochées ({activeDraft.referenceSlots.length})
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Assemble les briques depuis ton dossier Références (ex. Flow réf #1, Visuel réf #2, Idée réf #3)
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRefPickerOpen((v) => !v);
                setRefPickerSearch('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#8C271E] hover:bg-[#A32E24] text-white px-3.5 py-2 text-xs font-semibold shadow-xs shadow-[#8C271E]/25 transition cursor-pointer"
            >
              <Plus size={13.5} />
              Piocher une référence
            </button>
          </div>

          {/* Inline Reference Picker */}
          {refPickerOpen && (
            <div className="rounded-2xl border border-[#8C271E]/30 bg-slate-50/90 dark:bg-zinc-950/90 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  1. Quel rôle dans ce brouillon ?
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onRequestCreateReference(
                      (newRefId) => {
                        addReferenceToDraft(
                          activeDraft.id,
                          newRefId,
                          refPickerRole,
                          refPickerNote
                        );
                        setRefPickerNote('');
                      },
                      [refPickerRole]
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8C271E] dark:text-[#F08B82] hover:underline cursor-pointer"
                >
                  <Plus size={11.5} />
                  Créer une nouvelle référence
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {REFERENCE_ASPECTS_ORDER.map((asp) => {
                  const meta = REFERENCE_ASPECT_META[asp];
                  const active = refPickerRole === asp;
                  return (
                    <button
                      key={asp}
                      type="button"
                      onClick={() => setRefPickerRole(asp)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                        active ? meta.activeChipClass : meta.chipClass
                      }`}
                    >
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                value={refPickerNote}
                onChange={(e) => setRefPickerNote(e.target.value)}
                placeholder="Note optionnelle pour ce brouillon (ex. utiliser juste le flow du refrain)…"
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs outline-none focus:border-[#8C271E]"
              />

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search
                    size={13}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    autoFocus
                    type="text"
                    value={refPickerSearch}
                    onChange={(e) => setRefPickerSearch(e.target.value)}
                    placeholder="Filtrer dans ton dossier Références…"
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-8 pr-3 py-1.5 text-xs outline-none"
                  />
                </div>
                <select
                  value={refPickerAspect}
                  onChange={(e) =>
                    setRefPickerAspect(e.target.value as ReferenceAspect | 'all')
                  }
                  className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-zinc-200 outline-none"
                >
                  <option value="all">Tous les tags</option>
                  {REFERENCE_ASPECTS_ORDER.map((a) => (
                    <option key={a} value={a}>
                      Tag : {REFERENCE_ASPECT_META[a].shortLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
                {pickerRefs.length === 0 ? (
                  <p className="py-5 text-center text-xs text-slate-400">
                    Aucune référence trouvée dans ton dossier.
                  </p>
                ) : (
                  pickerRefs.map((ref) => (
                    <button
                      key={ref.id}
                      type="button"
                      onClick={() => {
                        addReferenceToDraft(
                          activeDraft.id,
                          ref.id,
                          refPickerRole,
                          refPickerNote
                        );
                        setRefPickerNote('');
                      }}
                      className="w-full flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 hover:border-[#8C271E]/50 px-3 py-2 text-left transition cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold ${PLATFORM_META[ref.platform].badgeClass}`}
                          >
                            {PLATFORM_META[ref.platform].label}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                            {ref.title}
                          </span>
                        </div>
                        {ref.aspects.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {ref.aspects.map((a) => (
                              <span
                                key={a}
                                className="text-[9.5px] text-slate-400 font-medium"
                              >
                                #{REFERENCE_ASPECT_META[a].shortLabel}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#8C271E]/12 text-[#8C271E] dark:text-[#F08B82] px-2 py-1 text-[10.5px] font-semibold shrink-0">
                        <Plus size={11} />
                        {REFERENCE_ASPECT_META[refPickerRole].shortLabel}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Picked Reference Slots List */}
          {activeDraft.referenceSlots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-zinc-800 p-8 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Ce brouillon n’a pas encore de références attachées.
              </p>
              <button
                type="button"
                onClick={() => setRefPickerOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8C271E] dark:text-[#F08B82] hover:underline cursor-pointer"
              >
                <Plus size={13} />
                Piocher dans mon dossier Références
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {activeDraft.referenceSlots.map((slot) => {
                const ref = refById.get(slot.referenceId);
                if (!ref) return null;
                const roleMeta = REFERENCE_ASPECT_META[slot.role];
                const { track: playableTrack, group: playableGroup } =
                  resolvePlayableRefTrack(ref);
                const isPlayingRef = Boolean(
                  playableTrack &&
                    player.currentTrack?.id === playableTrack.id &&
                    player.isPlaying
                );
                const isEditingNote = editingSlotNoteId === slot.id;

                return (
                  <div
                    key={slot.id}
                    className="group rounded-2xl border border-slate-200/75 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-900/55 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Inline Role Switcher */}
                          <select
                            value={slot.role}
                            onChange={(e) =>
                              updateDraftReferenceSlot(activeDraft.id, slot.id, {
                                role: e.target.value as ReferenceAspect,
                              })
                            }
                            aria-label="Rôle de la référence"
                            className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold outline-none cursor-pointer ${roleMeta.chipClass}`}
                          >
                            {REFERENCE_ASPECTS_ORDER.map((a) => (
                              <option
                                key={a}
                                value={a}
                                className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100"
                              >
                                {REFERENCE_ASPECT_META[a].shortLabel}
                              </option>
                            ))}
                          </select>

                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${PLATFORM_META[ref.platform].badgeClass}`}
                          >
                            {PLATFORM_META[ref.platform].label}
                          </span>

                          <span className="text-xs font-bold text-slate-900 dark:text-zinc-50 break-words">
                            {ref.title}
                          </span>
                        </div>

                        {/* External link or playable internal track */}
                        <div className="flex items-center gap-2 flex-wrap">
                          {ref.url && (
                            <a
                              href={ref.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400 px-2 py-0.5 text-[11px] font-medium hover:underline"
                            >
                              <span>{extractHostnameLabel(ref.url)}</span>
                              <ExternalLink size={10} />
                            </a>
                          )}

                          {playableTrack && (
                            <div className="inline-flex items-center rounded-full bg-[#8C271E]/10 dark:bg-[#8C271E]/22 border border-[#8C271E]/25 overflow-hidden">
                              <button
                                type="button"
                                onClick={() => handlePlayToggle(playableTrack)}
                                className="h-6 w-6 flex items-center justify-center bg-[#8C271E] text-white shrink-0 cursor-pointer"
                              >
                                {isPlayingRef ? (
                                  <Pause size={10} fill="currentColor" />
                                ) : (
                                  <Play size={10} fill="currentColor" className="ml-0.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  playableGroup &&
                                  onOpenTrack(playableGroup.groupKey, playableTrack.id)
                                }
                                className="px-2.5 py-0.5 text-[11px] font-semibold text-[#8C271E] dark:text-[#F08B82] hover:underline cursor-pointer"
                              >
                                {playableGroup?.baseTitle || playableTrack.title}
                              </button>
                            </div>
                          )}
                        </div>

                        {ref.note && (
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            {ref.note}
                          </p>
                        )}

                        {/* Contextual draft note */}
                        {isEditingNote ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              updateDraftReferenceSlot(activeDraft.id, slot.id, {
                                note: editingSlotNoteDraft,
                              });
                              setEditingSlotNoteId(null);
                            }}
                            className="flex items-center gap-1.5 pt-0.5"
                          >
                            <input
                              autoFocus
                              type="text"
                              value={editingSlotNoteDraft}
                              onChange={(e) => setEditingSlotNoteDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') setEditingSlotNoteId(null);
                              }}
                              placeholder="Ce que tu veux reprendre ici…"
                              className="flex-1 rounded-lg border border-[#8C271E]/50 bg-white dark:bg-zinc-950 px-2.5 py-1 text-[11px] outline-none"
                            />
                            <button
                              type="submit"
                              className="p-1 rounded-lg bg-[#8C271E] text-white cursor-pointer"
                            >
                              <Check size={11} />
                            </button>
                          </form>
                        ) : slot.note ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSlotNoteId(slot.id);
                              setEditingSlotNoteDraft(slot.note || '');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded-lg px-2 py-0.5 hover:bg-amber-500/18 cursor-pointer"
                          >
                            <span>« {slot.note} »</span>
                            <Pencil size={9.5} className="opacity-70" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSlotNoteId(slot.id);
                              setEditingSlotNoteDraft('');
                            }}
                            className="text-[10.5px] text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                          >
                            + Ajouter une précision pour ce brouillon
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          removeReferenceFromDraft(activeDraft.id, slot.id)
                        }
                        title="Retirer de ce brouillon"
                        className="p-1.5 text-slate-400 hover:text-rose-500 transition cursor-pointer shrink-0"
                      >
                        <X size={13.5} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Connect Drive Song Modal */}
        <AnimatePresence>
          {trackLinkModalOpen && (
            <div className="fixed inset-0 z-[82] flex items-end sm:items-center justify-center p-0 sm:p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setTrackLinkModalOpen(false)}
                className="fixed inset-0 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs"
              />
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.97 }}
                className="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131317] border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[84vh] flex flex-col"
              >
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-zinc-800">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-50 truncate">
                      Connecter un son Drive à « {activeDraft.title} »
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Choisis le MP3 de ton Drive qui correspond à ce brouillon
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTrackLinkModalOpen(false)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="p-4 space-y-3 overflow-y-auto flex-1">
                  <div className="relative">
                    <Search
                      size={13.5}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      autoFocus
                      type="text"
                      value={trackLinkSearch}
                      onChange={(e) => setTrackLinkSearch(e.target.value)}
                      placeholder="Rechercher un son de ton Drive…"
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 pl-9 pr-3 py-2 text-xs outline-none focus:border-[#8C271E]"
                    />
                  </div>

                  {/* Optional labeling conveniences */}
                  <div className="rounded-xl bg-slate-50 dark:bg-zinc-900/70 border border-slate-200/70 dark:border-zinc-800 p-2.5 space-y-1.5">
                    <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={linkMarkV1}
                        onChange={(e) => setLinkMarkV1(e.target.checked)}
                        className="accent-[#8C271E] rounded"
                      />
                      <span>Marquer cette version comme « v1 »</span>
                    </label>
                    <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={linkRenameTrack}
                        onChange={(e) => setLinkRenameTrack(e.target.checked)}
                        className="accent-[#8C271E] rounded"
                      />
                      <span>
                        Renommer le son en « {activeDraft.title} »
                      </span>
                    </label>
                  </div>

                  <div className="space-y-1 max-h-[42vh] overflow-y-auto pr-0.5">
                    {filteredLinkGroups.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        Aucun son Drive trouvé.
                      </p>
                    ) : (
                      filteredLinkGroups.map((g) => (
                        <button
                          key={g.groupKey}
                          type="button"
                          onClick={() => {
                            linkTrackToDraft(
                              activeDraft.id,
                              g.groupKey,
                              g.latestTrack.id,
                              {
                                renameTrackToDraftTitle: linkRenameTrack,
                                setVersionLabel: linkMarkV1 ? 'v1' : undefined,
                              }
                            );
                            setTrackLinkModalOpen(false);
                          }}
                          className="w-full flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/70 dark:border-zinc-800 hover:border-[#8C271E]/60 hover:bg-slate-50 dark:hover:bg-zinc-900/70 px-3 py-2.5 text-left transition cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Disc3 size={15} className="text-slate-400 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                                {g.baseTitle}
                              </p>
                              <p className="font-mono text-[10px] text-slate-400 truncate">
                                {g.latestVersionLabel}
                                {g.versions.length > 1
                                  ? ` · ${g.versions.length} versions`
                                  : ''}
                              </p>
                            </div>
                          </div>
                          <span className="rounded-full bg-[#8C271E]/12 text-[#8C271E] dark:text-[#F08B82] px-2 py-0.5 text-[10px] font-semibold shrink-0">
                            Connecter
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ================= MAIN INSPIS VIEW (REFERENCES / DRAFTS) =================
  return (
    <div className="space-y-5 pb-12">
      {/* Header + Segmented Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-zinc-50 flex items-center gap-2.5">
            <Sparkles size={20} className="text-[#8C271E] dark:text-[#F08B82]" />
            Inspis & Brouillons
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Collecte tes références, assemble-les en brouillons, puis connecte-les à tes sons Drive ou projets.
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-zinc-900 p-1 self-start sm:self-auto border border-slate-200/70 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setActiveTab('references')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'references'
                ? 'bg-[#8C271E] text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            <Sparkles size={13} />
            <span>Références</span>
            <span className="font-mono text-[10px] opacity-80">
              {musicReferences.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('drafts')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'drafts'
                ? 'bg-[#8C271E] text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            <Layers size={13} />
            <span>Brouillons</span>
            <span className="font-mono text-[10px] opacity-80">
              {musicDrafts.length}
            </span>
          </button>
        </div>
      </div>

      {/* ================= TAB 1: GLOBAL REFERENCES FOLDER ================= */}
      {activeTab === 'references' && (
        <div className="space-y-4">
          {/* Optional Migration Banner for Legacy QuickNotes */}
          {unimportedQuickNotesCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/8 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles size={15} className="text-amber-500 shrink-0" />
                <p className="text-xs text-slate-700 dark:text-zinc-200">
                  <span className="font-semibold">
                    {unimportedQuickNotesCount} note{unimportedQuickNotesCount > 1 ? 's' : ''}
                  </span>{' '}
                  trouvée{unimportedQuickNotesCount > 1 ? 's' : ''} dans tes anciens Pense-bête (sons & projets).
                </p>
              </div>
              <button
                type="button"
                onClick={() => importQuickNotesAsReferences()}
                className="rounded-xl bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 text-xs font-semibold transition cursor-pointer shrink-0"
              >
                Importer dans Références
              </button>
            </div>
          )}

          {/* Fast Inline Capture Bar */}
          <form
            onSubmit={handleQuickAddRef}
            className="tempo-card rounded-2xl p-3.5 space-y-2.5"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                placeholder="Colle un lien (Insta, TikTok, Spotify, YouTube…) + note rapide, ou écris une idée…"
                className="flex-1 min-w-0 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 outline-none focus:border-[#8C271E]"
              />
              <button
                type="submit"
                disabled={!quickInput.trim()}
                className="rounded-xl bg-[#8C271E] hover:bg-[#A32E24] disabled:opacity-40 text-white px-3.5 py-2 text-xs font-semibold transition cursor-pointer shrink-0"
              >
                Ajouter
              </button>
              <button
                type="button"
                onClick={() => onRequestCreateReference()}
                title="Ajout complet (son de l’app, note détaillée…)"
                className="rounded-xl border border-slate-200 dark:border-zinc-800 hover:border-[#8C271E]/50 px-2.5 py-2 text-xs font-semibold text-slate-600 dark:text-zinc-300 inline-flex items-center gap-1 transition cursor-pointer shrink-0"
              >
                <Music2 size={13} />
                <span className="hidden sm:inline">Son / Détails</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10.5px] font-medium text-slate-400 mr-1">
                Tags :
              </span>
              {REFERENCE_ASPECTS_ORDER.map((asp) => {
                const meta = REFERENCE_ASPECT_META[asp];
                const active = quickAspects.includes(asp);
                return (
                  <button
                    key={asp}
                    type="button"
                    onClick={() =>
                      setQuickAspects((prev) =>
                        prev.includes(asp)
                          ? prev.filter((a) => a !== asp)
                          : [...prev, asp]
                      )
                    }
                    className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition cursor-pointer ${
                      active ? meta.activeChipClass : meta.chipClass
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>
          </form>

          {/* Search & Aspect Filters */}
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                size={13.5}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={refSearch}
                onChange={(e) => setRefSearch(e.target.value)}
                placeholder="Rechercher dans tes références…"
                className="w-full rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-xs outline-none focus:border-[#8C271E]"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'all', label: 'Tout' },
                  { id: 'links', label: 'Liens' },
                  { id: 'app-track', label: 'Sons app' },
                  { id: 'text', label: 'Idées' },
                ] as const
              ).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setRefSourceFilter(src.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    refSourceFilter === src.id
                      ? 'bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                      : 'bg-slate-100 dark:bg-zinc-900 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setRefAspectFilter('all')}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold shrink-0 transition cursor-pointer ${
                refAspectFilter === 'all'
                  ? 'bg-[#8C271E] text-white border-[#8C271E]'
                  : 'border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:border-slate-400'
              }`}
            >
              Tous ({musicReferences.length})
            </button>
            {REFERENCE_ASPECTS_ORDER.map((asp) => {
              const meta = REFERENCE_ASPECT_META[asp];
              const count = musicReferences.filter((r) =>
                r.aspects.includes(asp)
              ).length;
              const active = refAspectFilter === asp;
              return (
                <button
                  key={asp}
                  type="button"
                  onClick={() => setRefAspectFilter(asp)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold shrink-0 transition cursor-pointer ${
                    active ? meta.activeChipClass : meta.chipClass
                  }`}
                >
                  <span>{meta.shortLabel}</span>
                  {count > 0 && <span className="font-mono text-[10px] opacity-80">{count}</span>}
                </button>
              );
            })}
          </div>

          {/* References Grid */}
          {filteredRefs.length === 0 ? (
            <div className="tempo-card rounded-3xl p-10 text-center space-y-2">
              <p className="text-xs text-slate-400">
                {musicReferences.length === 0
                  ? 'Ton dossier Références est vide — colle un lien Insta/TikTok/Spotify, choisis un son de ta bibliothèque ou note une idée ci-dessus.'
                  : 'Aucune référence ne correspond à ces filtres.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredRefs.map((ref) => {
                const { track: playableTrack, group: playableGroup } =
                  resolvePlayableRefTrack(ref);
                const isPlayingRef = Boolean(
                  playableTrack &&
                    player.currentTrack?.id === playableTrack.id &&
                    player.isPlaying
                );
                const usage = refUsageCount.get(ref.id) || { drafts: 0, tracks: 0 };
                const isAssigning = assigningRefId === ref.id;

                return (
                  <div
                    key={ref.id}
                    className="group tempo-card rounded-2xl p-4 space-y-2.5 hover:border-slate-300 dark:hover:border-zinc-700 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${PLATFORM_META[ref.platform].badgeClass}`}
                          >
                            {PLATFORM_META[ref.platform].label}
                          </span>
                          {ref.aspects.map((asp) => (
                            <span
                              key={asp}
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${REFERENCE_ASPECT_META[asp].chipClass}`}
                            >
                              {REFERENCE_ASPECT_META[asp].shortLabel}
                            </span>
                          ))}
                        </div>

                        <p className="text-xs font-bold text-slate-900 dark:text-zinc-50 leading-snug break-words">
                          {ref.title}
                        </p>

                        {ref.note && (
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed break-words">
                            {ref.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRequestEditReference(ref)}
                          title="Modifier"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMusicReference(ref.id)}
                          title="Supprimer"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    {/* Playable / External link row */}
                    <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-slate-100 dark:border-zinc-800/70">
                      <div className="flex items-center gap-2 flex-wrap">
                        {ref.url && (
                          <a
                            href={ref.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400 px-2 py-1 text-[11px] font-semibold hover:underline"
                          >
                            <span>{extractHostnameLabel(ref.url)}</span>
                            <ExternalLink size={10} />
                          </a>
                        )}

                        {playableTrack && (
                          <div className="inline-flex items-center rounded-full bg-[#8C271E]/10 dark:bg-[#8C271E]/22 border border-[#8C271E]/25 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => handlePlayToggle(playableTrack)}
                              className="h-6 w-6 flex items-center justify-center bg-[#8C271E] text-white shrink-0 cursor-pointer"
                            >
                              {isPlayingRef ? (
                                <Pause size={10} fill="currentColor" />
                              ) : (
                                <Play size={10} fill="currentColor" className="ml-0.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                playableGroup &&
                                onOpenTrack(playableGroup.groupKey, playableTrack.id)
                              }
                              className="px-2.5 py-0.5 text-[11px] font-semibold text-[#8C271E] dark:text-[#F08B82] hover:underline cursor-pointer"
                            >
                              {playableGroup?.baseTitle || playableTrack.title}
                            </button>
                          </div>
                        )}

                        {(usage.drafts > 0 || usage.tracks > 0) && (
                          <span className="text-[10px] font-mono text-slate-400">
                            {usage.drafts > 0
                              ? `${usage.drafts} brouillon${usage.drafts > 1 ? 's' : ''}`
                              : ''}
                            {usage.drafts > 0 && usage.tracks > 0 ? ' · ' : ''}
                            {usage.tracks > 0
                              ? `${usage.tracks} son${usage.tracks > 1 ? 's' : ''}`
                              : ''}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (isAssigning) {
                            setAssigningRefId(null);
                          } else {
                            setAssigningRefId(ref.id);
                            setAssignRole(ref.aspects[0] || 'idee');
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-zinc-800/90 hover:bg-[#8C271E]/15 hover:text-[#8C271E] dark:hover:text-[#F08B82] px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 transition cursor-pointer"
                      >
                        <Layers size={11} />
                        + Brouillon
                      </button>
                    </div>

                    {/* Inline Quick Assign to Draft */}
                    {isAssigning && (
                      <div className="rounded-xl border border-[#8C271E]/25 bg-slate-50 dark:bg-zinc-950 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-semibold text-slate-500">
                            Utiliser comme :
                          </span>
                          <select
                            value={assignRole}
                            onChange={(e) =>
                              setAssignRole(e.target.value as ReferenceAspect)
                            }
                            className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2 py-0.5 text-[11px] font-semibold outline-none"
                          >
                            {REFERENCE_ASPECTS_ORDER.map((a) => (
                              <option key={a} value={a}>
                                {REFERENCE_ASPECT_META[a].shortLabel}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1 max-h-36 overflow-y-auto">
                          <button
                            type="button"
                            onClick={() => {
                              const newDraftId = addMusicDraft({
                                title: ref.title.slice(0, 48),
                                referenceSlots: [
                                  {
                                    id: `dslot_${Math.random().toString(36).slice(2, 9)}`,
                                    referenceId: ref.id,
                                    role: assignRole,
                                  },
                                ],
                              });
                              setAssigningRefId(null);
                              setActiveTab('drafts');
                              setOpenDraftId(newDraftId);
                            }}
                            className="w-full flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#8C271E] dark:text-[#F08B82] hover:bg-[#8C271E]/10 cursor-pointer"
                          >
                            <Plus size={12} />
                            Créer un nouveau brouillon avec cette réf
                          </button>
                          {musicDrafts.map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => {
                                addReferenceToDraft(d.id, ref.id, assignRole);
                                setAssigningRefId(null);
                                notify(`Ajoutée au brouillon « ${d.title} » ✓`);
                              }}
                              className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 dark:text-zinc-200 hover:bg-slate-200/60 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              <span className="truncate font-medium">{d.title}</span>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {DRAFT_STATUS_META[d.status].label}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: DRAFTS (BROUILLONS) ================= */}
      {activeTab === 'drafts' && (
        <div className="space-y-4">
          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const id = addMusicDraft({ title: 'Nouveau brouillon' });
                  setOpenDraftId(id);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#8C271E] hover:bg-[#A32E24] text-white px-3.5 py-2 text-xs font-semibold shadow-sm shadow-[#8C271E]/25 transition cursor-pointer"
              >
                <Plus size={14} />
                Nouveau brouillon
              </button>
              <button
                type="button"
                onClick={handleCreateRandomComboDraft}
                title="Créer un brouillon en piochant des références au hasard"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 hover:border-[#8C271E]/50 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
              >
                <Shuffle size={13} className="text-[#8C271E] dark:text-[#F08B82]" />
                Piocher un combo
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap flex-1 sm:flex-initial justify-end">
              <div className="relative flex-1 sm:w-52">
                <Search
                  size={13}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={draftSearch}
                  onChange={(e) => setDraftSearch(e.target.value)}
                  placeholder="Rechercher un brouillon…"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#8C271E]"
                />
              </div>

              {state.musicProjects.length > 0 && (
                <select
                  value={draftProjectFilter}
                  onChange={(e) => setDraftProjectFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-zinc-200 outline-none"
                >
                  <option value="all">Tous les projets</option>
                  <option value="none">Sans projet</option>
                  {state.musicProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      Projet : {p.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Status Filter Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setDraftStatusFilter('all')}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                draftStatusFilter === 'all'
                  ? 'bg-[#8C271E] text-white border-[#8C271E]'
                  : 'border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300'
              }`}
            >
              Tous ({musicDrafts.length})
            </button>
            {DRAFT_STATUS_ORDER.map((st) => {
              const meta = DRAFT_STATUS_META[st];
              const count = musicDrafts.filter((d) => d.status === st).length;
              const active = draftStatusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setDraftStatusFilter(st)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-slate-900 dark:border-zinc-100'
                      : meta.badgeClass
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                  <span>{meta.label}</span>
                  <span className="font-mono text-[10px] opacity-75">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Drafts Cards Grid */}
          {filteredDrafts.length === 0 ? (
            <div className="tempo-card rounded-3xl p-10 text-center space-y-2">
              <p className="text-xs text-slate-400">
                {musicDrafts.length === 0
                  ? 'Aucun brouillon pour le moment — crée ton premier brouillon pour assembler des références (Flow, Visuel, Idée…) et le connecter à un son ou un projet.'
                  : 'Aucun brouillon ne correspond à ces filtres.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredDrafts.map((draft) => {
                const statusMeta = DRAFT_STATUS_META[draft.status];
                const linkedGroup = resolveGroupForDraft(draft);
                const linkedProject = draft.linkedProjectId
                  ? projectById.get(draft.linkedProjectId) || null
                  : null;
                const isPlayingDraftTrack = Boolean(
                  linkedGroup &&
                    player.currentTrack?.id === linkedGroup.latestTrack.id &&
                    player.isPlaying
                );

                return (
                  <div
                    key={draft.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setOpenDraftId(draft.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setOpenDraftId(draft.id);
                    }}
                    className="group tempo-card rounded-2xl p-4 space-y-3 hover:border-[#8C271E]/50 transition cursor-pointer flex flex-col justify-between text-left"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-50 leading-snug line-clamp-2 group-hover:text-[#8C271E] dark:group-hover:text-[#F08B82] transition">
                          {draft.title}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold shrink-0 ${statusMeta.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                          {statusMeta.label}
                        </span>
                      </div>

                      {draft.notes && (
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                          {draft.notes}
                        </p>
                      )}

                      {/* Reference Slots Summary */}
                      {draft.referenceSlots.length > 0 ? (
                        <div className="space-y-1">
                          {draft.referenceSlots.slice(0, 3).map((slot) => {
                            const ref = refById.get(slot.referenceId);
                            if (!ref) return null;
                            return (
                              <div
                                key={slot.id}
                                className="flex items-center gap-1.5 text-[11px] min-w-0"
                              >
                                <span
                                  className={`rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold shrink-0 ${REFERENCE_ASPECT_META[slot.role].chipClass}`}
                                >
                                  {REFERENCE_ASPECT_META[slot.role].shortLabel}
                                </span>
                                <span className="text-slate-700 dark:text-zinc-300 truncate">
                                  {ref.title}
                                </span>
                              </div>
                            );
                          })}
                          {draft.referenceSlots.length > 3 && (
                            <p className="text-[10px] text-slate-400">
                              +{draft.referenceSlots.length - 3} autre
                              {draft.referenceSlots.length - 3 > 1 ? 's' : ''} référence
                              {draft.referenceSlots.length - 3 > 1 ? 's' : ''}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] italic text-slate-400">
                          Aucune référence piochée
                        </p>
                      )}
                    </div>

                    {/* Connected Track / Project Badges Footer */}
                    <div className="pt-2.5 border-t border-slate-100 dark:border-zinc-800/70 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        {linkedGroup && (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlayToggle(linkedGroup.latestTrack);
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-[#8C271E]/12 text-[#8C271E] dark:text-[#F08B82] border border-[#8C271E]/25 px-2 py-0.5 text-[10.5px] font-semibold max-w-[160px]"
                          >
                            {isPlayingDraftTrack ? (
                              <Pause size={9.5} fill="currentColor" className="shrink-0" />
                            ) : (
                              <Play size={9.5} fill="currentColor" className="shrink-0" />
                            )}
                            <span className="truncate">{linkedGroup.baseTitle}</span>
                          </span>
                        )}
                        {linkedProject && (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenProject(linkedProject.id);
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 px-2 py-0.5 text-[10.5px] font-semibold max-w-[140px] hover:underline"
                          >
                            <FolderKanban size={9.5} className="shrink-0" />
                            <span className="truncate">{linkedProject.title}</span>
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        {fmtShortDate(draft.updatedAt)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
