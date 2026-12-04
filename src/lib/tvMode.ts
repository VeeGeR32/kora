const TV_MODE_PREF_KEY = 'rowav_tv_mode_pref_v1';

const TV_UA_REGEX =
  /SmartTV|SMART-TV|Tizen|Web0S|webOS|NetCast|Android TV|GoogleTV|BRAVIA|AFT[A-Z0-9]|FireTV|Silk\/.*TV|AppleTV|CrKey|Roku|PlayStation|Xbox|Nintendo|HbbTV|VIDAA|Viera|Aquos|Philips|Hisense|TCL|MIBOX|Shield Android TV|KDL-|OLED\d{2}/i;

export function isSmartTvUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return TV_UA_REGEX.test(ua);
}

export function detectTvPlatformName(): string {
  if (typeof navigator === 'undefined') return 'Rodwav TV';
  const ua = navigator.userAgent || '';
  if (/Tizen/i.test(ua)) return 'Samsung Smart TV';
  if (/Web0S|webOS|NetCast/i.test(ua)) return 'LG webOS TV';
  if (/BRAVIA/i.test(ua)) return 'Sony Bravia TV';
  if (/AFT[A-Z0-9]|FireTV/i.test(ua)) return 'Fire TV';
  if (/Shield/i.test(ua)) return 'NVIDIA Shield TV';
  if (/Android TV|GoogleTV|MIBOX/i.test(ua)) return 'Android TV';
  if (/AppleTV/i.test(ua)) return 'Apple TV';
  if (/PlayStation/i.test(ua)) return 'PlayStation';
  if (/Xbox/i.test(ua)) return 'Xbox';
  if (/VIDAA|Hisense/i.test(ua)) return 'Hisense TV';
  if (/CrKey/i.test(ua)) return 'Chromecast TV';
  if (TV_UA_REGEX.test(ua)) return 'Smart TV';
  return 'Rodwav TV';
}

export function isTvUrlLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const { pathname, search, hash } = window.location;
  const cleanPath = pathname.replace(/\/+$/, '').toLowerCase();
  if (cleanPath === '/tv' || cleanPath.startsWith('/tv/')) return true;
  const params = new URLSearchParams(search);
  const tvParam = params.get('tv');
  if (tvParam === '1' || tvParam === 'true') return true;
  if (tvParam === '0' || tvParam === 'false') return false;
  if (hash.toLowerCase() === '#tv') return true;
  return false;
}

export function shouldStartInTvMode(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const tvParam = params.get('tv');
  if (tvParam === '0' || tvParam === 'false') return false;
  if (isTvUrlLocation()) return true;

  try {
    const pref = window.localStorage.getItem(TV_MODE_PREF_KEY);
    if (pref === 'tv') return true;
    if (pref === 'standard') return false;
  } catch {
    // ignore storage restrictions
  }

  return isSmartTvUserAgent();
}

export function setTvModePreference(mode: 'tv' | 'standard'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TV_MODE_PREF_KEY, mode);
  } catch {
    // ignore
  }
}

export function updateUrlForTvMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('tv');
    if (enabled) {
      url.pathname = '/tv';
      url.hash = '';
    } else if (url.pathname.replace(/\/+$/, '').toLowerCase().startsWith('/tv')) {
      url.pathname = '/';
      url.hash = '';
    }
    window.history.pushState({ tv: enabled }, '', url.toString());
  } catch {
    // ignore History API restrictions in sandboxed environments
  }
}

/** Keeps Smart TV / laptop screen awake while listening in TV mode */
export async function requestScreenWakeLock(): Promise<{ release: () => Promise<void> } | null> {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
  };
  if (!nav.wakeLock?.request) return null;
  try {
    return await nav.wakeLock.request('screen');
  } catch {
    return null;
  }
}
