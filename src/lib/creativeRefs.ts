import type {
  MusicDraftStatus,
  ReferenceAspect,
  ReferencePlatform,
} from '../types';

export const REFERENCE_ASPECTS_ORDER: ReferenceAspect[] = [
  'flow',
  'visuel',
  'idee',
  'prod',
  'topline',
  'ambiance',
  'autre',
];

export const REFERENCE_ASPECT_META: Record<
  ReferenceAspect,
  {
    label: string;
    shortLabel: string;
    chipClass: string;
    activeChipClass: string;
    dotClass: string;
  }
> = {
  flow: {
    label: 'Flow',
    shortLabel: 'Flow',
    chipClass:
      'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
    activeChipClass: 'bg-amber-500 text-white border-amber-500',
    dotClass: 'bg-amber-500',
  },
  visuel: {
    label: 'Visuel',
    shortLabel: 'Visuel',
    chipClass:
      'bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/25',
    activeChipClass: 'bg-fuchsia-600 text-white border-fuchsia-600',
    dotClass: 'bg-fuchsia-500',
  },
  idee: {
    label: 'Idée',
    shortLabel: 'Idée',
    chipClass:
      'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
    activeChipClass: 'bg-sky-600 text-white border-sky-600',
    dotClass: 'bg-sky-500',
  },
  prod: {
    label: 'Prod / Instru',
    shortLabel: 'Prod',
    chipClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    activeChipClass: 'bg-emerald-600 text-white border-emerald-600',
    dotClass: 'bg-emerald-500',
  },
  topline: {
    label: 'Topline / Mélo',
    shortLabel: 'Topline',
    chipClass:
      'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
    activeChipClass: 'bg-violet-600 text-white border-violet-600',
    dotClass: 'bg-violet-500',
  },
  ambiance: {
    label: 'Ambiance',
    shortLabel: 'Ambiance',
    chipClass:
      'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
    activeChipClass: 'bg-rose-600 text-white border-rose-600',
    dotClass: 'bg-rose-500',
  },
  autre: {
    label: 'Autre',
    shortLabel: 'Autre',
    chipClass:
      'bg-slate-500/12 text-slate-700 dark:text-zinc-300 border-slate-500/20',
    activeChipClass: 'bg-slate-700 dark:bg-zinc-200 text-white dark:text-zinc-950 border-slate-700',
    dotClass: 'bg-slate-400',
  },
};

export const DRAFT_STATUS_ORDER: MusicDraftStatus[] = [
  'idee',
  'en-cours',
  'termine',
];

export const DRAFT_STATUS_META: Record<
  MusicDraftStatus,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  idee: {
    label: 'Idée',
    badgeClass:
      'bg-slate-100 dark:bg-zinc-800/90 text-slate-600 dark:text-zinc-300 border-slate-200/80 dark:border-zinc-700/80',
    dotClass: 'bg-slate-400',
  },
  'en-cours': {
    label: 'En cours',
    badgeClass:
      'bg-amber-500/14 text-amber-700 dark:text-amber-300 border-amber-500/30',
    dotClass: 'bg-amber-500',
  },
  termine: {
    label: 'Terminé',
    badgeClass:
      'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    dotClass: 'bg-emerald-500',
  },
};

export const PLATFORM_META: Record<
  ReferencePlatform,
  { label: string; badgeClass: string }
> = {
  instagram: {
    label: 'Instagram',
    badgeClass:
      'bg-pink-500/12 text-pink-700 dark:text-pink-300 border-pink-500/25',
  },
  tiktok: {
    label: 'TikTok',
    badgeClass:
      'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/25',
  },
  spotify: {
    label: 'Spotify',
    badgeClass:
      'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  },
  youtube: {
    label: 'YouTube',
    badgeClass:
      'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/25',
  },
  soundcloud: {
    label: 'SoundCloud',
    badgeClass:
      'bg-orange-500/14 text-orange-700 dark:text-orange-300 border-orange-500/25',
  },
  pinterest: {
    label: 'Pinterest',
    badgeClass:
      'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  },
  'app-track': {
    label: 'Son de l’app',
    badgeClass:
      'bg-[#8C271E]/14 text-[#8C271E] dark:text-[#F08B82] border-[#8C271E]/30',
  },
  text: {
    label: 'Idée',
    badgeClass:
      'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
  link: {
    label: 'Lien',
    badgeClass:
      'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  },
};

export function normalizeUrlInput(raw?: string): string | undefined {
  const trimmed = (raw || '').trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return undefined;
}

export function extractHostnameLabel(url?: string): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

export function detectReferencePlatform(
  url?: string,
  linkedTrackId?: string
): ReferencePlatform {
  const cleanUrl = (url || '').trim().toLowerCase();
  if (cleanUrl) {
    if (cleanUrl.includes('instagram.com') || cleanUrl.includes('instagr.am')) {
      return 'instagram';
    }
    if (cleanUrl.includes('tiktok.com')) {
      return 'tiktok';
    }
    if (cleanUrl.includes('spotify.com') || cleanUrl.includes('spotify.link')) {
      return 'spotify';
    }
    if (cleanUrl.includes('youtube.com') || cleanUrl.includes('youtu.be')) {
      return 'youtube';
    }
    if (cleanUrl.includes('soundcloud.com') || cleanUrl.includes('on.soundcloud.com')) {
      return 'soundcloud';
    }
    if (cleanUrl.includes('pinterest.') || cleanUrl.includes('pin.it')) {
      return 'pinterest';
    }
    return 'link';
  }
  if (linkedTrackId) return 'app-track';
  return 'text';
}

export function inferAspectsFromText(text: string): ReferenceAspect[] {
  const norm = (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const found = new Set<ReferenceAspect>();
  if (/\b(flow|flou|placement|rythme|cadence|debit)\b/.test(norm)) {
    found.add('flow');
  }
  if (/\b(visuel|clip|cover|pochette|da|photo|video|reel|esth|style|outfit|color)\b/.test(norm)) {
    found.add('visuel');
  }
  if (/\b(prod|instru|beat|cumbia|808|drum|sample|guitare|piano|synth|mix)\b/.test(norm)) {
    found.add('prod');
  }
  if (/\b(topline|melo|melodie|refrain|hook|chant|voix)\b/.test(norm)) {
    found.add('topline');
  }
  if (/\b(ambiance|vibe|mood|energie|univers|atmosph)\b/.test(norm)) {
    found.add('ambiance');
  }
  if (/\b(idee|theme|concept|histoire|sujet|phrase|punchline)\b/.test(norm)) {
    found.add('idee');
  }
  return Array.from(found);
}

const FIRST_URL_RE = /(https?:\/\/[^\s]+)/i;

/**
 * Parses a raw line such as "https://instagram.com/... flow prod cumbia"
 * or "Inspi https://open.spotify.com/... STRIP" into structured fields.
 */
export function parseQuickReferenceInput(
  rawText: string,
  linkedTrackId?: string,
  fallbackTrackTitle?: string
): {
  title: string;
  url?: string;
  platform: ReferencePlatform;
  aspects: ReferenceAspect[];
  note?: string;
} {
  const trimmed = (rawText || '').trim();
  const urlMatch = trimmed.match(FIRST_URL_RE);
  const url = urlMatch ? urlMatch[1].replace(/[.,;!?)]+$/, '') : undefined;
  const textWithoutUrl = url
    ? trimmed.replace(urlMatch![1], ' ').replace(/\s+/g, ' ').trim()
    : trimmed;

  const platform = detectReferencePlatform(url, linkedTrackId);
  const detectedAspects = inferAspectsFromText(textWithoutUrl);
  const aspects: ReferenceAspect[] =
    detectedAspects.length > 0
      ? detectedAspects
      : platform === 'text'
      ? ['idee']
      : [];

  let title = textWithoutUrl;
  if (!title) {
    if (fallbackTrackTitle) {
      title = fallbackTrackTitle;
    } else if (url) {
      title = `${PLATFORM_META[platform].label} · ${extractHostnameLabel(url)}`;
    } else {
      title = 'Nouvelle référence';
    }
  }

  // Keep a concise title and preserve longer details as note if needed
  let note: string | undefined;
  if (title.length > 90) {
    note = title;
    title = `${title.slice(0, 87).trim()}…`;
  }

  return {
    title,
    url,
    platform,
    aspects,
    note,
  };
}
