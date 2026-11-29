export const STORAGE_KEY = "vaani.progress.v1";
const INTERVALS = [1, 3, 7];

type Entry = { stage: number; due: number };
type Progress = Record<string, Entry>;
type Store = Pick<Storage, "getItem" | "setItem">;

const defaultStore: Store = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};

/** Days since 1970 in the student's local time. */
export function today(now = new Date()): number {
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
}

function isEntry(value: unknown): value is Entry {
  const entry = value as Entry | null;
  return !!entry && Number.isInteger(entry.stage) && Number.isInteger(entry.due);
}

function load(store: Store): Progress {
  try {
    const parsed: unknown = JSON.parse(store.getItem(STORAGE_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, value]) => isEntry(value)));
  } catch {
    return {}; // storage blocked or corrupt: revision starts fresh
  }
}

export function record(cardId: string, correct: boolean, day: number, store: Store = defaultStore): void {
  const progress = load(store);
  const entry = progress[cardId];
  if (!correct) {
    progress[cardId] = { stage: 0, due: day + INTERVALS[0]! };
  } else if (entry && day >= entry.due) {
    const stage = entry.stage + 1;
    const wait = INTERVALS[stage];
    if (wait === undefined) delete progress[cardId];
    else progress[cardId] = { stage, due: day + wait };
  } else {
    return;
  }
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage full or blocked. The lesson still works.
  }
}

export function due(day: number, store: Store = defaultStore): string[] {
  return Object.entries(load(store))
    .filter(([, entry]) => entry.due <= day)
    .map(([cardId]) => cardId);
}
