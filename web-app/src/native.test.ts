import { describe, expect, it, vi } from "vitest";
import { listenNative, type NativeRecognizer } from "./native";

function recognizer(overrides: Partial<NativeRecognizer> = {}): NativeRecognizer {
  return {
    available: vi.fn().mockResolvedValue({ available: true }),
    requestPermissions: vi.fn().mockResolvedValue({ speechRecognition: "granted" }),
    start: vi.fn().mockResolvedValue({ matches: ["  బలం అంటే ఏంటి  "] }),
    stop: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

const options = (signal = new AbortController().signal) =>
  ({ signal, medium: "te", silenceMs: 6000 }) as const;

describe("listenNative", () => {
  it("returns the first match in the chosen language", async () => {
    const fake = recognizer();
    await expect(listenNative(options(), fake)).resolves.toEqual({
      ok: true,
      text: "బలం అంటే ఏంటి",
    });
    expect(fake.start).toHaveBeenCalledWith(
      expect.objectContaining({ language: "te-IN", partialResults: false, popup: false }),
    );
  });

  it("says unsupported when the phone has no recognizer", async () => {
    const fake = recognizer({ available: vi.fn().mockResolvedValue({ available: false }) });
    await expect(listenNative(options(), fake)).resolves.toEqual({
      ok: false,
      reason: "unsupported",
    });
    expect(fake.start).not.toHaveBeenCalled();
  });

  it("says denied when the microphone is refused", async () => {
    const fake = recognizer({
      requestPermissions: vi.fn().mockResolvedValue({ speechRecognition: "denied" }),
    });
    await expect(listenNative(options(), fake)).resolves.toEqual({ ok: false, reason: "denied" });
  });

  it.each([
    ["No match", "no-speech"],
    ["No speech input", "no-speech"],
    ["Missing permission", "denied"],
    ["Network timeout", "network"],
    ["Didn't understand, please try again. Error code: 12", "unsupported"],
    ["RecognitionService busy", "network"],
  ])("maps the Android error %s", async (message, reason) => {
    const fake = recognizer({ start: vi.fn().mockRejectedValue(new Error(message)) });
    await expect(listenNative(options(), fake)).resolves.toEqual({ ok: false, reason });
  });

  it("treats an empty result as silence", async () => {
    const fake = recognizer({ start: vi.fn().mockResolvedValue({ matches: [] }) });
    await expect(listenNative(options(), fake)).resolves.toEqual({
      ok: false,
      reason: "no-speech",
    });
  });

  it("stops the recognizer when the student does something else", async () => {
    const controller = new AbortController();
    const fake = recognizer({ start: vi.fn(() => new Promise<never>(() => {})) });
    const heard = listenNative(options(controller.signal), fake);
    await vi.waitFor(() => expect(fake.start).toHaveBeenCalled());
    controller.abort();
    await expect(heard).resolves.toEqual({ ok: false, reason: "aborted" });
    expect(fake.stop).toHaveBeenCalled();
  });
});
