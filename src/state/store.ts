import { Capacitor } from '@capacitor/core';
import { DEFAULT_MOLE_URI } from '../game/defaultMole';
import { isValidImageDataUrl } from '../game/crop';

/**
 * Local-only persistence. Nothing here ever touches the network: the chosen
 * photo is cropped/resized on device and stored as a data URL.
 */

export const STORAGE_KEYS = {
  customMole: 'wack.customMole.v1',
  bestScore: 'wack.bestScore.v1',
  sound: 'wack.sound.v1',
  vibration: 'wack.vibration.v1',
} as const;

export interface Settings {
  sound: boolean;
  vibration: boolean;
}

export const DEFAULT_SETTINGS: Settings = { sound: true, vibration: true };

export interface KVStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** Preferences plugin (SharedPreferences on Android) — loaded lazily. */
async function preferencesStore(): Promise<KVStore> {
  const { Preferences } = await import('@capacitor/preferences');
  return {
    async get(key) {
      const { value } = await Preferences.get({ key });
      return value ?? null;
    },
    async set(key, value) {
      await Preferences.set({ key, value });
    },
    async remove(key) {
      await Preferences.remove({ key });
    },
  };
}

/** Web/localStorage fallback, also used when the native plugin is unavailable. */
const localStorageStore: KVStore = {
  async get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async set(key, value) {
    window.localStorage.setItem(key, value);
  },
  async remove(key) {
    window.localStorage.removeItem(key);
  },
};

let storeOverride: KVStore | null = null;

/** Test hook: force a specific backing store. */
export function __setStoreForTests(store: KVStore | null): void {
  storeOverride = store;
}

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function resolveStore(): Promise<KVStore> {
  if (storeOverride) return storeOverride;
  if (!isNativePlatform()) return localStorageStore;
  try {
    return await preferencesStore();
  } catch {
    return localStorageStore;
  }
}

async function read(key: string): Promise<string | null> {
  try {
    return await (await resolveStore()).get(key);
  } catch {
    return null;
  }
}

async function write(key: string, value: string): Promise<boolean> {
  try {
    await (await resolveStore()).set(key, value);
    return true;
  } catch {
    // Quota exceeded / storage blocked — the game keeps working with the
    // in-memory value, and the UI reports that saving failed.
    return false;
  }
}

async function erase(key: string): Promise<void> {
  try {
    await (await resolveStore()).remove(key);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Mole image
// ---------------------------------------------------------------------------

export type MoleKind = 'default' | 'custom';

export interface MoleSelection {
  kind: MoleKind;
  /** Always a usable URI: the built-in artwork or the player's cropped photo. */
  uri: string;
}

export const DEFAULT_SELECTION: MoleSelection = { kind: 'default', uri: DEFAULT_MOLE_URI };

/** Returns the stored custom photo, or null when the player is on the default mole. */
export async function loadCustomMole(): Promise<string | null> {
  const raw = await read(STORAGE_KEYS.customMole);
  if (!raw) return null;

  if (!isValidImageDataUrl(raw)) {
    // Corrupt/blank/foreign value: drop it so the built-in mole is used again.
    await erase(STORAGE_KEYS.customMole);
    return null;
  }
  return raw;
}

/** The correct mole to draw right now: custom photo if valid, otherwise the built-in art. */
export async function loadMoleSelection(): Promise<MoleSelection> {
  const custom = await loadCustomMole();
  return custom ? { kind: 'custom', uri: custom } : { ...DEFAULT_SELECTION };
}

/** Saves the cropped photo. The built-in mole stays untouched. */
export async function saveCustomMole(dataUrl: string): Promise<MoleSelection | null> {
  if (!isValidImageDataUrl(dataUrl)) return null;
  const ok = await write(STORAGE_KEYS.customMole, dataUrl);
  return ok ? { kind: 'custom', uri: dataUrl } : null;
}

/** Removes the custom photo only — never the built-in artwork. */
export async function resetCustomMole(): Promise<MoleSelection> {
  await erase(STORAGE_KEYS.customMole);
  return { ...DEFAULT_SELECTION };
}

// ---------------------------------------------------------------------------
// Best score
// ---------------------------------------------------------------------------

export async function loadBestScore(): Promise<number> {
  const raw = await read(STORAGE_KEYS.bestScore);
  const value = raw === null ? 0 : Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Persists the best score and returns the (possibly unchanged) record. */
export async function saveBestScore(score: number): Promise<number> {
  const current = await loadBestScore();
  const next = Math.max(current, Math.floor(score));
  if (next !== current) await write(STORAGE_KEYS.bestScore, String(next));
  return next;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

function parseBool(raw: string | null, fallback: boolean): boolean {
  if (raw === null) return fallback;
  return raw !== 'false' && raw !== '0';
}

export async function loadSettings(): Promise<Settings> {
  const [sound, vibration] = await Promise.all([
    read(STORAGE_KEYS.sound),
    read(STORAGE_KEYS.vibration),
  ]);
  return {
    sound: parseBool(sound, DEFAULT_SETTINGS.sound),
    vibration: parseBool(vibration, DEFAULT_SETTINGS.vibration),
  };
}

export async function saveSettings(settings: Settings): Promise<boolean> {
  const [a, b] = await Promise.all([
    write(STORAGE_KEYS.sound, String(settings.sound)),
    write(STORAGE_KEYS.vibration, String(settings.vibration)),
  ]);
  return a && b;
}
