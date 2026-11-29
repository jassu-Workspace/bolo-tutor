import { describe, expect, it } from "vitest";
import { due, record, STORAGE_KEY } from "./progress";

function fakeStorage(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("revision", () => {
  it("brings a wrong answer back the next day", () => {
    const store = fakeStorage();
    record("inertia", false, 0, store);
    expect(due(0, store)).toEqual([]);
    expect(due(1, store)).toEqual(["inertia"]);
  });

  it("moves through 1, 3 and 7 days, then drops the card", () => {
    const store = fakeStorage();
    record("inertia", false, 0, store);
    record("inertia", true, 1, store);
    expect(due(3, store)).toEqual([]);
    expect(due(4, store)).toEqual(["inertia"]);
    record("inertia", true, 4, store);
    expect(due(10, store)).toEqual([]);
    expect(due(11, store)).toEqual(["inertia"]);
    record("inertia", true, 11, store);
    expect(due(100, store)).toEqual([]);
  });

  it("does not advance a card answered before it is due", () => {
    const store = fakeStorage();
    record("inertia", false, 0, store);
    record("inertia", true, 0, store);
    expect(due(1, store)).toEqual(["inertia"]);
  });

  it("ignores a correct answer for a card never missed", () => {
    const store = fakeStorage();
    record("force", true, 0, store);
    expect(due(100, store)).toEqual([]);
  });

  it.each(["not json", "null", "[1,2]", '{"x":{"stage":"a","due":"b"}}'])(
    "survives corrupt storage: %s",
    (raw) => {
      expect(due(100, fakeStorage(raw))).toEqual([]);
    },
  );

  it("survives storage that throws", () => {
    const broken = {
      getItem: (): string | null => {
        throw new Error("blocked");
      },
      setItem: (): void => {
        throw new Error("full");
      },
    };
    expect(() => record("force", false, 0, broken)).not.toThrow();
    expect(due(1, broken)).toEqual([]);
  });
});
