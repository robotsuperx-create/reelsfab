import { describe, expect, it } from "vitest";
import { buildDossier, checkTitles, dossierBrief } from "./cinema/dossier";

// A tiny Wikipedia: one title redirects, one has a photo, one has none, one does not exist.
const wiki = (async (url: string) => {
  const titles = decodeURIComponent(new URL(url).searchParams.get("titles") ?? "").split("|");
  const redirects = titles.includes("DB Cooper") ? [{ from: "DB Cooper", to: "D. B. Cooper" }] : [];
  const pages = [
    { title: "D. B. Cooper", thumbnail: { source: "x" } },
    { title: "Northwest Orient Airlines Flight 305" },
    { title: "Made Up Case", missing: true },
  ];
  return new Response(JSON.stringify({ query: { redirects, pages } }), { status: 200, headers: { "content-type": "application/json" } });
}) as unknown as typeof fetch;

describe("photo dossier", () => {
  it("keeps only titles that exist, under their real title, and knows which have a free picture", async () => {
    const m = await checkTitles(["DB Cooper", "Northwest Orient Airlines Flight 305", "Made Up Case"], wiki);
    expect(m.get("DB Cooper")).toEqual({ title: "D. B. Cooper", photo: true });
    expect(m.get("Northwest Orient Airlines Flight 305")).toEqual({ title: "Northwest Orient Airlines Flight 305", photo: false });
    expect(m.has("Made Up Case")).toBe(false);
  });

  it("builds the dossier from the writer's list and hands the writer verified titles and the timeline", async () => {
    const ask = async () => JSON.stringify({
      items: [
        { title: "DB Cooper", kind: "person", role: "the hijacker, never identified" },
        { title: "Northwest Orient Airlines Flight 305", kind: "event", role: "the hijacked flight" },
        { title: "Made Up Case", kind: "event", role: "invented" },
      ],
      timeline: [{ date: "24 Nov 1971", moment: "A man buys a ticket to Seattle as Dan Cooper.", title: "DB Cooper" }],
    });
    const d = await buildDossier("D. B. Cooper", ask, { fetcher: wiki });
    expect(d.items.map(i => [i.title, i.photo])).toEqual([["D. B. Cooper", true], ["Northwest Orient Airlines Flight 305", false]]);
    expect(d.dropped).toEqual(["Made Up Case"]);
    expect(d.timeline[0].title).toBe("D. B. Cooper");
    const brief = dossierBrief(d);
    expect(brief).toContain("- D. B. Cooper [photo] — the hijacker, never identified");
    expect(brief).toContain("[no photo: plain card]");
    expect(brief).toContain("- 24 Nov 1971: A man buys a ticket to Seattle as Dan Cooper. [D. B. Cooper]");
    expect(brief).not.toContain("Made Up Case");
  });
});
