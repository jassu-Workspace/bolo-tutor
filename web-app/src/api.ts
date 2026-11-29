import type { Profile } from "./profile";
import { apiUrl } from "./server";
import type { AskResult, CardRef, CardView, LineView, Verdict } from "./tutor";

export type Pack = {
  chapter: string;
  phrases: Record<string, LineView>;
  cards: CardRef[];
  ai: "ready" | "key not set";
  stt: "ready" | "key not set";
  tts: "ready" | "key not set";
  tts_te: "ready" | "unavailable";
};
export type GeneratedQuiz = {
  quiz_id: string;
  questions: { question: string; options: string[] }[];
};
export type QuizAnswer = {
  verdict: "correct" | "wrong" | "unclear";
  chosen: number | null;
  answer: number | null;
  why: string | null;
};

/** A failed request, with the HTTP status and the server's short reason. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(`Request failed: ${status}`);
  }
}

const TIMEOUT_MS = 8000;
// The server may call the model twice, 15 seconds each.
const MODEL_TIMEOUT_MS = 35_000;

async function request<T>(
  path: string,
  signal: AbortSignal,
  body?: object,
  timeout = TIMEOUT_MS,
): Promise<T> {
  const response = await fetch(apiUrl(path), {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
  });
  if (!response.ok) {
    const reply = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    const detail = typeof reply?.detail === "string" ? reply.detail : "";
    throw new ApiError(response.status, detail);
  }
  return (await response.json()) as T;
}

async function raw(path: string, signal: AbortSignal, type: string, body: Blob | string) {
  const response = await fetch(apiUrl(path), {
    method: "POST",
    headers: { "Content-Type": type },
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(MODEL_TIMEOUT_MS)]),
  });
  if (!response.ok) throw new ApiError(response.status, "");
  return response;
}

export const api = {
  transcribe: async (audio: Blob, lang: Profile["medium"], signal: AbortSignal) => {
    const path = `/api/transcribe?lang=${lang}`;
    const response = await raw(path, signal, audio.type || "audio/webm", audio);
    return ((await response.json()) as { text: string }).text;
  },
  speak: async (text: string, lang: Profile["medium"], signal: AbortSignal) => {
    const body = JSON.stringify({ text, lang });
    return (await raw("/api/speak", signal, "application/json", body)).blob();
  },
  pack: (signal: AbortSignal) => request<Pack>("/api/pack", signal),
  card: (id: string, signal: AbortSignal) =>
    request<CardView>(`/api/cards/${encodeURIComponent(id)}`, signal),
  ask: (transcript: string, profile: Profile, signal: AbortSignal) =>
    request<AskResult>("/api/ask", signal, { transcript, profile }, MODEL_TIMEOUT_MS),
  quiz: (body: { subject: string; topic: string; count: number; profile: Profile }, signal: AbortSignal) =>
    request<GeneratedQuiz>("/api/quiz", signal, body, MODEL_TIMEOUT_MS),
  quizAnswer: (
    body: { quiz_id: string; index: number } & ({ transcript: string } | { choice: number }),
    signal: AbortSignal,
  ) => request<QuizAnswer>("/api/quiz/answer", signal, body),
  check: (cardId: string, transcript: string, attempt: 1 | 2, signal: AbortSignal) =>
    request<{ verdict: Verdict }>("/api/check", signal, { card_id: cardId, transcript, attempt }),
};
