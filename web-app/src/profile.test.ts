import { describe, expect, it } from "vitest";
import { loadProfile, PROFILE_KEY, saveProfile, type Profile } from "./profile";

function fakeStorage(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [[PROFILE_KEY, initial]]);
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

const profile: Profile = { class_level: 10, board: "ts", medium: "en" };

describe("profile", () => {
  it("is empty on the first visit", () => {
    expect(loadProfile(fakeStorage())).toBeNull();
  });

  it("is remembered", () => {
    const store = fakeStorage();
    saveProfile(profile, store);
    expect(loadProfile(store)).toEqual(profile);
  });

  it.each([
    "junk",
    "null",
    '{"class_level":8,"board":"ap","medium":"te"}',
    '{"class_level":9,"board":"x","medium":"te"}',
    '{"class_level":9,"board":"ap"}',
  ])("asks again when storage holds %s", (raw) => {
    expect(loadProfile(fakeStorage(raw))).toBeNull();
  });

  it("drops fields it does not know", () => {
    const raw = JSON.stringify({ ...profile, name: "someone" });
    expect(loadProfile(fakeStorage(raw))).toEqual(profile);
  });

  it("survives storage that throws", () => {
    const broken = {
      getItem: (): string | null => {
        throw new Error("blocked");
      },
      setItem: (): void => {
        throw new Error("blocked");
      },
    };
    expect(loadProfile(broken)).toBeNull();
    expect(() => saveProfile(profile, broken)).not.toThrow();
  });
});
