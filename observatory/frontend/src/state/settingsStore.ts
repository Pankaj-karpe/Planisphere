import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const THEMES = ['space', 'night'] as const;
export const QUALITIES = ['auto', 'low', 'medium', 'high'] as const;
export const MOTIONS = ['system', 'reduce', 'full'] as const;
export const CLOCKS = ['24h', '12h'] as const;

export interface SettingsValues {
  theme: (typeof THEMES)[number];
  quality: (typeof QUALITIES)[number];
  motion: (typeof MOTIONS)[number];
  clock: (typeof CLOCKS)[number];
}

export const DEFAULT_SETTINGS: SettingsValues = {
  theme: 'space',
  quality: 'auto',
  motion: 'system',
  clock: '24h',
};

/** Accept a value only if it is on the allowed list, otherwise use the fallback. */
function oneOf<T extends readonly string[]>(list: T, value: unknown, fallback: T[number]): T[number] {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
    ? (value as T[number])
    : fallback;
}

/**
 * localStorage can be edited by anyone (or by a browser extension), so we never
 * trust it: every field is checked against the allowed list when loading.
 */
export function sanitizeSettings(raw: unknown): SettingsValues {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    theme: oneOf(THEMES, r.theme, DEFAULT_SETTINGS.theme),
    quality: oneOf(QUALITIES, r.quality, DEFAULT_SETTINGS.quality),
    motion: oneOf(MOTIONS, r.motion, DEFAULT_SETTINGS.motion),
    clock: oneOf(CLOCKS, r.clock, DEFAULT_SETTINGS.clock),
  };
}

interface SettingsState extends SettingsValues {
  setTheme: (value: SettingsValues['theme']) => void;
  setQuality: (value: SettingsValues['quality']) => void;
  setMotion: (value: SettingsValues['motion']) => void;
  setClock: (value: SettingsValues['clock']) => void;
  toggleNight: () => void;
  reset: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      // The setters re-check their input too, so a bug elsewhere can't store junk.
      setTheme: (value) => set({ theme: oneOf(THEMES, value, DEFAULT_SETTINGS.theme) }),
      setQuality: (value) => set({ quality: oneOf(QUALITIES, value, DEFAULT_SETTINGS.quality) }),
      setMotion: (value) => set({ motion: oneOf(MOTIONS, value, DEFAULT_SETTINGS.motion) }),
      setClock: (value) => set({ clock: oneOf(CLOCKS, value, DEFAULT_SETTINGS.clock) }),
      toggleNight: () => set({ theme: get().theme === 'night' ? 'space' : 'night' }),
      reset: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      // public/theme-init.js reads this exact key. Change both together.
      name: 'observatory:settings',
      version: 1,
      partialize: (s) => ({ theme: s.theme, quality: s.quality, motion: s.motion, clock: s.clock }),
      merge: (persisted, current) => ({ ...current, ...sanitizeSettings(persisted) }),
    },
  ),
);