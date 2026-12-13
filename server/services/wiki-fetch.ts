/**
 * One polite door to Wikipedia and Wikimedia Commons for the whole studio. Wikimedia asks bots to go one request at a
 * time and to back off on 429/503; a long episode asks for hundreds of pictures in a row, and without this pause the
 * answers came back refused and the shots were dropped in silence (Part 2 v3, 13 Dec 2026: Mubarak, Assad, Ben Ali…
 * all have free pictures, yet the episode logged "no free picture" for each).
 */
const DEFAULT_UA = "ReellllLocaL/1.0 (https://github.com/robotsuperx-create/reelsfab; studio)";

let lastCall = 0;
/** The status of the last refusal (429/403/5xx) seen, for a clear note when a lookup ends empty. */
export let lastWikiRefusal = 0;

export type WikiFetchOptions = { ua?: string; accept?: string; fetcher?: typeof fetch; gapMs?: number; tries?: number; timeoutMs?: number };

/** A GET with pacing and retries; null when Wikimedia still refuses after the retries (or the network is down). */
export async function wikiFetch(url: string | URL, opts: WikiFetchOptions = {}): Promise<Response | null> {
  const f = opts.fetcher ?? fetch;
  const gap = opts.gapMs ?? 250;
  const tries = opts.tries ?? 4;
  const headers: Record<string, string> = { "user-agent": opts.ua ?? DEFAULT_UA, "api-user-agent": opts.ua ?? DEFAULT_UA };
  if (opts.accept) headers.accept = opts.accept;
  for (let attempt = 0; attempt < tries; attempt++) {
    const wait = lastCall + gap - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastCall = Date.now();
    try {
      const r = await f(url, { headers, signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000) });
      if (r.status === 429 || r.status >= 500) {
        lastWikiRefusal = r.status;
        const said = r.headers.get("retry-after");
        const after = Math.min(30, said !== null && /^\d+$/.test(said.trim()) ? Number(said) : [2, 5, 10, 20][attempt] ?? 20);
        if (attempt < tries - 1) await new Promise(res => setTimeout(res, after * 1000));
        continue;
      }
      if (r.status === 403) lastWikiRefusal = 403;
      return r;
    } catch {
      if (attempt < tries - 1) await new Promise(res => setTimeout(res, ([1, 3, 6, 10][attempt] ?? 10) * 1000));
    }
  }
  return null;
}

/** JSON of a Wikimedia API call, or null (refused, missing or not JSON). */
export async function wikiJson<T = Record<string, unknown>>(url: string | URL, opts: WikiFetchOptions = {}): Promise<T | null> {
  const r = await wikiFetch(url, { accept: "application/json", ...opts });
  if (!r?.ok) return null;
  try {
    return (await r.json()) as T;
  } catch {
    return null;
  }
}
