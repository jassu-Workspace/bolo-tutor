import type { AskResult, CardRef, CardView, LineView, Verdict } from "./tutor";

export type Pack = { chapter: string; phrases: Record<string, LineView>; cards: CardRef[] };

const TIMEOUT_MS = 8000;

async function request<T>(path: string, signal: AbortSignal, body?: object): Promise<T> {
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
  });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return (await response.json()) as T;
}

export const api = {
  pack: (signal: AbortSignal) => request<Pack>("/api/pack", signal),
  card: (id: string, signal: AbortSignal) =>
    request<CardView>(`/api/cards/${encodeURIComponent(id)}`, signal),
  ask: (transcript: string, signal: AbortSignal) =>
    request<AskResult>("/api/ask", signal, { transcript }),
  check: (cardId: string, transcript: string, attempt: 1 | 2, signal: AbortSignal) =>
    request<{ verdict: Verdict }>("/api/check", signal, { card_id: cardId, transcript, attempt }),
};
