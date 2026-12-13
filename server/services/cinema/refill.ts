/**
 * Puts back the pictures a finished episode went without (owner, 13 Dec 2026: "the pictures you did not find — fill
 * them"). The plan is compiled again from the job's own script with the narrator's real timing, read back from the
 * subtitles of plan.json, so every shot gets the same number it had when the episode was made; photos were saved
 * under that number (a/p<shot>, a/s<shot>p<k>), which anchors the two lists to each other. A photo shot missing from
 * the film is fetched again (Wikipedia first, then free photos, or a picture the owner supplied for a place, event or
 * group) and put back between its neighbours; a scene or board that lost some of its archival photos gets them. The
 * stretches that changed are returned for patch-cinema to re-record; the sound is not touched.
 */
import { existsSync } from "node:fs";
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { cinemaScriptSchema, compileCinema, type CinemaScript, type LineTiming } from "../../../shared/cinema";
import { outputDir } from "../../output";
import { prepareDrawnBackdrops } from "./backdrops";
import { archivalPhoto, cutout, depthMap } from "./index";

type Shot = Record<string, unknown> & { type: string; start: number; end: number };
type Sub = { a: number; b: number; text: string };
type Want = { wiki?: string; query?: string };

/**
 * The narrator's words, line by line, read back from the subtitles: each phrase's words share its time on screen in
 * proportion to their length. Close enough for the shots to fall on the same words as when the film was made.
 */
export function timingsFromSubs(lineStarts: number[], subs: Sub[], lines: number, script?: Pick<CinemaScript, "lines">): LineTiming[] {
  const out: LineTiming[] = [];
  // The gap the compile leaves after line i (a quiz's countdown, a silence, the next line's pause): with it, each
  // line's spoken length is known exactly from the real starts, and the compile lands on the same starts.
  const gapAfter = (i: number) => {
    const L = script?.lines;
    if (!L) return null;
    const q = L[i]?.shots.find(s => s.type === "quiz");
    const quiz = q ? q.countdown ?? 5 : 0;
    if (quiz) return quiz + 0.25;
    const hushed = L[i]?.silence;
    return hushed ? Math.max(hushed, L[i + 1]?.pause ?? 0) : L[i + 1]?.pause ?? 0.3;
  };
  for (let i = 0; i < lines; i++) {
    const from = lineStarts[i] ?? 0;
    const to = i + 1 < lines ? lineStarts[i + 1] ?? Infinity : Infinity;
    const words: LineTiming["words"] = [];
    for (const s of subs.filter(x => x.a >= from - 0.02 && x.a < to - 0.02)) {
      const ws = s.text.split(/\s+/).filter(Boolean);
      if (!ws.length) continue;
      const span = Math.max(0.12 * ws.length, s.b - 0.12 - s.a);
      const total = ws.reduce((a, w) => a + w.length + 1, 0);
      let t = s.a - from;
      for (const w of ws) {
        const d = (span * (w.length + 1)) / total;
        words.push({ w, s: +t.toFixed(3), d: +(d * 0.92).toFixed(3) });
        t += d;
      }
    }
    const last = words[words.length - 1];
    const gap = i + 1 < lines ? gapAfter(i) : null;
    const spoken = gap != null && lineStarts[i + 1] != null ? +(lineStarts[i + 1] - from - gap).toFixed(3) : null;
    if (last && spoken != null && spoken > last.s) last.d = +(spoken - last.s).toFixed(3);
    out.push({ words, seconds: last ? +(last.s + last.d).toFixed(3) : spoken ?? 0.5 });
  }
  return out;
}

const keyOf = (w: Want) => (w.wiki ?? w.query ?? "").trim();
const extOf = (f: string) => (extname(f).slice(1).toLowerCase() || "jpg").replace("jpeg", "jpg");

export type RefillResult = { ranges: [number, number][]; filled: string[]; still: string[]; credits: string[]; drift: number };

/**
 * The film is matched to the fresh compile by time, not by shot number: a board's hold can splice a shot in one
 * compile and not in the other, which shifts every number after it. The job's own log says which pictures were
 * missing ("no free picture for «X»", "no archival picture for «X»"), in shot order.
 */
export async function refillPhotos(id: string, o: { map?: Record<string, string | { file: string; credit?: string }>; skip?: string[]; userId?: number | null; dry?: boolean; log?: (s: string) => void | Promise<void> } = {}): Promise<RefillResult> {
  const log = async (s: string) => { await o.log?.(s); };
  const dir = join(outputDir(), "cinema", id);
  const job = JSON.parse(await readFile(join(dir, "job.json"), "utf8")) as { script: unknown; lineStarts?: number[]; userId?: number | null; log?: string[] };
  const page = JSON.parse(await readFile(join(dir, "plan.json"), "utf8")) as { shots: Shot[]; subs?: Sub[]; duration: number };
  const script = cinemaScriptSchema.parse(job.script);
  if (!job.lineStarts?.length) throw new Error("job.json has no lineStarts yet (the job is not finished)");
  if (!page.subs?.length) throw new Error("plan.json has no subtitles to read the timing back from");
  const timings = timingsFromSubs(job.lineStarts, page.subs, script.lines.length, script);
  const again = prepareDrawnBackdrops(compileCinema(script, timings));
  const drift = Math.max(0, ...again.lineStarts.map((t, i) => Math.abs(t - (job.lineStarts![i] ?? t))));
  if (drift > 0.5) throw new Error(`the narrator's timing could not be read back (lines off by ${drift.toFixed(2)} s) — nothing changed`);
  const O = again.shots as Shot[];
  const needOf = new Map(again.needs.map(n => [n.shot, n as typeof n & Want & { photos?: Want[]; cutout?: boolean }]));
  // What the log says was missing, in order (several shots may ask for the same name; each failure counts once).
  const logged = (re: RegExp) => (job.log ?? []).map(l => re.exec(l)?.[1]).filter((x): x is string => Boolean(x));
  const lostPhotos = logged(/› لا صورة (?:حرة )?لـ «(.+?)»/);
  const lostScene = logged(/› لا صورة أرشيفية لـ «(.+?)»/);
  const take = (list: string[], name: string) => { const i = list.indexOf(name); if (i < 0) return false; list.splice(i, 1); return true; };
  const film = page.shots.map(s => ({ ...s }));
  const at = (t: number, tol: number) => film.findIndex(s => Math.abs(s.start - t) <= tol);
  await log(`› ${O.length} لقطة في التركيب الجديد، ${film.length} في الفيلم؛ الأسطر على توقيتها (فرق ${drift.toFixed(2)} ث)`);

  const credits: string[] = [];
  const filled: string[] = [];
  const still: string[] = [];
  // A picture the channel supplies: a path, or {file, credit} (the credit says where it comes from, e.g. "Reuters").
  const own = (w: Want) => {
    const v = o.map?.[w.wiki ?? "\u0000"] ?? o.map?.[w.query ?? "\u0000"];
    return typeof v === "string" ? { file: v, credit: undefined } : v;
  };
  const fetchOne = async (w: Want, name: string) => {
    if (o.skip?.includes(keyOf(w))) return null;
    const mine = own(w);
    if (mine) {
      if (!existsSync(mine.file)) { await log(`› الصورة المعطاة غير موجودة: ${mine.file}`); return null; }
      const file = join(dir, "a", `${name}.${extOf(mine.file)}`);
      if (!o.dry) await copyFile(mine.file, file);
      return { file, rel: `/a/${name}.${extOf(mine.file)}`, credit: `${keyOf(w)}: ${mine.credit ?? "picture supplied by the channel"}` };
    }
    if (o.dry) return null;
    return archivalPhoto(w, dir, name, o.userId ?? job.userId ?? null, log);
  };
  const ranges: [number, number][] = [];
  const touch = (a: number, b: number) => ranges.push([+Math.max(0, a - 0.4).toFixed(2), +Math.min(page.duration, b + 0.4).toFixed(2)]);
  const tag = Date.now().toString(36).slice(-4);

  // Photos inside scenes and on the boards: the film's shot keeps the photos it got (with their names), so the ones
  // the compile asks for and the film lacks are exactly the missing ones.
  for (const [k, n] of needOf) {
    if (!n.photos?.length) continue;
    const want = (O[k].photos ?? []) as (Want & { at?: number; pin?: number })[];
    const q = film.findIndex(s => s.type === O[k].type && Math.abs(s.start - O[k].start) <= 1.5 && (s.src ?? null) === (O[k].src ?? null) && Boolean(s.evidence) === Boolean(O[k].evidence));
    if (q < 0 || !want.length) continue;
    const have = (film[q].photos ?? []) as (Want & { img?: string; pin?: number })[];
    const missing = want.filter(p => !have.some(h => keyOf(h) === keyOf(p) && (h.pin ?? -1) === (p.pin ?? -1)));
    if (!missing.length) continue;
    const pins = (film[q].pins ?? []) as { at: number }[];
    const next: Record<string, unknown>[] = [];
    let added = 0;
    for (const [m, p] of want.entries()) {
      const kept = have.find(h => keyOf(h) === keyOf(p) && (h.pin ?? -1) === (p.pin ?? -1));
      if (kept) { next.push(kept); continue; }
      // Only what the log says went missing (anything else was found and shown elsewhere), and only a photo that
      // comes up while its shot is still on screen.
      const when = typeof p.pin === "number" && pins[p.pin] ? pins[p.pin].at : p.at;
      if (typeof when === "number" && (when < film[q].start - 0.05 || when >= film[q].end - 0.3)) continue;
      if (!own(p) && job.log?.length && !take(lostScene, keyOf(p))) continue;
      const got = await fetchOne(p, `rf${tag}s${k}p${m}`);
      if (!got) { still.push(keyOf(p)); continue; }
      credits.push(got.credit);
      filled.push(keyOf(p));
      added++;
      // A pinned photo comes up with its pin, wherever the board's timing moved the pin to.
      next.push({ ...p, at: when, img: got.rel });
    }
    if (added) { film[q] = { ...film[q], photos: next }; touch(film[q].start, film[q].end); }
  }

  const photoShot = async (k: number) => {
    const n = needOf.get(k)!;
    const got = await fetchOne(n, `rf${tag}p${k}`);
    if (!got) { still.push(keyOf(n)); return null; }
    credits.push(got.credit);
    filled.push(keyOf(n));
    const shot: Shot = { ...structuredClone(O[k]), img: got.rel, cut: null, depth: null };
    if (!o.dry) {
      const base = got.rel.replace(/^\/a\//, "").replace(/\.[a-z0-9]+$/i, "");
      if (await depthMap(got.file, join(dir, "a", `${base}_depth.png`))) shot.depth = `/a/${base}_depth.png`;
      else if (n.cutout && (await cutout(got.file, join(dir, "a", `${base}_cut.png`)))) shot.cut = `/a/${base}_cut.png`;
    }
    return shot;
  };
  // Photo shots. In a drawn episode a photo with no picture was taken out and the shot before it ran on; the first
  // shot (and any photo of a clean episode) became a dark shot in its place.
  for (let k = 0; k < O.length; k++) {
    const n = needOf.get(k);
    if (O[k].type !== "photo" || !n) continue;
    const S = O[k].start;
    const same = at(S, 0.35);
    if (same >= 0 && film[same].type === "photo") continue; // it is in the film
    if (same >= 0 && film[same].type === "dark") {
      if (!take(lostPhotos, keyOf(n)) && !own(n) && job.log?.length) continue;
      const shot = await photoShot(k);
      if (!shot) continue;
      film[same] = { ...shot, start: film[same].start, end: film[same].end };
      touch(film[same].start, film[same].end);
      continue;
    }
    if (script.look !== "illustrated") continue;
    // Taken out: only if the log says so (a shot can sit a little elsewhere when a board's hold moved it).
    if (job.log?.length ? !take(lostPhotos, keyOf(n)) : at(S, 1.5) >= 0) continue;
    const shot = await photoShot(k);
    if (!shot) continue;
    const i = film.findIndex(s => s.start > S - 0.25);
    if (i <= 0) { still.push(keyOf(n)); continue; }
    if (film[i].start < S + 0.3) {
      // The shot after it had been pulled forward over the gap (after a board): back to its own time.
      film[i].start = O[k].end;
      const nextCompiled = O[k + 1];
      if (nextCompiled?.transition) film[i].transition = nextCompiled.transition;
    }
    shot.start = S;
    shot.end = film[i].start;
    film[i - 1].end = S;
    film.splice(i, 0, shot);
    touch(shot.start, shot.end);
  }
  for (let q = 0; q + 1 < film.length; q++) if (film[q].end > film[q + 1].start) film[q].end = film[q + 1].start;

  // Overlapping stretches become one.
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1] + 0.5) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  if (!o.dry && merged.length) {
    if (!existsSync(join(dir, "plan.before-refill.json"))) await writeFile(join(dir, "plan.before-refill.json"), JSON.stringify(page));
    await writeFile(join(dir, "plan.json"), JSON.stringify({ ...page, shots: film }));
    // The log no longer lists these as missing (a second run does not fetch them again).
    if (filled.length) {
      const done = [...filled];
      job.log = (job.log ?? []).map(l => { const m = /«(.+?)»/.exec(l); if (m && /لا صورة/.test(l) && take(done, m[1])) return l.replace("› لا صورة", "› (أُكملت لاحقًا) لا صورة"); return l; });
      await writeFile(join(dir, "job.json"), JSON.stringify(job, null, 1));
    }
    // The picture credits go with the others: credits.txt (what join-cinema gathers) and the description.
    if (credits.length) {
      const credFile = join(dir, "credits.txt");
      const had = existsSync(credFile) ? (await readFile(credFile, "utf8")).split(/\r?\n/).filter(Boolean) : [];
      await writeFile(credFile, [...new Set([...had, ...credits])].join("\n"));
    }
    const descFile = join(dir, "description.txt");
    if (credits.length && existsSync(descFile)) {
      let d = await readFile(descFile, "utf8");
      const fresh = [...new Set(credits)].filter(c => !d.includes(c));
      if (fresh.length) {
        const head = /^(حقوق الصور|Image credits):$/m.exec(d);
        d = head ? d.slice(0, head.index + head[0].length) + "\n" + fresh.join("\n") + d.slice(head.index + head[0].length) : `${d.trimEnd()}\n\n${script.lang === "ar" ? "حقوق الصور" : "Image credits"}:\n${fresh.join("\n")}\n`;
        await writeFile(descFile, d);
      }
    }
  }
  return { ranges: merged, filled, still, credits, drift };
}
