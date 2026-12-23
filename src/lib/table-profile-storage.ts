export interface StoredTableProfileRef {
  sessionId: string;
  sessionToken: string;
  tableNumber: number;
  qrSlug?: string | undefined;
  guestName: string;
  savedAt: number;
}

const STORAGE_KEY = 'maa_active_table_profile_v1';
const PROFILE_TTL_MS = 12 * 60 * 60 * 1000;
const CHANGE_EVENT = 'maa:table-profile-change';

export function readStoredTableProfile(): StoredTableProfileRef | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredTableProfileRef;
    if (!parsed?.sessionToken || !parsed?.sessionId || Date.now() - parsed.savedAt > PROFILE_TTL_MS) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredTableProfile(ref: StoredTableProfileRef): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ref));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredTableProfile(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // Ignore
  }
}

export function subscribeStoredTableProfile(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', handleStorage);
  };
}
