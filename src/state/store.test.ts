import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SELECTION,
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  loadBestScore,
  loadMoleSelection,
  loadSettings,
  resetCustomMole,
  saveBestScore,
  saveCustomMole,
  saveSettings,
} from './store';
import { DEFAULT_MOLE_URI } from '../game/defaultMole';

const PHOTO_A = `data:image/jpeg;base64,${'A'.repeat(120)}`;
const PHOTO_B = `data:image/webp;base64,${'B'.repeat(120)}`;

beforeEach(() => {
  window.localStorage.clear();
});

describe('default mole', () => {
  it('is always available as built-in artwork, never a blank image', () => {
    expect(DEFAULT_MOLE_URI.startsWith('data:image/svg+xml')).toBe(true);
    expect(DEFAULT_MOLE_URI.length).toBeGreaterThan(500);
    expect(DEFAULT_SELECTION.kind).toBe('default');
    expect(DEFAULT_SELECTION.uri).toBe(DEFAULT_MOLE_URI);
  });

  it('is what a fresh install starts with', async () => {
    const selection = await loadMoleSelection();
    expect(selection.kind).toBe('default');
    expect(selection.uri).toBe(DEFAULT_MOLE_URI);
    expect(await loadBestScore()).toBe(0);
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe('custom photo lifecycle', () => {
  it('saves, persists and reloads a chosen photo', async () => {
    const saved = await saveCustomMole(PHOTO_A);
    expect(saved).toEqual({ kind: 'custom', uri: PHOTO_A });

    const reloaded = await loadMoleSelection();
    expect(reloaded.kind).toBe('custom');
    expect(reloaded.uri).toBe(PHOTO_A);
  });

  it('replaces the photo when a new one is chosen', async () => {
    await saveCustomMole(PHOTO_A);
    await saveCustomMole(PHOTO_B);
    expect((await loadMoleSelection()).uri).toBe(PHOTO_B);
  });

  it('restores the built-in mole after a reset and keeps it after a reload', async () => {
    await saveCustomMole(PHOTO_A);
    const afterReset = await resetCustomMole();

    expect(afterReset.kind).toBe('default');
    expect(afterReset.uri).toBe(DEFAULT_MOLE_URI);
    expect(window.localStorage.getItem(STORAGE_KEYS.customMole)).toBeNull();

    const reloaded = await loadMoleSelection();
    expect(reloaded.kind).toBe('default');
    expect(reloaded.uri).toBe(DEFAULT_MOLE_URI);
    expect(reloaded.uri).not.toBe(PHOTO_A);
  });

  it('survives repeated change/reset cycles without damaging the built-in mole', async () => {
    for (let i = 0; i < 4; i += 1) {
      await saveCustomMole(PHOTO_A);
      expect((await loadMoleSelection()).uri).toBe(PHOTO_A);
      await resetCustomMole();
      expect((await loadMoleSelection()).uri).toBe(DEFAULT_MOLE_URI);
    }
    expect(DEFAULT_MOLE_URI.startsWith('data:image/svg+xml')).toBe(true);
  });

  it('never falls back to a blank or broken image', async () => {
    // Simulate a corrupted / truncated stored value.
    window.localStorage.setItem(STORAGE_KEYS.customMole, 'data:image/jpeg;base64,x');
    const selection = await loadMoleSelection();
    expect(selection.uri).toBe(DEFAULT_MOLE_URI);
    // The bad value is purged so the next launch is clean too.
    expect(window.localStorage.getItem(STORAGE_KEYS.customMole)).toBeNull();
  });

  it('refuses to store values that are not usable images', async () => {
    expect(await saveCustomMole('')).toBeNull();
    expect(await saveCustomMole('not-an-image')).toBeNull();
    expect(await saveCustomMole(`data:text/plain;base64,${'A'.repeat(120)}`)).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEYS.customMole)).toBeNull();
    // The mole therefore stays on the built-in artwork.
    expect((await loadMoleSelection()).uri).toBe(DEFAULT_MOLE_URI);
  });
});

describe('best score', () => {
  it('records and reloads the best score', async () => {
    expect(await saveBestScore(120)).toBe(120);
    expect(await loadBestScore()).toBe(120);
  });

  it('never goes down', async () => {
    await saveBestScore(200);
    expect(await saveBestScore(50)).toBe(200);
    expect(await loadBestScore()).toBe(200);
    expect(await saveBestScore(260)).toBe(260);
  });

  it('ignores junk in storage', async () => {
    window.localStorage.setItem(STORAGE_KEYS.bestScore, 'banana');
    expect(await loadBestScore()).toBe(0);
  });
});

describe('settings', () => {
  it('round-trips both toggles', async () => {
    expect(await saveSettings({ sound: false, vibration: false })).toBe(true);
    expect(await loadSettings()).toEqual({ sound: false, vibration: false });

    await saveSettings({ sound: true, vibration: false });
    expect(await loadSettings()).toEqual({ sound: true, vibration: false });
  });

  it('falls back to defaults for unreadable values', async () => {
    window.localStorage.setItem(STORAGE_KEYS.sound, '');
    window.localStorage.setItem(STORAGE_KEYS.vibration, '');
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps the best score and the mole photo independent of settings', async () => {
    await saveCustomMole(PHOTO_A);
    await saveBestScore(300);
    await saveSettings({ sound: false, vibration: true });

    expect((await loadMoleSelection()).uri).toBe(PHOTO_A);
    expect(await loadBestScore()).toBe(300);
    expect((await loadSettings()).sound).toBe(false);
  });
});
