import { detectTvPlatformName, isSmartTvUserAgent, isTvUrlLocation } from './tvMode';

export type DeviceKind = 'mobile' | 'tablet' | 'desktop' | 'tv';

export interface LocalDeviceInfo {
  id: string;
  name: string;
  type: DeviceKind;
}

const TAB_DEVICE_ID_KEY = 'rowav_connect_tab_device_id_v1';

function detectDeviceMeta(): { name: string; type: DeviceKind } {
  if (typeof navigator === 'undefined') {
    return { name: 'Appareil Rodwav', type: 'desktop' };
  }
  if (isSmartTvUserAgent() || isTvUrlLocation()) {
    return { name: detectTvPlatformName(), type: 'tv' };
  }
  const ua = navigator.userAgent || '';
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    '';

  if (/iPhone/i.test(ua)) return { name: 'iPhone', type: 'mobile' };
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) {
    return { name: 'iPad', type: 'tablet' };
  }
  if (/Android/i.test(ua)) {
    if (/Mobile/i.test(ua)) return { name: 'Android', type: 'mobile' };
    return { name: 'Tablette Android', type: 'tablet' };
  }
  if (/Win/i.test(platform) || /Windows/i.test(ua)) return { name: 'PC Windows', type: 'desktop' };
  if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) return { name: 'Mac', type: 'desktop' };
  if (/Linux/i.test(platform) || /Linux/i.test(ua)) return { name: 'PC Linux', type: 'desktop' };
  return { name: 'Navigateur', type: 'desktop' };
}

let cachedDevice: LocalDeviceInfo | null = null;

export function setLocalDeviceTvOverride(isTv: boolean): void {
  if (!cachedDevice) {
    getLocalDeviceInfo();
  }
  if (!cachedDevice) return;
  if (isTv) {
    cachedDevice = {
      ...cachedDevice,
      name: detectTvPlatformName(),
      type: 'tv',
    };
  } else {
    const meta = detectDeviceMeta();
    cachedDevice = {
      ...cachedDevice,
      name: meta.name,
      type: meta.type,
    };
  }
}

/**
 * Uses `sessionStorage` so each browser tab has its own unique Connect identity
 * (while surviving page refreshes on the same tab). Prevents two tabs on the same PC
 * from sharing an identical `deviceId` and failing to control each other!
 */
export function getLocalDeviceInfo(): LocalDeviceInfo {
  if (cachedDevice) return cachedDevice;
  let id = '';
  if (typeof window !== 'undefined') {
    try {
      id = window.sessionStorage.getItem(TAB_DEVICE_ID_KEY) || '';
      if (!id) {
        id = `tab_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
        window.sessionStorage.setItem(TAB_DEVICE_ID_KEY, id);
      }
    } catch {
      id = `tab_${Math.random().toString(36).slice(2, 10)}`;
    }
  } else {
    id = 'tab_ssr';
  }
  const { name, type } = detectDeviceMeta();
  cachedDevice = { id, name, type };
  return cachedDevice;
}
