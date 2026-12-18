import { useSyncExternalStore } from "react";

/**
 * A tiny shared list that outlives the Upload page, so bills keep being read (and the list stays)
 * while the user moves around the app.
 */
export function createListStore<T>() {
  let state: T[] = [];
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(update: (current: T[]) => T[]) {
      state = update(state);
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export type ListStore<T> = ReturnType<typeof createListStore<T>>;

const EMPTY: never[] = [];
export function useListStore<T>(store: ListStore<T>): T[] {
  return useSyncExternalStore(store.subscribe, store.get, () => EMPTY as T[]);
}

/** Runs at most `limit` jobs at once; the rest wait their turn in order. */
export function createLimiter(limit: number) {
  const waiting: (() => Promise<void>)[] = [];
  let running = 0;
  function pump() {
    while (running < limit && waiting.length) {
      const job = waiting.shift()!;
      running += 1;
      void job().catch(() => undefined).finally(() => { running -= 1; pump(); });
    }
  }
  return {
    add(job: () => Promise<void>) { waiting.push(job); pump(); },
    get busy() { return running + waiting.length; },
  };
}

/** What the header shows while bills are being read in the background. */
export type UploadProgress = { working: number; total: number };
const progressListeners = new Set<() => void>();
let progress: UploadProgress = { working: 0, total: 0 };
export function setUploadProgress(next: UploadProgress) {
  if (next.working === progress.working && next.total === progress.total) return;
  progress = next;
  progressListeners.forEach((l) => l());
}
const NONE: UploadProgress = { working: 0, total: 0 };
export function useUploadProgress(): UploadProgress {
  return useSyncExternalStore(
    (l) => { progressListeners.add(l); return () => { progressListeners.delete(l); }; },
    () => progress,
    () => NONE,
  );
}
