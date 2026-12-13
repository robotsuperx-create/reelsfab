import { describe, expect, it } from "vitest";
import { lastWikiRefusal, wikiFetch, wikiJson } from "./wiki-fetch";

describe("wikiFetch", () => {
  it("backs off on a 429 and returns the answer that follows", async () => {
    let n = 0;
    const fetcher = (async () => (n++ === 0 ? new Response("slow down", { status: 429, headers: { "retry-after": "0" } }) : new Response(JSON.stringify({ ok: 1 }), { status: 200 }))) as unknown as typeof fetch;
    const j = await wikiJson<{ ok: number }>("https://en.wikipedia.org/w/api.php", { fetcher, gapMs: 0 });
    expect(j).toEqual({ ok: 1 });
    expect(n).toBe(2);
  });

  it("gives null (not an empty answer) when Wikimedia keeps refusing, and remembers why", async () => {
    let n = 0;
    const fetcher = (async () => { n++; return new Response("busy", { status: 503, headers: { "retry-after": "0" } }); }) as unknown as typeof fetch;
    const r = await wikiFetch("https://upload.wikimedia.org/x.jpg", { fetcher, gapMs: 0, tries: 3 });
    expect(r).toBeNull();
    expect(n).toBe(3);
    expect(lastWikiRefusal).toBe(503);
  });

  it("does not retry a plain 404 and sends a user agent", async () => {
    let n = 0;
    let ua = "";
    const fetcher = (async (_u: unknown, init?: RequestInit) => { n++; ua = (init?.headers as Record<string, string>)["user-agent"]; return new Response("", { status: 404 }); }) as unknown as typeof fetch;
    const r = await wikiFetch("https://en.wikipedia.org/wiki/Nothing", { fetcher, gapMs: 0, ua: "Test/1.0" });
    expect(r?.status).toBe(404);
    expect(n).toBe(1);
    expect(ua).toBe("Test/1.0");
  });
});
