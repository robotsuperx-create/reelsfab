/**
 * The photo dossier of a story (owner, 13 Dec 2026: "before any video about a crime, gather a file of its pictures and
 * of the moments of the events in exhaustive detail"). Before the writing, the writer lists the story's people,
 * places, events, organisations and documents by their exact English Wikipedia titles, with a detailed timeline of
 * its moments; each title is then checked on Wikipedia (it exists, under which title, and whether it has a free lead
 * picture). The writer then writes the episode from the verified dossier: every titled photo it asks for exists.
 */
import { wikiFetch } from "../wiki-fetch";

const WIKI_UA = "ReellllLocaL-studio/1.0 (https://github.com/robotsuperx-create/reelsfab; dossier)";

export type DossierItem = { title: string; kind: "person" | "place" | "event" | "organisation" | "document" | "object"; role: string; photo: boolean };
export type Dossier = { topic: string; items: DossierItem[]; timeline: { date: string; moment: string; title?: string }[]; dropped: string[] };
type Ask = (system: string, prompt: string, what: string) => Promise<string>;

function jsonOf<T>(raw: string): T {
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("the dossier answer was not JSON");
  return JSON.parse(raw.slice(a, b + 1)) as T;
}

/** Checks titles on Wikipedia, 50 at a time: the title it really lives under, and whether it has a free lead picture. */
export async function checkTitles(titles: string[], fetcher: typeof fetch = fetch) {
  const out = new Map<string, { title: string; photo: boolean }>();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const url = `https://en.wikipedia.org/w/api.php?action=query&prop=pageimages&piprop=thumbnail&pithumbsize=300&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(batch.join("|"))}`;
    const r = await wikiFetch(url, { ua: WIKI_UA, accept: "application/json", fetcher });
    if (!r?.ok) continue;
    const j = (await r.json()) as { query?: { normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[]; pages?: { title: string; missing?: boolean; thumbnail?: unknown }[] } };
    const step = (m: { from: string; to: string }[] | undefined, t: string) => m?.find(x => x.from === t)?.to ?? t;
    for (const asked of batch) {
      const final = step(j.query?.redirects, step(j.query?.normalized, asked));
      const page = j.query?.pages?.find(p => p.title === final);
      if (page && !page.missing) out.set(asked, { title: page.title, photo: Boolean(page.thumbnail) });
    }
  }
  return out;
}

export async function buildDossier(topic: string, ask: Ask, opts: { lang?: "ar" | "en"; fetcher?: typeof fetch; log?: (s: string) => Promise<void> } = {}): Promise<Dossier> {
  const raw = await ask("You are a documentary researcher. Answer with JSON only.", `Build the research dossier for a 20-minute documentary episode on:
"""${topic}"""
1. "items": up to 45 entries — every real person (victims with dignity, investigators, suspects, witnesses in the public record, founders, officials), place, event, organisation, document and object the story turns on, each by its EXACT English Wikipedia article title (only titles you are confident exist), with "kind" (person|place|event|organisation|document|object) and "role" (≤ 12 words: who or what it is in this story).
2. "timeline": 25–60 moments of the story in order, in exhaustive detail — "date" (as precise as the record allows), "moment" (one factual sentence: who did what, where), and "title" when one of the items shows it.
Only facts from the public record; no rumours, no invented details, no private people who are not in the record.
JSON: {"items":[{"title":"…","kind":"…","role":"…"}],"timeline":[{"date":"…","moment":"…","title":"…"}]}`, "ملف الصور واللحظات");
  const draft = jsonOf<{ items?: { title?: string; kind?: string; role?: string }[]; timeline?: { date?: string; moment?: string; title?: string }[] }>(raw);
  const asked = [...new Set((draft.items ?? []).map(x => String(x.title ?? "").trim()).filter(Boolean))].slice(0, 60);
  const found = await checkTitles(asked, opts.fetcher);
  const kinds = new Set(["person", "place", "event", "organisation", "document", "object"]);
  const items: DossierItem[] = [];
  const dropped: string[] = [];
  for (const x of draft.items ?? []) {
    const t = String(x.title ?? "").trim();
    const hit = found.get(t);
    if (!hit) { if (t) dropped.push(t); continue; }
    if (items.some(i => i.title === hit.title)) continue;
    items.push({ title: hit.title, kind: (kinds.has(String(x.kind)) ? x.kind : "object") as DossierItem["kind"], role: String(x.role ?? "").slice(0, 120), photo: hit.photo });
  }
  const titles = new Set(items.map(i => i.title));
  const timeline = (draft.timeline ?? []).filter(m => m.moment).slice(0, 80).map(m => {
    const t = m.title ? found.get(String(m.title).trim())?.title : undefined;
    return { date: String(m.date ?? "").slice(0, 40), moment: String(m.moment).slice(0, 300), ...(t && titles.has(t) ? { title: t } : {}) };
  });
  await opts.log?.(`✓ ملف الصور: ${items.length} عنوانًا موثّقًا (${items.filter(i => i.photo).length} بصورة حرّة)، ${timeline.length} لحظة${dropped.length ? `، وأُسقط ${dropped.length} عنوانًا غير موجود` : ""}`);
  return { topic, items, timeline, dropped };
}

/** The dossier as the writer reads it, appended to the brief. */
export function dossierBrief(d: Dossier) {
  const by = (k: DossierItem["kind"]) => d.items.filter(i => i.kind === k);
  const list = (xs: DossierItem[]) => xs.map(i => `- ${i.title}${i.photo ? " [photo]" : " [no photo: plain card]"} — ${i.role}`).join("\n");
  const sections = (["person", "place", "event", "organisation", "document", "object"] as const).filter(k => by(k).length).map(k => `${k.toUpperCase()}S\n${list(by(k))}`);
  return `THE STORY'S PHOTO DOSSIER (verified on Wikipedia — use these exact titles in "wiki"; [photo] titles have a free lead picture, the others go on the board as plain cards with a caption):
${sections.join("\n")}

TIMELINE OF MOMENTS (the order of events; tell them in this detail, with these dates):
${d.timeline.map(m => `- ${m.date}: ${m.moment}${m.title ? ` [${m.title}]` : ""}`).join("\n")}`;
}
