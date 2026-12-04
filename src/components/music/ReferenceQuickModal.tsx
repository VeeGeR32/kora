import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ExternalLink,
  Link2,
  Music2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { MusicReference, ReferenceAspect } from '../../types';
import { useApp } from '../../context/AppContext';
import { groupMusicTracks } from '../../lib/musicVersioning';
import {
  detectReferencePlatform,
  inferAspectsFromText,
  normalizeUrlInput,
  parseQuickReferenceInput,
  PLATFORM_META,
  REFERENCE_ASPECT_META,
  REFERENCE_ASPECTS_ORDER,
} from '../../lib/creativeRefs';

interface ReferenceQuickModalProps {
  open: boolean;
  editingRef?: MusicReference | null;
  defaultAspects?: ReferenceAspect[];
  onClose: () => void;
  onSaved?: (refId: string) => void;
}

export function ReferenceQuickModal({
  open,
  editingRef = null,
  defaultAspects,
  onClose,
  onSaved,
}: ReferenceQuickModalProps) {
  const { state, addMusicReference, updateMusicReference } = useApp();

  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [aspects, setAspects] = useState<ReferenceAspect[]>([]);
  const [linkedTrackId, setLinkedTrackId] = useState<string | null>(null);
  const [trackPickerOpen, setTrackPickerOpen] = useState(false);
  const [trackSearch, setTrackSearch] = useState('');

  const allGroups = useMemo(
    () => groupMusicTracks(state.musicTracks),
    [state.musicTracks]
  );

  useEffect(() => {
    if (!open) return;
    if (editingRef) {
      setUrlInput(editingRef.url || '');
      setTitleInput(editingRef.title || '');
      setNoteInput(editingRef.note || '');
      setAspects(editingRef.aspects || []);
      setLinkedTrackId(editingRef.linkedTrackId || null);
    } else {
      setUrlInput('');
      setTitleInput('');
      setNoteInput('');
      setAspects(defaultAspects || []);
      setLinkedTrackId(null);
    }
    setTrackPickerOpen(false);
    setTrackSearch('');
  }, [open, editingRef, defaultAspects]);

  const selectedTrackGroup = useMemo(
    () =>
      linkedTrackId
        ? allGroups.find((g) => g.allTrackIds.includes(linkedTrackId)) || null
        : null,
    [allGroups, linkedTrackId]
  );

  const filteredGroups = useMemo(() => {
    const q = trackSearch.trim().toLowerCase();
    if (!q) return allGroups.slice(0, 14);
    return allGroups
      .filter((g) => g.baseTitle.toLowerCase().includes(q))
      .slice(0, 14);
  }, [allGroups, trackSearch]);

  const previewUrl = normalizeUrlInput(urlInput);
  const previewPlatform = detectReferencePlatform(
    previewUrl,
    linkedTrackId || undefined
  );

  const toggleAspect = (asp: ReferenceAspect) => {
    setAspects((prev) =>
      prev.includes(asp) ? prev.filter((a) => a !== asp) : [...prev, asp]
    );
  };

  // Smart paste: if user pastes "https://instagram.com/... flow prod cumbia" into the URL field
  const handleUrlChange = (val: string) => {
    const hasSpaceAndUrl = /\s/.test(val.trim()) && /https?:\/\//i.test(val);
    if (hasSpaceAndUrl) {
      const parsed = parseQuickReferenceInput(val, linkedTrackId || undefined);
      setUrlInput(parsed.url || val);
      if (!titleInput.trim() && parsed.title) {
        setTitleInput(parsed.title);
      }
      if (parsed.aspects.length > 0 && aspects.length === 0) {
        setAspects(parsed.aspects);
      }
      return;
    }
    setUrlInput(val);
  };

  const handleTitleBlur = () => {
    if (aspects.length === 0 && titleInput.trim()) {
      const detected = inferAspectsFromText(titleInput);
      if (detected.length > 0) setAspects(detected);
    }
  };

  const canSubmit = Boolean(
    urlInput.trim() || titleInput.trim() || linkedTrackId
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (editingRef) {
      updateMusicReference(editingRef.id, {
        title: titleInput.trim() || editingRef.title,
        url: urlInput.trim() || undefined,
        linkedTrackId: linkedTrackId || undefined,
        aspects,
        note: noteInput.trim() || undefined,
      });
      onSaved?.(editingRef.id);
      onClose();
      return;
    }

    const newId = addMusicReference({
      title: titleInput.trim() || undefined,
      url: urlInput.trim() || undefined,
      linkedTrackId: linkedTrackId || undefined,
      aspects,
      note: noteInput.trim() || undefined,
    });
    onSaved?.(newId);
    onClose();
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[82] flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs"
        />

        <motion.div
          initial={{ opacity: 0, y: 22, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.97 }}
          className="relative z-10 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131317] border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-[#8C271E] text-white shadow-xs shadow-[#8C271E]/25 flex items-center justify-center shrink-0">
                <Sparkles size={15} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50 truncate">
                  {editingRef ? 'Modifier la référence' : 'Nouvelle référence'}
                </h2>
                <p className="text-[11px] text-slate-400 truncate">
                  Lien (Insta, TikTok, Spotify, YouTube…), son de l’app ou idée texte
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-5 space-y-4 overflow-y-auto flex-1"
          >
            {/* URL input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Lien externe (optionnel)
                </label>
                {previewUrl && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${PLATFORM_META[previewPlatform].badgeClass}`}
                  >
                    <ExternalLink size={9.5} />
                    {PLATFORM_META[previewPlatform].label}
                  </span>
                )}
              </div>
              <div className="relative">
                <Link2
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  autoFocus={!editingRef}
                  type="text"
                  value={urlInput}
                  onChange={(e) => handleUrlChange(e.target.value)}
                  placeholder="Colle un lien Instagram, TikTok, Spotify, YouTube…"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 pl-9 pr-3 py-2.5 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 outline-none focus:border-[#8C271E]"
                />
              </div>
            </div>

            {/* Title / Short description */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Titre / Ce qui t’intéresse
              </label>
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                onBlur={handleTitleBlur}
                placeholder="Ex. Flow prod cumbia, Je cours vers quelque chose, Visuel clip nuit…"
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 px-3 py-2.5 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 outline-none focus:border-[#8C271E]"
              />
            </div>

            {/* Aspect chips */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Aspects d’inspiration
              </label>
              <div className="flex flex-wrap gap-1.5">
                {REFERENCE_ASPECTS_ORDER.map((asp) => {
                  const meta = REFERENCE_ASPECT_META[asp];
                  const active = aspects.includes(asp);
                  return (
                    <button
                      key={asp}
                      type="button"
                      onClick={() => toggleAspect(asp)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                        active ? meta.activeChipClass : meta.chipClass
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          active ? 'bg-white' : meta.dotClass
                        }`}
                      />
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional linked app song */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Ou lier un son de ta bibliothèque
                </label>
                {selectedTrackGroup ? (
                  <button
                    type="button"
                    onClick={() => setLinkedTrackId(null)}
                    className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                  >
                    Retirer
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTrackPickerOpen((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8C271E] dark:text-[#F08B82] hover:underline cursor-pointer"
                  >
                    <Music2 size={11.5} />
                    {trackPickerOpen ? 'Fermer' : 'Choisir un son'}
                  </button>
                )}
              </div>

              {selectedTrackGroup && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#8C271E]/30 bg-[#8C271E]/8 dark:bg-[#8C271E]/18 px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Music2
                      size={13}
                      className="text-[#8C271E] dark:text-[#F08B82] shrink-0"
                    />
                    <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {selectedTrackGroup.baseTitle}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {selectedTrackGroup.latestVersionLabel}
                    </span>
                  </div>
                </div>
              )}

              {trackPickerOpen && !selectedTrackGroup && (
                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950 p-2.5 space-y-2">
                  <div className="relative">
                    <Search
                      size={12}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      value={trackSearch}
                      onChange={(e) => setTrackSearch(e.target.value)}
                      placeholder="Rechercher un de tes sons…"
                      className="w-full rounded-xl bg-white dark:bg-zinc-900 pl-7 pr-2.5 py-1.5 text-[11px] text-slate-900 dark:text-zinc-100 border border-slate-200/80 dark:border-zinc-800 outline-none"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-0.5">
                    {filteredGroups.length === 0 ? (
                      <p className="py-3 text-center text-[11px] text-slate-400">
                        Aucun son trouvé
                      </p>
                    ) : (
                      filteredGroups.map((g) => (
                        <button
                          key={g.groupKey}
                          type="button"
                          onClick={() => {
                            setLinkedTrackId(g.latestTrack.id);
                            if (!titleInput.trim()) {
                              setTitleInput(g.baseTitle);
                            }
                            setTrackPickerOpen(false);
                            setTrackSearch('');
                          }}
                          className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 dark:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition cursor-pointer"
                        >
                          <span className="truncate font-medium">
                            {g.baseTitle}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">
                            {g.latestVersionLabel}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Extra note */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Note libre (optionnel)
              </label>
              <textarea
                rows={2}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Détails, timecode (ex. 0:45), idée de mise en scène ou de placement…"
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 outline-none focus:border-[#8C271E] resize-none"
              />
            </div>

            {/* Submit footer */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-3.5 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="rounded-xl bg-[#8C271E] hover:bg-[#A32E24] disabled:opacity-40 text-white px-4 py-2 text-xs font-semibold shadow-sm shadow-[#8C271E]/25 transition cursor-pointer"
              >
                {editingRef ? 'Enregistrer' : 'Ajouter aux références'}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
