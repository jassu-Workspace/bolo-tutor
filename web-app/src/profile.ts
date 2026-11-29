export const PROFILE_KEY = "vaani.profile.v1";

export const CLASSES = [
  { value: 9, label: "Class 9" },
  { value: 10, label: "Class 10" },
] as const;
export const BOARDS = [
  { value: "ap", label: "Andhra Pradesh (SSC)" },
  { value: "ts", label: "Telangana (SSC)" },
  { value: "cbse", label: "CBSE" },
  { value: "other", label: "Other board" },
] as const;
export const MEDIUMS = [
  { value: "te", label: "తెలుగు · Telugu" },
  { value: "en", label: "English" },
] as const;

export type Profile = {
  class_level: (typeof CLASSES)[number]["value"];
  board: (typeof BOARDS)[number]["value"];
  medium: (typeof MEDIUMS)[number]["value"];
};

type Store = Pick<Storage, "getItem" | "setItem">;

const defaultStore: Store = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};

const known = <T>(options: readonly { value: T }[], value: unknown): value is T =>
  options.some((option) => option.value === value);

export function loadProfile(store: Store = defaultStore): Profile | null {
  try {
    const raw = JSON.parse(store.getItem(PROFILE_KEY) ?? "null") as Record<string, unknown> | null;
    const { class_level, board, medium } = raw ?? {};
    if (!known(CLASSES, class_level) || !known(BOARDS, board) || !known(MEDIUMS, medium)) {
      return null;
    }
    return { class_level, board, medium };
  } catch {
    return null; // blocked or corrupt storage: ask again
  }
}

export function saveProfile(profile: Profile, store: Store = defaultStore): void {
  try {
    store.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Blocked storage: the profile lasts until the page closes.
  }
}
