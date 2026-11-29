/** Where the API lives, and waiting for it to wake. */
import { ApiError } from "./api";

export function joinUrl(base: string, path: string): string {
  return `${base.trim().replace(/\/+$/, "")}${path}`;
}

/** Empty when this server also serves the page (Docker). Set VITE_API_BASE on Vercel and mobile. */
export const apiUrl = (path: string) => joinUrl(import.meta.env.VITE_API_BASE ?? "", path);

type Options = {
  signal: AbortSignal;
  onWaking: () => void;
  limitMs?: number;
  pauseMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A free server sleeps when idle and takes about a minute to wake, so the first call retries. */
export async function untilAwake<T>(attempt: () => Promise<T>, options: Options): Promise<T> {
  const { signal, onWaking, limitMs = 90_000, pauseMs = 3000 } = options;
  const { now = Date.now, sleep = wait } = options;
  const started = now();
  for (;;) {
    try {
      return await attempt();
    } catch (error) {
      const refused = error instanceof ApiError && error.status < 500;
      if (signal.aborted || refused || now() - started >= limitMs) throw error;
      onWaking();
      await sleep(pauseMs);
      if (signal.aborted) throw error;
    }
  }
}
