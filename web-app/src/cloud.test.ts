import { describe, expect, it } from "vitest";
import { createSilenceGate } from "./recorder";
import { serverSpeaks, splitForSpeech } from "./speak";

const LOUD = 0.2;
const QUIET = 0.001;

describe("silence gate", () => {
  it("stops after the student goes quiet", () => {
    const gate = createSilenceGate({ waitMs: 6000 });
    expect(gate(QUIET, 500)).toBe("listen");
    expect(gate(LOUD, 1000)).toBe("listen");
    expect(gate(QUIET, 2000)).toBe("listen");
    expect(gate(QUIET, 2600)).toBe("stop");
  });

  it("reports nothing heard after the waiting time", () => {
    const gate = createSilenceGate({ waitMs: 6000 });
    expect(gate(QUIET, 5900)).toBe("listen");
    expect(gate(QUIET, 6000)).toBe("empty");
  });

  it("ends a long answer at the limit", () => {
    const gate = createSilenceGate({ waitMs: 6000 });
    gate(LOUD, 100);
    expect(gate(LOUD, 14_900)).toBe("listen");
    expect(gate(LOUD, 15_000)).toBe("stop");
  });
});

describe("server voices", () => {
  it("uses the voice that matches the language", () => {
    const pack = { tts: "key not set", tts_te: "ready" } as const;
    expect(serverSpeaks(pack, "te")).toBe(true);
    expect(serverSpeaks(pack, "en")).toBe(false);
  });
});

describe("speech chunks", () => {
  it("keeps short text whole", () => {
    expect(splitForSpeech("One. Two.", 200)).toEqual(["One. Two."]);
  });

  it("splits at sentences, then words, never above the limit", () => {
    const chunks = splitForSpeech("Aaa bbb. Ccc ddd eee fff. Ggg.", 12);
    expect(chunks).toEqual(["Aaa bbb.", "Ccc ddd eee", "fff. Ggg."]);
    expect(chunks.every((chunk) => chunk.length <= 12)).toBe(true);
  });

  it("cuts a single oversized word and ignores blank text", () => {
    expect(splitForSpeech("abcdefghij", 4)).toEqual(["abcd"]);
    expect(splitForSpeech("   ", 4)).toEqual([]);
  });
});
