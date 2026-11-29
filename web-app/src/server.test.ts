import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./api";
import { joinUrl, untilAwake } from "./server";

describe("joinUrl", () => {
  it("keeps paths relative when no server address is set", () => {
    expect(joinUrl("", "/api/pack")).toBe("/api/pack");
  });

  it("joins a server address with or without a trailing slash", () => {
    expect(joinUrl("https://x.onrender.com/", "/api/pack")).toBe("https://x.onrender.com/api/pack");
    expect(joinUrl(" https://x.onrender.com ", "/audio/a.mp3")).toBe(
      "https://x.onrender.com/audio/a.mp3",
    );
  });
});

describe("untilAwake", () => {
  const clock = () => {
    let at = 0;
    return {
      now: () => at,
      sleep: (ms: number) => {
        at += ms;
        return Promise.resolve();
      },
    };
  };
  const signal = new AbortController().signal;

  it("retries while the server wakes and reports it", async () => {
    const onWaking = vi.fn();
    const attempt = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("failed to fetch"))
      .mockRejectedValueOnce(new ApiError(503, ""))
      .mockResolvedValue("pack");
    await expect(untilAwake(attempt, { signal, onWaking, ...clock() })).resolves.toBe("pack");
    expect(attempt).toHaveBeenCalledTimes(3);
    expect(onWaking).toHaveBeenCalled();
  });

  it("gives up after the limit", async () => {
    const attempt = vi.fn().mockRejectedValue(new TypeError("down"));
    const options = { signal, onWaking: () => {}, limitMs: 9000, pauseMs: 3000, ...clock() };
    await expect(untilAwake(attempt, options)).rejects.toThrow("down");
    expect(attempt).toHaveBeenCalledTimes(4);
  });

  it("does not retry an answer the server gave on purpose", async () => {
    const attempt = vi.fn().mockRejectedValue(new ApiError(404, "nope"));
    await expect(untilAwake(attempt, { signal, onWaking: () => {}, ...clock() })).rejects.toThrow();
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("stops when the page is closed", async () => {
    const controller = new AbortController();
    controller.abort();
    const attempt = vi.fn().mockRejectedValue(new TypeError("aborted"));
    const options = { signal: controller.signal, onWaking: () => {}, ...clock() };
    await expect(untilAwake(attempt, options)).rejects.toThrow();
    expect(attempt).toHaveBeenCalledTimes(1);
  });
});
