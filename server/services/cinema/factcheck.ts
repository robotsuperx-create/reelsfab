/**
 * Fact gate: before a word is voiced, every checkable claim of the script (numbers, dates, names, records, quiz
 * answers) is checked against the text of the Wikipedia article that should support it. Contradicted claims are
 * corrected from that text, claims nothing supports are cut, and the list of sources goes to the description.
 */
import { cinemaScriptSchema, type CinemaScript } from "../../../shared/cinema";
import { extractJsonObject } from "../../../shared/code-craft/storyboard";

export type Ask = (system: string, prompt: string, what: string) => Promise<string>;
export type FactVerdict = "supported" | "contradicted" | "unverified" | "unchecked";
export type FactClaim = { line: number; claim: string; wiki: string[]; verdict: FactVerdict; note?: string; source?: string };
export type FactReport = { claims: FactClaim[]; fixed: boolean; sources: string[]; checkedAt: string };

const UA = { "User-Agent": "ReellllLocaL/1.0 (https://github.com/robotsuperx-create/reelsfab; fact check)", "Api-User-Agent": "ReellllLocaL/1.0 fact check" };

/** Wikipedia asks bots to go slowly and back off on 429/503: one request at a time, retried with growing pauses. */
let lastCall = 0;
async function wikiFetch(u: URL): Promise<Response | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = lastCall + 350 - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastCall = Date.now();
    try {
      const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20_000) });
      if (r.status === 429 || r.status >= 500) {
        const after = Number(r.headers.get("retry-after")) || [2, 5, 10, 20][attempt];
        await new Promise(res => setTimeout(res, after * 1000));
        continue;
      }
      return r;
    } catch {
      await new Promise(res => setTimeout(res, [1, 3, 6, 10][attempt] * 1000));
    }
  }
  return null;
}

/** Plain text of an English Wikipedia article (redirects followed), or null. */
export async function wikiText(title: string, lang = "en"): Promise<{ title: string; url: string; text: string } | null> {
  const u = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  for (const [k, v] of Object.entries({ action: "query", prop: "extracts", explaintext: "1", redirects: "1", format: "json", formatversion: "2", titles: title.slice(0, 250) })) u.searchParams.set(k, v);
  try {
    const r = await wikiFetch(u);
    if (!r?.ok) return null;
    const j = (await r.json()) as { query?: { pages?: { title?: string; missing?: boolean; extract?: string }[] } };
    const p = j.query?.pages?.[0];
    if (!p || p.missing || !p.extract) return null;
    return { title: p.title ?? title, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent((p.title ?? title).replace(/ /g, "_"))}`, text: p.extract };
  } catch {
    return null;
  }
}

/** Title search when the guessed title does not exist. */
async function wikiSearch(q: string, lang = "en") {
  const u = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  for (const [k, v] of Object.entries({ action: "query", list: "search", srsearch: q.slice(0, 200), srlimit: "1", format: "json", formatversion: "2" })) u.searchParams.set(k, v);
  try {
    const r = await wikiFetch(u);
    if (!r?.ok) return null;
    const j = (await r.json()) as { query?: { search?: { title: string }[] } };
    return j.query?.search?.[0]?.title ?? null;
  } catch {
    return null;
  }
}

/**
 * The passages of an article most likely to hold a claim: paragraphs scored by the claim's numbers (heavily) and
 * its longer words. Keeps the checking prompt small without losing the sentence that matters.
 */
export function relevantPassages(text: string, claim: string, max = 1800) {
  const paras = text.split(/\n+/).map(p => p.trim()).filter(p => p.length > 40);
  const nums = [...new Set((claim.match(/\d[\d,.]*/g) ?? []).map(n => n.replace(/,/g, "")))];
  const words = [...new Set(claim.toLowerCase().match(/[a-z][a-z'-]{4,}/g) ?? [])];
  const scored = paras.map((p, i) => {
    const low = p.toLowerCase().replace(/,/g, "");
    let s = 0;
    for (const n of nums) if (low.includes(n)) s += 5;
    for (const w of words) if (low.includes(w)) s += 1;
    return { p, i, s: s + (i === 0 ? 1.5 : 0) };
  });
  const out: string[] = [];
  let len = 0;
  for (const x of scored.sort((a, b) => b.s - a.s)) {
    if (len + x.p.length > max && out.length) break;
    out.push(x.p.slice(0, max));
    len += x.p.length;
  }
  return out.join("\n…\n");
}

const SYSTEM = "You are a meticulous fact-checker for documentary and quiz videos. Answer with JSON only.";

export async function factCheck(script: CinemaScript, ask: Ask, log: (s: string) => Promise<void>): Promise<{ script: CinemaScript; report: FactReport }> {
  const numbered = script.lines.map((l, i) => {
    const q = l.shots.find(s => s.type === "quiz");
    const extra = [
      q ? ` [QUIZ: ${q.question} | options: ${(q.options ?? []).join(" / ")} | correct: ${q.options?.[q.answer ?? 0]}]` : "",
      ...l.shots.filter(s => s.type === "bars" || s.type === "line").map(s => ` [CHART: ${s.title ?? ""} ${JSON.stringify(s.bars ?? s.points)}]`),
      ...l.shots.filter(s => s.type === "timeline").map(s => ` [TIMELINE: ${JSON.stringify(s.events)}]`),
    ].join("");
    return `${i + 1}. ${l.say}${extra}`;
  }).join("\n");
  const raw = await ask(SYSTEM, `List every CHECKABLE factual claim in this ${script.lang === "ar" ? "Arabic" : "English"} script: numbers, dates, records, names, "first/largest/only" statements, quiz answers (that the marked option is correct AND the others are wrong), chart and timeline values. Skip opinions and the hook's framing.
For each give the English Wikipedia article title(s) most likely to confirm it (exact titles).
Script:
${numbered}
Return {"claims":[{"line":<line number>,"claim":"<the claim, self-contained, in English>","wiki":["<title>", …]}]} — at most 45 claims, the most important first.`, "فحص الحقائق: استخراج");
  const listed = ((extractJsonObject(raw) as { claims?: { line: number; claim: string; wiki?: string[] }[] })?.claims ?? []).slice(0, 45);
  if (!listed.length) return { script, report: { claims: [], fixed: false, sources: [], checkedAt: new Date().toISOString() } };
  await log(`› ${listed.length} معلومة قابلة للتحقق — يقرأ مقالات ويكيبيديا…`);

  const cache = new Map<string, Awaited<ReturnType<typeof wikiText>>>();
  const article = async (t: string) => {
    if (cache.has(t)) return cache.get(t)!;
    let a = await wikiText(t);
    if (!a) { const found = await wikiSearch(t); a = found ? await wikiText(found) : null; }
    if (a) cache.set(t, a);
    return a;
  };
  const evidence: { claim: (typeof listed)[number]; text: string; urls: string[] }[] = [];
  for (const c of listed) {
    const parts: string[] = [];
    const urls: string[] = [];
    for (const t of (c.wiki ?? []).slice(0, 2)) {
      const a = await article(t);
      if (!a) continue;
      parts.push(`[${a.title}] ${relevantPassages(a.text, c.claim)}`);
      urls.push(a.url);
    }
    if (!parts.length) {
      const found = await wikiSearch(c.claim);
      const a = found ? await article(found) : null;
      if (a) { parts.push(`[${a.title}] ${relevantPassages(a.text, c.claim)}`); urls.push(a.url); }
    }
    evidence.push({ claim: c, text: parts.join("\n\n"), urls });
  }

  const claims: FactClaim[] = [];
  // No article reached at all (network, rate limit): the claim is "unchecked", never rewritten on that basis.
  for (const e of evidence.filter(x => !x.text)) claims.push({ line: e.claim.line, claim: e.claim.claim, wiki: e.claim.wiki ?? [], verdict: "unchecked", note: "لم يُعثر على مقال" });
  const withText = evidence.filter(x => x.text);
  for (let k = 0; k < withText.length; k += 10) {
    const batch = withText.slice(k, k + 10);
    const judged = await ask(SYSTEM, `Judge each claim ONLY against its evidence text (Wikipedia). "supported" = the text states it (numbers may be rounded; "as of" years matter). "contradicted" = the text says something different — give the correct statement in "note". "unverified" = the text does not cover it.
${batch.map((e, n) => `CLAIM ${n + 1} (line ${e.claim.line}): ${e.claim.claim}\nEVIDENCE:\n${e.text}`).join("\n\n=====\n\n")}
Return {"verdicts":[{"n":<claim number>,"verdict":"supported|contradicted|unverified","note":"<correction or why>"}]}`, "فحص الحقائق: حكم");
    const vs = (extractJsonObject(judged) as { verdicts?: { n: number; verdict: string; note?: string }[] })?.verdicts ?? [];
    batch.forEach((e, n) => {
      const v = vs.find(x => x.n === n + 1);
      const verdict: FactVerdict = v?.verdict === "supported" || v?.verdict === "contradicted" ? v.verdict : "unverified";
      claims.push({ line: e.claim.line, claim: e.claim.claim, wiki: e.claim.wiki ?? [], verdict, note: v?.note?.slice(0, 300), source: e.urls[0] });
    });
  }
  claims.sort((a, b) => a.line - b.line);
  const bad = claims.filter(c => c.verdict === "contradicted" || c.verdict === "unverified");
  const ok = claims.filter(c => c.verdict === "supported").length;
  const unchecked = claims.filter(c => c.verdict === "unchecked").length;
  await log(`✓ مدعومة ${ok}/${claims.length}${unchecked ? ` — ${unchecked} لم تُفحص (لا مقال)` : ""}${bad.length ? ` — ${claims.filter(c => c.verdict === "contradicted").length} خاطئة و${claims.filter(c => c.verdict === "unverified").length} لا يذكرها المصدر: يصلحها` : ""}`);
  const sources = [...new Set(claims.filter(c => c.verdict === "supported" && c.source).map(c => c.source!))];
  if (!bad.length) return { script, report: { claims, fixed: false, sources, checkedAt: new Date().toISOString() } };

  const fixRaw = await ask(SYSTEM, `Correct this video script. Keep its style, structure, shots, word cues and length as much as possible.
- CONTRADICTED claims: rewrite them to the correct statement given.
- UNVERIFIED claims (the article passage did not mention them): if the claim is a side detail (an extra number, a "fun fact"), remove or simplify it to what the evidence does say; if it is the core answer of a quiz question and you are certain it is a well-known fact, keep the question and only drop the uncertain detail.
- Every "at"/"revealAt"/cue word must still be a word of its line (or, for "revealAt", of the next line).
Problems:
${bad.map(c => `- line ${c.line} [${c.verdict}] ${c.claim}${c.note ? ` → ${c.note}` : ""}`).join("\n")}
SCRIPT JSON:
${JSON.stringify(script)}
Return the whole corrected JSON script only.`, "فحص الحقائق: تصحيح");
  try {
    const fixed = cinemaScriptSchema.parse({ ...(extractJsonObject(fixRaw) as object), format: script.format, lang: script.lang });
    return { script: fixed, report: { claims, fixed: true, sources, checkedAt: new Date().toISOString() } };
  } catch (e) {
    await log(`› التصحيح لم يُقبل (${e instanceof Error ? e.message.slice(0, 80) : e}) — يبقى السكربت، والقائمة في التقرير`);
    return { script, report: { claims, fixed: false, sources, checkedAt: new Date().toISOString() } };
  }
}
