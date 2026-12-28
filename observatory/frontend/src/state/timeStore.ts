import { create } from 'zustand';

// The backend only supports 2000-2049 (that is what the NASA file covers).
export const MIN_TIME_MS = Date.UTC(2000, 0, 1);
export const MAX_TIME_MS = Date.UTC(2049, 11, 31, 23, 59, 59);

const clamp = (ms: number) => Math.min(MAX_TIME_MS, Math.max(MIN_TIME_MS, ms));

interface TimeState {
  /** null = "live" (the real current time). Otherwise a time the user chose, in ms. */
  customMs: number | null;
  setCustom: (ms: number) => void;
  shiftMinutes: (minutes: number) => void;
  goLive: () => void;
}

// One shared "sky time": the timeline, the 3D dome and the chat all read it,
// so scrubbing the time slider moves everything together. Not saved on reload.
export const useTimeStore = create<TimeState>()((set, get) => ({
  customMs: null,
  setCustom: (ms) => {
    if (Number.isFinite(ms)) set({ customMs: clamp(ms) });
  },
  shiftMinutes: (minutes) => {
    if (!Number.isFinite(minutes)) return;
    set({ customMs: clamp((get().customMs ?? Date.now()) + minutes * 60_000) });
  },
  goLive: () => set({ customMs: null }),
}));