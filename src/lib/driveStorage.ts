import type { FirebaseUserConfig } from '../types';
import { getCurrentFirebaseIdToken, getEnvFirebaseConfig } from './firebase';

export const PRIMARY_DRIVE_FOLDER_KEY = 'rowav_primary_drive_folder_id';
const USER_DRIVE_WRITE_TOKEN_KEY = 'rowav_user_drive_write_token_v1';

export function getCachedPrimaryDriveFolderId(): string | null {
  try {
    return localStorage.getItem(PRIMARY_DRIVE_FOLDER_KEY) || null;
  } catch {
    return null;
  }
}

export function setCachedPrimaryDriveFolderId(folderId: string | null) {
  try {
    if (folderId) localStorage.setItem(PRIMARY_DRIVE_FOLDER_KEY, folderId);
    else localStorage.removeItem(PRIMARY_DRIVE_FOLDER_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getCachedUserDriveWriteToken(): string | null {
  try {
    const raw = sessionStorage.getItem(USER_DRIVE_WRITE_TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: string; expiresAt?: number };
    if (!parsed.token || !parsed.expiresAt || Date.now() >= parsed.expiresAt) {
      sessionStorage.removeItem(USER_DRIVE_WRITE_TOKEN_KEY);
      return null;
    }
    return parsed.token;
  } catch {
    return null;
  }
}

export function setCachedUserDriveWriteToken(token: string, ttlMs = 50 * 60 * 1000) {
  try {
    sessionStorage.setItem(
      USER_DRIVE_WRITE_TOKEN_KEY,
      JSON.stringify({ token, expiresAt: Date.now() + ttlMs })
    );
  } catch {
    // ignore storage errors
  }
}

export function clearCachedUserDriveWriteToken() {
  try {
    sessionStorage.removeItem(USER_DRIVE_WRITE_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function uploadCoverToUserDrive(
  folderId: string,
  dataUrl: string,
  name?: string,
  firebaseConfig?: FirebaseUserConfig | null,
  explicitUserDriveToken?: string | null
): Promise<{
  ok: boolean;
  url?: string;
  readonly?: boolean;
  needsUserOAuth?: boolean;
  error?: string;
}> {
  try {
    const resolved = firebaseConfig?.apiKey ? firebaseConfig : getEnvFirebaseConfig();
    const idToken = await getCurrentFirebaseIdToken(resolved);
    if (!idToken) return { ok: false, error: 'Non connecté' };

    const userDriveToken = explicitUserDriveToken || getCachedUserDriveWriteToken();
    const res = await fetch('/api/drive-storage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        ...(userDriveToken ? { 'X-Google-Drive-Token': userDriveToken } : {}),
      },
      body: JSON.stringify({
        action: 'upload_cover',
        folderId,
        dataUrl,
        name: name || `cover_${Date.now()}`,
      }),
    });
    const data = await res.json();
    if (data?.tokenExpired) {
      clearCachedUserDriveWriteToken();
    }
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        readonly: Boolean(data?.readonly),
        needsUserOAuth: Boolean(data?.needsUserOAuth),
        error: data?.error || 'Upload Drive impossible',
      };
    }
    return { ok: true, url: data.url };
  } catch (err) {
    return { ok: false, error: (err as Error)?.message || 'Erreur réseau Drive' };
  }
}

export async function syncStudioBackupToUserDrive(
  folderId: string,
  payload: {
    profile: Record<string, unknown>;
    musicProjects: unknown[];
    playlists: unknown[];
    lyricsFolders: unknown[];
    lyricsDocs: unknown[];
    musicReferences?: unknown[];
    musicDrafts?: unknown[];
  },
  firebaseConfig?: FirebaseUserConfig | null,
  explicitUserDriveToken?: string | null
): Promise<{
  ok: boolean;
  readonly?: boolean;
  needsUserOAuth?: boolean;
  syncedAt?: string;
  error?: string;
}> {
  try {
    const resolved = firebaseConfig?.apiKey ? firebaseConfig : getEnvFirebaseConfig();
    const idToken = await getCurrentFirebaseIdToken(resolved);
    if (!idToken) return { ok: false, error: 'Non connecté' };

    const userDriveToken = explicitUserDriveToken || getCachedUserDriveWriteToken();
    const res = await fetch('/api/drive-storage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        ...(userDriveToken ? { 'X-Google-Drive-Token': userDriveToken } : {}),
      },
      body: JSON.stringify({
        action: 'sync_studio_data',
        folderId,
        ...payload,
      }),
    });
    const data = await res.json();
    if (data?.tokenExpired) {
      clearCachedUserDriveWriteToken();
    }
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        readonly: Boolean(data?.readonly),
        needsUserOAuth: Boolean(data?.needsUserOAuth),
        error: data?.error || 'Sauvegarde Drive impossible',
      };
    }
    return { ok: true, syncedAt: data.syncedAt };
  } catch (err) {
    return { ok: false, error: (err as Error)?.message || 'Erreur réseau Drive' };
  }
}

export interface DriveBackupRevision {
  id: string;
  modifiedTime?: string;
  size?: string;
}

export interface StudioDriveBackupPayload {
  syncedAt?: string;
  profile?: Record<string, unknown>;
  musicProjects?: unknown[];
  playlists?: unknown[];
  lyricsFolders?: unknown[];
  lyricsDocs?: unknown[];
  musicReferences?: unknown[];
  musicDrafts?: unknown[];
}

export async function listStudioBackupsFromUserDrive(
  folderId: string | null | undefined,
  firebaseConfig?: FirebaseUserConfig | null
): Promise<{ ok: boolean; found: boolean; revisions: DriveBackupRevision[]; error?: string }> {
  try {
    const resolved = firebaseConfig?.apiKey ? firebaseConfig : getEnvFirebaseConfig();
    const idToken = await getCurrentFirebaseIdToken(resolved);
    if (!idToken) return { ok: false, found: false, revisions: [], error: 'Non connecté' };
    const userDriveToken = getCachedUserDriveWriteToken();
    const res = await fetch('/api/drive-storage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        ...(userDriveToken ? { 'X-Google-Drive-Token': userDriveToken } : {}),
      },
      body: JSON.stringify({
        action: 'list_studio_backups',
        folderId: folderId || 'root',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      return { ok: false, found: false, revisions: [], error: data?.error || 'Impossible de lister les sauvegardes' };
    }
    return {
      ok: true,
      found: Boolean(data.found),
      revisions: Array.isArray(data.revisions) ? data.revisions : [],
    };
  } catch (err) {
    return { ok: false, found: false, revisions: [], error: (err as Error)?.message || 'Erreur réseau Drive' };
  }
}

export async function loadStudioBackupFromUserDrive(
  folderId: string | null | undefined,
  firebaseConfig?: FirebaseUserConfig | null,
  revisionId?: string
): Promise<{
  ok: boolean;
  found: boolean;
  data?: StudioDriveBackupPayload;
  usedRevisionId?: string | null;
  revisions?: DriveBackupRevision[];
  error?: string;
}> {
  try {
    const resolved = firebaseConfig?.apiKey ? firebaseConfig : getEnvFirebaseConfig();
    const idToken = await getCurrentFirebaseIdToken(resolved);
    if (!idToken) return { ok: false, found: false, error: 'Non connecté' };
    const userDriveToken = getCachedUserDriveWriteToken();
    const res = await fetch('/api/drive-storage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        ...(userDriveToken ? { 'X-Google-Drive-Token': userDriveToken } : {}),
      },
      body: JSON.stringify({
        action: 'load_studio_data',
        folderId: folderId || 'root',
        ...(revisionId ? { revisionId } : {}),
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      return { ok: false, found: false, error: data?.error || 'Restauration impossible' };
    }
    return {
      ok: true,
      found: Boolean(data.found),
      data: data.data as StudioDriveBackupPayload | undefined,
      usedRevisionId: data.usedRevisionId || null,
      revisions: Array.isArray(data.revisions) ? data.revisions : [],
    };
  } catch (err) {
    return { ok: false, found: false, error: (err as Error)?.message || 'Erreur réseau Drive' };
  }
}
