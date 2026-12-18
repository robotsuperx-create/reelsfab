/**
 * Cinema reels, end to end: the director writes the narrated script → the voice is synthesized with word timings →
 * every cue word becomes an exact time → pictures, cutouts, countries and flags are resolved → the runtime is
 * recorded frame by frame → music and effects are designed on the same beats and mixed under the voice.
 *
 * Jobs live in output/cinema/<id>/ (job.json, plan.json, a/, final.mp4) so they survive restarts and can be listed.
 */
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rename, rm, unlink, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { promisify } from "node:util";
import { BACKDROP_STYLE, CINEMA_SIZE, cinemaScriptSchema, compileCinema, cuesOfPlan, estimateTiming, sceneBackdropsUsed, timingsFromHeard, type CinemaScript, type LineTiming } from "../../../shared/cinema";
import type { CodeAgentEngine } from "../../../shared/code-video";
import { outputDir } from "../../output";
import { storageDownload, storageKeyFromUrl } from "../../storage";
import { designSoundtrack, type Cue } from "../../worker/sound/soundtrack";
import { countryInfo } from "../code-maps";
import { importWikiImage } from "../code-media";
import { importStockPhoto, searchStockPhotos } from "../stock";
import { recordCinema } from "./recorder";
import { voiceText } from "./pronounce";
import { prepareDrawnBackdrops } from "./backdrops";
import { paintCustomBackdrops } from "./painter";
import { ILLUSTRATED_SERIES, type CinemaSeries } from "../../../shared/cinema-series";
import { agentEngines, ask } from "../code-agent";
import { transcribeLocal } from "../video-understanding";
import { factCheck, type FactReport } from "./factcheck";
import { fileCheck, verdictOf, visualCheck, voiceCheck, writeRights, type AskImages, type QcReport } from "./qc";
import type { StockPhoto } from "../stock";
import { extractJsonObject } from "../../../shared/code-craft/storyboard";
import { writePackage, type PublishPackage } from "./package";

const run = promisify(execFile);
const PY = process.platform === "win32" ? "python" : "python3";
const TOOLS = resolve(process.cwd(), "tools", "cinema");

export type CinemaJob = {
  id: string;
  idea: string;
  status: "queued" | "writing" | "checking" | "painting" | "voicing" | "pictures" | "recording" | "mixing" | "reviewing" | "done" | "failed";
  progress: number;
  log: string[];
  error?: string;
  script?: CinemaScript;
  options: { format: "9:16" | "16:9"; seconds: number; voice?: string; engine?: CodeAgentEngine; music?: string; series?: CinemaSeries; facts?: boolean; review?: boolean };
  facts?: FactReport;
  qc?: QcReport;
  package?: PublishPackage;
  lineStarts?: number[];
  backdropsNeeded?: number;
  video?: string;
  poster?: string;
  createdAt: string;
  updatedAt: string;
};

export const cinemaRoot = () => join(outputDir(), "cinema");
const jobDir = (id: string) => join(cinemaRoot(), id);
const running = new Set<string>();

/** One write at a time per job (Windows refuses overlapping writes to the same file), never throws. */
const saving = new Map<string, Promise<void>>();
function save(job: CinemaJob): Promise<void> {
  job.updatedAt = new Date().toISOString();
  const body = JSON.stringify(job, null, 1);
  const next = (saving.get(job.id) ?? Promise.resolve())
    .then(async () => {
      await mkdir(jobDir(job.id), { recursive: true });
      const file = join(jobDir(job.id), "job.json");
      await writeFile(`${file}.tmp`, body);
      await rename(`${file}.tmp`, file).catch(() => writeFile(file, body));
    })
    .catch(e => console.warn("[cinema] save", e instanceof Error ? e.message : e));
  saving.set(job.id, next);
  return next;
}
async function say(job: CinemaJob, line: string) {
  job.log.push(`${new Date().toISOString().slice(11, 19)} ${line}`);
  if (job.log.length > 80) job.log.splice(0, job.log.length - 80);
  await save(job);
}

export async function getCinemaJob(id: string): Promise<CinemaJob | null> {
  if (!/^[a-z0-9-]{6,40}$/.test(id)) return null;
  try {
    return JSON.parse(await readFile(join(jobDir(id), "job.json"), "utf8")) as CinemaJob;
  } catch {
    return null;
  }
}
export async function listCinemaJobs(limit = 30) {
  const names = await readdir(cinemaRoot()).catch(() => [] as string[]);
  const jobs = (await Promise.all(names.map(getCinemaJob))).filter((j): j is CinemaJob => !!j);
  return jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit).map(j => ({ ...j, running: running.has(j.id) }));
}

/* ------------------------------------------------------------------ voice */

function runPy(file: string, payload: unknown, timeoutMs: number) {
  return new Promise<string>((res, rej) => {
    const p = spawn(PY, [join(TOOLS, file)], { stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" } });
    let o = "", e = "";
    const timer = setTimeout(() => { p.kill(); rej(new Error(`${file}: timeout`)); }, timeoutMs);
    p.stdout.on("data", d => { o += d; });
    p.stderr.on("data", d => { e += d; });
    p.on("error", err => { clearTimeout(timer); rej(err); });
    p.on("close", c => { clearTimeout(timer); c === 0 ? res(o) : rej(new Error(e.slice(-400) || `${file} ${c}`)); });
    // A child that dies at start (python missing from PATH) must fail this step, not crash the whole render.
    p.stdin.on("error", () => { /* reported by "error"/"close" */ });
    p.stdin.end(Buffer.from(JSON.stringify(payload), "utf8"));
  });
}

/** Time allowed for Kokoro to voice a script: 10 minutes plus 40 s a line (20 s a line is typical with two renders). */
export function kokoroTimeoutMs(lines: number) {
  return (10 * 60 + 40 * lines) * 1000;
}

/** The Edge voice a film falls back to when Kokoro cannot voice it. */
export function edgeVoiceFor(lang: string | undefined) {
  return lang === "en" ? "en-US-AndrewNeural" : "ar-SA-HamedNeural";
}

/**
 * The voice a finished film was really spoken in. Films made before the voice was recorded say "kokoro:…" in their
 * script even when Kokoro failed and Edge spoke them; their log keeps the fallback line.
 */
export function voiceOfJob(job: { script?: { voice?: string; lang?: string } | null; log?: string[] }) {
  const v = job.script?.voice;
  if (v?.startsWith("kokoro:") && (job.log ?? []).some(l => l.includes("Kokoro") && l.includes("Edge"))) return edgeVoiceFor(job.script?.lang);
  return v;
}

/**
 * Edge reports the words it SPOKE: the pronunciation respellings ("Tronhame" for Trondheim) and no punctuation, and
 * the subtitles were built from them. When the spoken words line up one to one with the written ones (the lexicon
 * swaps whole words), the written words take their place, so subtitles show "Trondheim," with its comma.
 */
export function sayWordsOnto(say: string, spoken: { w: string; s: number; d: number }[]) {
  const written: string[] = [];
  for (const tok of say.split(/\s+/).filter(Boolean)) {
    if (!/[\p{L}\p{N}]/u.test(tok) && written.length) written[written.length - 1] += ` ${tok}`;
    else written.push(tok);
  }
  return written.length === spoken.length && spoken.length ? spoken.map((x, k) => ({ ...x, w: written[k] })) : spoken;
}

/** Estimated timings stretched to the real length of the line's audio. */
function scaledEstimate(say: string, seconds: number): LineTiming {
  const est = estimateTiming(say);
  const f = seconds > 0 ? seconds / est.seconds : 1;
  return { words: est.words.map(w => ({ w: w.w, s: +(w.s * f).toFixed(3), d: +(w.d * f).toFixed(3) })), seconds };
}

/**
 * Kokoro, local and licence-safe: the audio is made offline, then Whisper hears each line so every script word gets
 * the moment it is actually said (cues need word times).
 */
async function kokoroLines(script: CinemaScript, dir: string, voice: string) {
  // About 20 s a line on a busy 4-core laptop (two films voicing at once): a flat hour timed out on 250-line episodes
  // and the whole film silently fell back to Edge's voice.
  const out = await runPy("kokoro_tts.py", { voice, speed: 1.0, lines: script.lines.map(l => voiceText(l)), out: dir }, kokoroTimeoutMs(script.lines.length));
  const secs = JSON.parse(out) as { seconds: number }[];
  const files: string[] = [];
  const timings: LineTiming[] = [];
  for (let i = 0; i < script.lines.length; i++) {
    const wav = join(dir, `line${i}.wav`), mp3 = join(dir, `line${i}.mp3`);
    await run("ffmpeg", ["-y", "-v", "error", "-i", wav, "-c:a", "libmp3lame", "-q:a", "2", mp3]);
    await unlink(wav).catch(() => undefined);
    files.push(mp3);
    const seconds = secs[i]?.seconds ?? 0;
    const heard = await transcribeLocal(mp3, "english").catch(() => []);
    timings.push(heard.length ? timingsFromHeard(script.lines[i].say, heard, seconds) : scaledEstimate(script.lines[i].say, seconds));
  }
  return { timings, files };
}

export async function voiceLines(script: CinemaScript, dir: string): Promise<{ timings: LineTiming[]; files: string[]; engine: string; voice?: string }> {
  const files = script.lines.map((_, i) => join(dir, `line${i}.mp3`));
  let fallback = "";
  if (script.voice?.startsWith("kokoro:")) {
    try {
      return { ...(await kokoroLines(script, dir, script.voice.slice(7))), engine: "kokoro", voice: script.voice };
    } catch (e) {
      // Kokoro not installed yet (python -m pip install --user kokoro-onnx soundfile): the online voice takes over.
      fallback = ` — Kokoro لم يعمل (${e instanceof Error ? e.message.split("\n").filter(Boolean).pop()?.slice(0, 120) : e}) فاستُعمل صوت Edge`;
      script = { ...script, voice: edgeVoiceFor(script.lang) };
    }
  }
  try {
    const out = await new Promise<string>((res, rej) => {
      const p = spawn(PY, [join(TOOLS, "tts.py")], { stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" } });
      let o = "", e = "";
      p.stdout.on("data", d => { o += d; });
      p.stderr.on("data", d => { e += d; });
      p.on("error", rej);
      p.on("close", c => (c === 0 ? res(o) : rej(new Error(e.slice(-400) || `tts ${c}`))));
      p.stdin.on("error", () => { /* reported by "error"/"close" */ });
      p.stdin.end(Buffer.from(JSON.stringify({ voice: script.voice || (script.lang === "en" ? "en-US-AndrewNeural" : "ar-SA-HamedNeural"), rate: "+2%", pitch: "-5Hz", lines: script.lines.map(l => voiceText(l)), out: dir }), "utf8"));
    });
    const words = JSON.parse(out) as { words: { w: string; s: number; d: number }[] }[];
    const timings: LineTiming[] = [];
    for (let i = 0; i < files.length; i++) {
      const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", files[i]]);
      const w = sayWordsOnto(script.lines[i].say, words[i]?.words ?? []);
      timings.push(w.length ? { words: w, seconds: Number(stdout.trim()) || 0 } : estimateTiming(script.lines[i].say));
    }
    return { timings, files, engine: `edge${fallback}`, voice: script.voice || edgeVoiceFor(script.lang) };
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    if (!process.env.CINEMA_SILENT_OK) throw new Error(`الصوت لم يُصنع (edge-tts): ${why.split("\n").filter(Boolean).slice(-2).join(" ").slice(0, 240)} — ثبّته بـ: python -m pip install --user edge-tts`);
    // Tests and offline machines: estimated timing and silence, so the picture still renders.
    const timings = script.lines.map(l => estimateTiming(l.say));
    for (let i = 0; i < files.length; i++) await run("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", timings[i].seconds.toFixed(2), "-c:a", "libmp3lame", files[i]]);
    return { timings, files, engine: `silent (${e instanceof Error ? e.message.slice(0, 120) : e})` };
  }
}

/* ------------------------------------------------------------------ pictures, countries, flags */

async function assetToFile(url: string, dir: string, name: string) {
  const key = storageKeyFromUrl(url);
  if (!key) throw new Error("مصدر غير صالح");
  const ext = (key.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const file = join(dir, "a", `${name}.${ext}`);
  await writeFile(file, await storageDownload(key));
  return { file, rel: `/a/${name}.${ext}` };
}
/**
 * Openverse: millions of openly licensed photos (Flickr, Wikimedia…) searchable without a key. Only licences that
 * allow commercial use and changes; the credit line goes to the video description.
 */
export async function openverseImage(query: string, orientation: "portrait" | "landscape", dir: string, name: string) {
  const url = new URL("https://api.openverse.org/v1/images/");
  url.searchParams.set("q", query.slice(0, 100));
  url.searchParams.set("license_type", "commercial,modification");
  url.searchParams.set("aspect_ratio", orientation === "portrait" ? "tall" : "wide");
  url.searchParams.set("size", "large");
  url.searchParams.set("page_size", "8");
  const r = await fetch(url, { headers: { "User-Agent": "ReellllLocaL/1.0 (https://github.com/robotsuperx-create/reelsfab; studio)" }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`Openverse ${r.status}`);
  const data = (await r.json()) as { results?: { url?: string; title?: string; creator?: string; license?: string; license_version?: string; foreign_landing_url?: string; width?: number }[] };
  for (const it of data.results ?? []) {
    if (!it.url || (it.width && it.width < 900)) continue;
    try {
      const img = await fetch(it.url, { signal: AbortSignal.timeout(30_000) });
      if (!img.ok) continue;
      const type = img.headers.get("content-type") ?? "";
      if (!type.startsWith("image/")) continue;
      const buf = Buffer.from(await img.arrayBuffer());
      if (buf.length < 20_000 || buf.length > 30 * 1024 * 1024) continue;
      const ext = type.includes("png") ? "png" : "jpg";
      const file = join(dir, "a", `${name}.${ext}`);
      await writeFile(file, buf);
      const credit = `"${(it.title ?? "Photo").slice(0, 80)}" by ${it.creator ?? "unknown"} — CC ${String(it.license ?? "").toUpperCase()} ${it.license_version ?? ""} via Openverse (${it.foreign_landing_url ?? it.url})`;
      return { file, rel: `/a/${name}.${ext}`, credit };
    } catch { /* next result */ }
  }
  return null;
}
export async function cutout(file: string, out: string) {
  try {
    await run(PY, [join(TOOLS, "cutout.py"), file, out], { timeout: 240_000 });
    return existsSync(out);
  } catch {
    return false;
  }
}
export async function depthMap(file: string, out: string) {
  if (process.env.CINEMA_NO_DEPTH) return false;
  try {
    await run(PY, [join(TOOLS, "depth.py"), file, out], { timeout: 300_000 });
    return existsSync(out);
  } catch {
    return false;
  }
}
const flagFile =(a2: string) => resolve(process.cwd(), "node_modules", "flag-icons", "flags", "4x3", `${a2}.svg`);

/** Picture editor: what a shot's picture must show, in words, for the eye that chooses it. */
export type PhotoBrief = { say: string; quiz?: { question: string; options: string[]; answer: number } };

/**
 * Looks at up to six stock candidates for a shot and picks the one that truly shows what the line is about (for a quiz:
 * the question's topic, never the answer or a wrong option). Returns the index, or -1 with a better query to try.
 */
async function choosePhoto(items: StockPhoto[], query: string, brief: PhotoBrief, look: AskImages): Promise<{ pick: number; better?: string }> {
  const thumbs: Buffer[] = [];
  const kept: number[] = [];
  for (const [k, it] of items.slice(0, 6).entries()) {
    try {
      const r = await fetch(it.thumb || it.file, { signal: AbortSignal.timeout(15_000) });
      // Only JPEG/PNG go to the model as pictures; a WebP or GIF thumbnail made the whole request fail.
      if (!r.ok || !/jpe?g|png/i.test(r.headers.get("content-type") ?? "")) continue;
      const b = Buffer.from(await r.arrayBuffer());
      if (b.length > 3_500_000) continue;
      thumbs.push(b);
      kept.push(k);
    } catch { /* skip */ }
  }
  if (!thumbs.length) return { pick: 0 };
  const quiz = brief.quiz
    ? `This picture sits beside the quiz question "${brief.quiz.question}" (options: ${brief.quiz.options.join(", ")}; right answer: ${brief.quiz.options[brief.quiz.answer]}). It must show the question's topic WITHOUT showing or hinting at the right answer, and must not show a wrong option as if it were the subject.`
    : `This picture fills the screen while the narrator says: "${brief.say}". It must show exactly what is being talked about (the right object, place, era, technology).`;
  const raw = await look("You are a strict picture editor for documentary and quiz videos. Answer with JSON only.",
    `${quiz}
The stock search was "${query}". Here are ${thumbs.length} candidates in order (1…${thumbs.length}). Reject wrong subjects, anachronisms, misleading pictures, text-heavy images, collages, diagrams, watermarks, blurry or very dark pictures.
Return {"pick": <number of the best fitting candidate, or 0 if none fits>, "better": "<if 0: a better 2–5 word stock query>"}`, "محرر الصور", thumbs);
  const j = extractJsonObject(raw) as { pick?: number; better?: string } | null;
  const n = Number(j?.pick);
  if (n >= 1 && n <= kept.length) return { pick: kept[n - 1] };
  return { pick: -1, better: typeof j?.better === "string" ? j.better.slice(0, 80) : undefined };
}

/** Folder of drawn backgrounds the owner keeps for illustrated episodes (scene shots name them "bg:<series>/<file>"). */
export const cinemaBgRoot = () => join(outputDir(), "cinema-bg");
/**
 * A scene's background: "bg:<folder>/<file>" from the owner's backgrounds folder, or an https picture (downloaded
 * once per job, image types only, 25 MB at most). Returns the job-relative path the page loads.
 */
/** An episode's backdrop folder name: from its title, so a retry of the same script finds the same pictures. */
export function backdropKey(title: string) {
  return `ep-${createHash("sha1").update(title.trim()).digest("hex").slice(0, 10)}`;
}
/** Where an episode's painted backdrops live: output/cinema-bg/<key>/<backdrop id>.jpg|png|webp. */
export const episodeBackdropDir = (key: string) => join(cinemaBgRoot(), key);
export function episodeBackdrop(key: string, id: string) {
  for (const ext of ["jpg", "jpeg", "png", "webp"]) {
    const f = join(episodeBackdropDir(key), `${id}.${ext}`);
    if (existsSync(f)) return f;
  }
  return null;
}

export async function sceneBackground(src: string, dir: string, cache: Map<string, string>, key = basename(dir)) {
  if (cache.has(src)) return cache.get(src)!;
  const name = `bg${cache.size}`;
  let rel: string;
  if (src.startsWith("gen:")) {
    const id = src.slice(4);
    if (!/^[a-z0-9-]{1,40}$/.test(id)) throw new Error("اسم خلفية غير صالح");
    const from = episodeBackdrop(key, id);
    if (!from) throw new Error(`الخلفية ${id} لم تُرسم بعد`);
    const ext = from.split(".").pop()!;
    await copyFile(from, join(dir, "a", `${name}.${ext}`));
    rel = `/a/${name}.${ext}`;
  } else if (src.startsWith("bg:")) {
    const sub = src.slice(3);
    if (!/^[\w-]+(\/[\w.-]+)+$/.test(sub) || sub.includes("..")) throw new Error("اسم خلفية غير صالح");
    const from = join(cinemaBgRoot(), ...sub.split("/"));
    if (!existsSync(from)) throw new Error(`لا توجد الخلفية ${sub}`);
    const ext = (sub.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    await copyFile(from, join(dir, "a", `${name}.${ext}`));
    rel = `/a/${name}.${ext}`;
  } else {
    const url = new URL(src);
    if (url.protocol !== "https:") throw new Error("رابط الخلفية يجب أن يبدأ بـ https");
    const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error(`تنزيل الخلفية ${r.status}`);
    const type = r.headers.get("content-type") ?? "";
    if (!/^image\/(jpeg|png|webp)/.test(type)) throw new Error("الرابط ليس صورة");
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 25 * 1024 * 1024) throw new Error("الخلفية أكبر من 25 م.ب");
    const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
    await writeFile(join(dir, "a", `${name}.${ext}`), buf);
    rel = `/a/${name}.${ext}`;
  }
  cache.set(src, rel);
  return rel;
}

/** One archival photo for a scene: the Wikipedia article's free lead picture, else a free stock/Openverse photo. */
export async function archivalPhoto(want: { wiki?: string; query?: string }, dir: string, name: string, userId: number | null, log: (s: string) => Promise<void>) {
  if (want.wiki) {
    try {
      const r = await importWikiImage(want.wiki, userId);
      if (r?.asset) return { ...(await assetToFile(r.asset.url, dir, name)), credit: r.credit };
    } catch (e) { await log(`› صورة ويكيبيديا «${want.wiki}»: ${e instanceof Error ? e.message.slice(0, 100) : e}`); }
  }
  // A real place, crowd or object without a Wikipedia article: a free Pexels/Pixabay photograph first.
  if (want.query) {
    try {
      const found = await searchStockPhotos(want.query, 1, "landscape");
      const item = found.items[0];
      if (item) { const imp = await importStockPhoto(item, { query: want.query, userId }); return { ...(await assetToFile(imp.asset.url, dir, name)), credit: item.credit }; }
    } catch (e) { await log(`› صورة مجانية «${want.query}»: ${e instanceof Error ? e.message.slice(0, 80) : e}`); }
  }
  // Openverse only for things and places: a person's name there brings back anyone's picture.
  const q = want.query;
  if (q) {
    try {
      const ov = await openverseImage(q, "landscape", dir, name);
      if (ov) return { file: ov.file, rel: ov.rel, credit: ov.credit };
    } catch (e) { await log(`› Openverse «${q}»: ${e instanceof Error ? e.message.slice(0, 80) : e}`); }
  }
  await log(`› لا صورة أرشيفية لـ «${want.wiki ?? want.query ?? "?"}» — المشهد بدونها`);
  return null;
}

async function resolveNeeds(plan: ReturnType<typeof compileCinema>, dir: string, userId: number | null, log: (s: string) => Promise<void>, briefs?: (shot: number) => PhotoBrief, look?: AskImages, bgKey?: string) {
  await mkdir(join(dir, "a"), { recursive: true });
  const credits: string[] = [];
  const bgs = new Map<string, string>();
  for (const n of plan.needs) {
    const shot = plan.shots[n.shot];
    const type = shot.type as string;
    if (type === "scene") {
      // The investigation board is drawn by the studio itself: only its photographs are fetched.
      if (!shot.draw && !shot.evidence) {
        try {
          if (!n.src) throw new Error("لا خلفية");
          shot.img = await sceneBackground(n.src, dir, bgs, bgKey);
        } catch (e) {
          shot.type = "dark";
          await log(`› خلفية المشهد ${n.shot + 1}: ${e instanceof Error ? e.message.slice(0, 100) : e} — مشهد داكن بدله`);
          continue;
        }
      }
      // Archival photos placed in the scene: Wikipedia's free lead picture, else a free photo search; credited.
      const photos = (shot.photos ?? []) as { img?: string }[];
      for (const [k, want] of (n.photos ?? []).entries()) {
        const got = await archivalPhoto(want, dir, `s${n.shot}p${k}`, userId, log);
        if (got) { photos[k].img = got.rel; credits.push(got.credit); }
      }
      shot.photos = photos.filter(p => p.img);
      continue;
    }
    if (n.barCountries) {
      (shot.bars as { flag?: string }[] | undefined)?.forEach((b, k) => {
        const c = n.barCountries![k] ? countryInfo(n.barCountries![k]) : null;
        if (c?.a2 && existsSync(flagFile(c.a2))) b.flag = `/lib/flags/${c.a2}.svg`;
      });
      continue;
    }
    if (n.country) {
      const c = countryInfo(n.country);
      const org = /^(un|united nations|eu|european union)$/i.test(n.country.trim()) ? (/^(un|united)/i.test(n.country.trim()) ? "un" : "eu") : null;
      if (!c && type === "flag" && org && existsSync(flagFile(org))) shot.flag = `/lib/flags/${org}.svg`;
      else if (!c && type === "flag") {
        // No flag to show: a calm globe instead (a flag shot without an image would stop the page).
        shot.type = "globe"; shot.focus = { id: "", lat: 25, lon: 30 }; shot.arcs = []; shot.highlight = [];
        await log(`› لا علم لـ «${n.country}» — كرة أرضية بدله`);
      } else if (!c) { await log(`› لم أعرف البلد «${n.country}» — صار المشهد بلا تركيز`); }
      else {
        if (type === "globe") shot.focus = { id: c.id, lat: c.lat, lon: c.lon };
        if (type === "assemble") shot.country = { id: c.id, lat: c.lat };
        if (type === "flag") {
          if (c.a2 && existsSync(flagFile(c.a2))) shot.flag = `/lib/flags/${c.a2}.svg`;
          else { shot.type = "dark"; await log(`› لا علم لـ «${n.country}» — مشهد داكن بدله`); }
        }
      }
    }
    if (type === "globe") {
      if (!shot.focus) shot.focus = { id: "", lat: 25, lon: 30 };
      shot.arcs = (n.arcsFrom ?? []).map(a => countryInfo(a)).filter(Boolean).map(c => ({ lat: c!.lat, lon: c!.lon }));
      shot.highlight = (n.highlight ?? []).map(h => ({ c: countryInfo(h.country), color: h.color })).filter(h => h.c).map(h => ({ id: h.c!.id, color: h.color }));
    }
    if (type === "assemble" && !shot.country) shot.type = "dark";
    if (type === "photo" || type === "newspaper" || type === "quiz") {
      let got: { file: string; rel: string } | null = null;
      const name = `p${n.shot}`;
      if (n.wiki && !(type === "quiz" && n.query)) {
        try {
          const r = await importWikiImage(n.wiki, userId);
          if (r?.asset) { got = await assetToFile(r.asset.url, dir, name); credits.push(r.credit); }
        } catch (e) { await log(`› صورة ويكيبيديا «${n.wiki}»: ${e instanceof Error ? e.message.slice(0, 100) : e}`); }
      }
      if (!got && n.query) {
        try {
          const orient = plan.h > plan.w ? "portrait" : "landscape";
          let query = n.query;
          let found = await searchStockPhotos(query, 1, orient);
          let item: StockPhoto | undefined = found.items[0];
          // The picture editor looks before anything is imported; one better search when nothing fits.
          if (look && briefs && found.items.length > 1) {
            try {
              let c = await choosePhoto(found.items, query, briefs(n.shot), look);
              if (c.pick < 0 && c.better) {
                query = c.better;
                found = await searchStockPhotos(query, 1, orient);
                c = found.items.length ? await choosePhoto(found.items, query, briefs(n.shot), look) : { pick: -1 };
                await log(`› محرر الصور: «${n.query}» لا يناسب — جرّب «${query}»`);
              }
              item = c.pick >= 0 ? found.items[c.pick] : found.items[0];
            } catch (e) { await log(`› محرر الصور لم يعمل: ${e instanceof Error ? e.message.slice(0, 80) : e}`); }
          }
          if (item) { const imp = await importStockPhoto(item, { query, userId }); got = await assetToFile(imp.asset.url, dir, name); credits.push(item.credit); }
        } catch (e) { await log(`› صورة مجانية «${n.query}»: ${e instanceof Error ? e.message.slice(0, 100) : e}`); }
      }
      if (!got && n.query) {
        try {
          const ov = await openverseImage(n.query, plan.h > plan.w ? "portrait" : "landscape", dir, name);
          if (ov) { got = { file: ov.file, rel: ov.rel }; credits.push(ov.credit); }
        } catch (e) { await log(`› Openverse «${n.query}»: ${e instanceof Error ? e.message.slice(0, 80) : e}`); }
      }
      if (!got) {
        if (type === "photo" && plan.look === "illustrated" && n.shot > 0) { shot.dropped = true; await log(`› لا صورة حرة لـ «${n.wiki ?? n.query ?? "?"}» — يبقى المشهد السابق مكانها`); }
        else if (type === "photo") { shot.type = "dark"; await log(`› لا صورة لـ «${n.wiki ?? n.query ?? "?"}» — مشهد داكن بدلها`); }
        continue;
      }
      shot.img = got.rel;
      shot.cut = null;
      shot.depth = null;
      // A real depth map turns the still into a 2.5D camera move; the flat cutout is only the fallback.
      if (type === "photo") {
        const out = join(dir, "a", `${name}_depth.png`);
        if (await depthMap(got.file, out)) shot.depth = `/a/${name}_depth.png`;
        else await log("› العمق ثلاثي الأبعاد لم يعمل لهذه الصورة — حركة مسطحة");
      }
      if (n.cutout && !shot.depth) {
        const out = join(dir, "a", `${name}_cut.png`);
        if (await cutout(got.file, out)) shot.cut = `/a/${name}_cut.png`;
      }
    }
  }
  // A photo with no free picture in a drawn episode: the shot before it simply stays on (no dark hole).
  dropShots(plan);
  return credits;
}

/** Once the finished file is written, the silent picture and the sound stems go at once (they are the bulk of the disk an episode takes while it is made). */
async function dropParts(dir: string) {
  if (!existsSync(join(dir, "final.mp4"))) return;
  for (const f of ["silent.mp4", "mix.wav", "bed.wav", "voice.wav", "voice0.wav"]) await unlink(join(dir, f)).catch(() => undefined);
}

/** Removes shots marked "dropped"; the shot before each one runs on to its end. */
export function dropShots(plan: { shots: Record<string, unknown>[] }) {
  for (let k = plan.shots.length - 1; k > 0; k--) {
    if (!plan.shots[k].dropped) continue;
    // The board stays only as long as its lesson needs: after a lesson the next shot comes in early instead.
    const next = plan.shots[k + 1];
    if (plan.shots[k - 1].lesson && next && !next.dropped) { next.start = plan.shots[k].start; if (plan.shots[k].transition === "ink") next.transition = "ink"; }
    else plan.shots[k - 1].end = plan.shots[k].end;
    plan.shots.splice(k, 1);
  }
  for (const s of plan.shots) if (s.dropped) { s.type = "dark"; delete s.dropped; }
}

/* ------------------------------------------------------------------ sound */

export async function mix(dir: string, files: string[], starts: number[], cues: Cue[], duration: number, mood: string) {
  const { wav } = await designSoundtrack({ durationSec: duration, cues, mood: (mood as never) ?? "epic", seed: 1979 });
  await writeFile(join(dir, "bed.wav"), wav);
  const voice = await voiceTrack(dir, files, starts, duration);
  const parts = [
    `[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,highpass=f=70,acompressor=threshold=0.12:ratio=3:attack=5:release=120,volume=1.35[voice]`,
    `[voice]asplit=2[vo][key]`,
    `[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=0.75[bed]`,
    `[bed][key]sidechaincompress=threshold=0.04:ratio=6:attack=20:release=350[ducked]`,
    `[vo][ducked]amix=inputs=2:normalize=0,atrim=0:${duration},loudnorm=I=-14:TP=-2:LRA=9,aresample=48000,alimiter=limit=0.72:level=0[out]`,
  ];
  await run("ffmpeg", ["-y", "-v", "error", "-i", voice, "-i", join(dir, "bed.wav"), "-filter_complex", parts.join(";"), "-map", "[out]", "-ar", "48000", join(dir, "mix.wav")], { maxBuffer: 16 * 1024 * 1024 });
  // An hour of uncompressed sound is gigabytes: the parts go as soon as the mix exists.
  await unlink(voice).catch(() => undefined);
  await unlink(join(dir, "bed.wav")).catch(() => undefined);
}

/**
 * The narration as one track: each line placed at its start. A long episode has hundreds of lines — one ffmpeg call
 * with all of them overflows the Windows command line — so they are laid in groups, then the groups are summed.
 */
export async function voiceTrack(dir: string, files: string[], starts: number[], duration: number) {
  const group = 60;
  const groups: { file: string; at: number }[] = [];
  for (let g = 0; g * group < files.length; g++) {
    const part = files.slice(g * group, (g + 1) * group);
    const at = starts[g * group];
    const inputs: string[] = [];
    const parts: string[] = [];
    part.forEach((f, k) => {
      inputs.push("-i", f);
      // Each group spans only its own stretch of the film (a full-length track per group filled the disk).
      const ms = Math.round((starts[g * group + k] - at) * 1000);
      parts.push(`[${k}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,adelay=${ms}|${ms}[v${k}]`);
    });
    parts.push(`${part.map((_, k) => `[v${k}]`).join("")}amix=inputs=${part.length}:normalize=0:duration=longest[out]`);
    // 60 lines keep the command near 12 KB, well under Windows' 32 KB (and no filter-script option, whose
    // spelling differs between ffmpeg 6 and 7+).
    const out = join(dir, `voice${g}.wav`);
    await run("ffmpeg", ["-y", "-v", "error", ...inputs, "-filter_complex", parts.join(";"), "-map", "[out]", "-c:a", "pcm_s16le", "-ar", "48000", out], { maxBuffer: 16 * 1024 * 1024 });
    groups.push({ file: out, at });
  }
  const out = join(dir, "voice.wav");
  const inputs = groups.flatMap(x => ["-i", x.file]);
  const parts = groups.map((x, k) => { const ms = Math.round(x.at * 1000); return `[${k}:a]adelay=${ms}|${ms}[g${k}]`; });
  parts.push(`${groups.map((_, k) => `[g${k}]`).join("")}amix=inputs=${groups.length}:normalize=0:duration=longest,apad=whole_dur=${duration},atrim=0:${duration}[out]`);
  await run("ffmpeg", ["-y", "-v", "error", ...inputs, "-filter_complex", parts.join(";"), "-map", "[out]", "-c:a", "pcm_s16le", "-ar", "48000", out], { maxBuffer: 16 * 1024 * 1024 });
  for (const x of groups) await unlink(x.file).catch(() => undefined);
  return out;
}

/* ------------------------------------------------------------------ the job */

/** One video at a time: a recorder and Whisper on the same machine at once would slow both to a crawl. */
let chain: Promise<void> = Promise.resolve();
let waiting = 0;

export async function startCinemaJob(input: { idea: string; script?: CinemaScript; options: CinemaJob["options"]; userId: number | null; write?: (job: CinemaJob) => Promise<CinemaScript> }) {
  const id = `${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const job: CinemaJob = { id, idea: input.idea, status: "queued", progress: 0, log: [], options: input.options, script: input.script, createdAt: now, updatedAt: now };
  if (waiting || running.size) job.log.push(`${now.slice(11, 19)} › في الطابور (${waiting + running.size} قبله)`);
  await save(job);
  waiting++;
  chain = chain.then(async () => {
    waiting--;
    running.add(id);
    job.status = input.script ? "voicing" : "writing";
    await runJob(job, input.userId, input.write)
      .catch(async e => {
        job.status = "failed";
        job.error = e instanceof Error ? e.message : String(e);
        await say(job, `✗ ${job.error.slice(0, 300)}`).catch(() => undefined);
      })
      .finally(() => running.delete(id));
  });
  return { id };
}

async function engineFor(job: CinemaJob): Promise<CodeAgentEngine | null> {
  if (job.options.engine) return job.options.engine;
  const e = await agentEngines();
  return e.claudeCode ? "claude-code" : e.api ? "api" : null;
}

async function runJob(job: CinemaJob, userId: number | null, write?: (job: CinemaJob) => Promise<CinemaScript>) {
  const dir = jobDir(job.id);
  if (!job.script) {
    if (!write) throw new Error("لا سكربت ولا مخرج");
    await say(job, "› المخرج يكتب التعليق ويختار لقطة لكل جملة…");
    job.script = cinemaScriptSchema.parse(await write(job));
    await say(job, `✓ «${job.script.title}» — ${job.script.lines.length} جملة`);
  }
  const engine = await engineFor(job);
  const askText = (system: string, prompt: string, what: string) => ask(engine!, system, prompt, { id: 0, userId, what, refType: "cinema" });
  // Fact gate: on by default for written scripts, before a single word is voiced.
  if (engine && job.options.facts !== false && !job.facts) {
    job.status = "checking";
    await say(job, "› بوابة الحقائق: كل رقم واسم وجواب يُقارن بمقال ويكيبيديا…");
    try {
      const checked = await factCheck(job.script, askText, l => say(job, l));
      job.script = checked.script;
      job.facts = checked.report;
      if (checked.report.fixed) await say(job, "✓ السكربت صُحّح من المصادر");
    } catch (e) {
      await say(job, `› بوابة الحقائق لم تكتمل: ${e instanceof Error ? e.message.slice(0, 140) : e}`);
    }
  }
  // Places the pen has no ready kind for are painted in code now (written, painted, checked), before any voicing.
  if ((job.script.backdrops ?? []).some(b => b.draw?.kind === "custom" && !b.draw.code?.trim())) {
    job.status = "painting";
    job.script = await paintCustomBackdrops(job.script, engine ? (system, prompt, what, images) => ask(engine, system, prompt, { id: 0, userId, what, refType: "cinema" }, images) : null, l => say(job, l));
  }
  const script = cinemaScriptSchema.parse({ ...job.script, format: job.options.format, voice: job.options.voice || job.script.voice, music: job.options.music || job.script.music, ...(job.options.series && ILLUSTRATED_SERIES.includes(job.options.series) ? { look: "illustrated" } : job.options.series ? { look: "clean" } : {}) });
  job.script = script;
  // An illustrated episode waits for its painted backdrops before spending time on the voice and the frames.
  const used = sceneBackdropsUsed(script);
  const bgKey = backdropKey(script.title);
  const missing = used.filter(id => !episodeBackdrop(bgKey, id));
  if (missing.length) {
    await mkdir(episodeBackdropDir(bgKey), { recursive: true });
    const byId = new Map((script.backdrops ?? []).map(b => [b.id, b.prompt]));
    const list = missing.map(id => ({ id, prompt: `${BACKDROP_STYLE} ${byId.get(id) ?? id.replace(/-/g, " ")}` }));
    await writeFile(join(episodeBackdropDir(bgKey), "needed.json"), JSON.stringify(list, null, 1));
    job.backdropsNeeded = list.length;
    throw new Error(`تحتاج الحلقة ${list.length} خلفية مرسومة من ${used.length} — قائمتها في output/cinema-bg/${bgKey}/needed.json؛ ضع الصور بنفس الأسماء ثم «أعد»`);
  }
  job.status = "voicing";
  await say(job, "› الصوت الوثائقي جملة جملة مع توقيت كل كلمة…");
  const voice = await voiceLines(script, dir);
  // The film keeps the voice it was really spoken in, so corrections made later (revoice-line, fix-voice) match it.
  if (voice.voice && voice.voice !== script.voice) job.script = { ...job.script, voice: voice.voice };
  await say(job, voice.engine === "kokoro" ? `✓ الصوت جاهز محليًا (Kokoro ${script.voice?.slice(7)})` : voice.engine.startsWith("edge") ? `✓ الصوت جاهز (${script.voice || "ar-SA-HamedNeural"})${voice.engine.slice(4)}` : `› بلا صوت — ${voice.engine}`);
  const plan = prepareDrawnBackdrops(compileCinema(script, voice.timings));
  job.status = "pictures";
  await say(job, `› ${plan.shots.length} لقطة في ${plan.duration.toFixed(1)} ث — يجلب الصور والبلدان ويفصل الأشخاص عن خلفياتهم…`);
  // Which line each shot plays under, so the picture editor knows what the narrator is saying.
  const briefs = (k: number): PhotoBrief => {
    const sh = plan.shots[k] as { start: number; type: string; question?: string; options?: string[]; answer?: number };
    let li = 0;
    for (let i = 0; i < plan.lineStarts.length; i++) if (plan.lineStarts[i] <= sh.start + 0.01) li = i;
    return { say: script.lines[li]?.say ?? "", quiz: sh.type === "quiz" ? { question: sh.question ?? "", options: sh.options ?? [], answer: sh.answer ?? 0 } : undefined };
  };
  const look: AskImages | undefined = engine ? (system, prompt, what, images) => ask(engine, system, prompt, { id: 0, userId, what, refType: "cinema" }, images) : undefined;
  const credits = await resolveNeeds(plan, dir, userId, l => say(job, l), briefs, look, backdropKey(script.title));
  const { needs: _n, cues, lineStarts, ...page } = plan;
  // A long horizontal film is recorded at 24 frames a second (the cinema rate; drawn pictures lose nothing, and the
  // recording takes a fifth less time); reels and short videos keep 30. CINEMA_FPS overrides. Kept in plan.json so a
  // later patch records its stretches at the same rate.
  const fps = Number(process.env.CINEMA_FPS) || (script.format === "16:9" && plan.duration > 600 ? 24 : 30);
  await writeFile(join(dir, "plan.json"), JSON.stringify({ ...page, fps }));
  job.status = "recording";
  job.progress = 0;
  await say(job, "› يرسم الفيديو إطارًا إطارًا…");
  const size = CINEMA_SIZE[script.format];
  let lastSaved = Date.now();
  const rec = await recordCinema({
    dir, width: size.w, height: size.h, fps,
    onProgress: (d, t) => {
      job.progress = Math.round((d / t) * 100);
      if (Date.now() - lastSaved > 3000) { lastSaved = Date.now(); void save(job); }
    },
  });
  if (rec.errors.length) await say(job, `› ملاحظات الصفحة: ${rec.errors.slice(0, 2).join(" | ").slice(0, 200)}`);
  job.status = "mixing";
  await say(job, "› الموسيقى والمؤثرات على نفس الإيقاع، تحت الصوت…");
  await mix(dir, voice.files, lineStarts, cues as Cue[], plan.duration, script.music);
  const final = join(dir, "final.mp4");
  await run("ffmpeg", ["-y", "-v", "error", "-i", join(dir, "silent.mp4"), "-i", join(dir, "mix.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", final]);
  await dropParts(dir);
  await run("ffmpeg", ["-y", "-v", "error", "-ss", String(Math.min(2.5, plan.duration / 3)), "-i", final, "-frames:v", "1", "-q:v", "3", join(dir, "poster.jpg")]);
  if (credits.length) await writeFile(join(dir, "credits.txt"), [...new Set(credits)].join("\n"));
  const defaultVoice = script.lang === "en" ? "en-US-AndrewNeural" : "ar-SA-HamedNeural";
  await writeRights(dir, { voice: voice.engine === "kokoro" ? script.voice! : script.voice && !script.voice.startsWith("kokoro:") ? script.voice : defaultVoice, credits: [...new Set(credits)], libs: ["three.js (MIT)", "postprocessing (Zlib)", "topojson-client (ISC)", "GSAP (GreenSock standard no-charge licence)", "Rough.js (MIT)", "Vivus (MIT)"] });
  job.lineStarts = lineStarts;
  await finishJob(job, { dir, script, shots: plan.shots, duration: plan.duration, lineStarts, voiceFiles: voice.files, credits, userId, engine });
}

/** The last stage: quality check (voice heard again, file measured, critic watches), publish package, then done. */
async function finishJob(job: CinemaJob, o: { dir: string; script: CinemaScript; shots: Record<string, unknown>[]; duration: number; lineStarts: number[]; voiceFiles: string[]; credits: string[]; userId: number | null; engine: CodeAgentEngine | null }) {
  const { dir, script, lineStarts, credits, userId, engine } = o;
  const plan = { shots: o.shots, duration: o.duration };
  const voice = { files: o.voiceFiles };
  const final = join(dir, "final.mp4");
  const askText = (system: string, prompt: string, what: string) => ask(engine!, system, prompt, { id: 0, userId, what, refType: "cinema" });
  if (job.options.review !== false) {
    job.status = "reviewing";
    await say(job, "› الفحص الأخير: يسمع الصوت من جديد، يقيس الملف، والناقد يشاهد لقطة من كل مشهد…");
    let best: Buffer | undefined;
    try {
      const voiceQc = await voiceCheck(script, voice.files, (f, lang) => transcribeLocal(f, lang === "ar" ? "arabic" : "english"));
      const fileQc = await fileCheck(final);
      const visual = engine
        ? await visualCheck(final, dir, plan.shots as { type: string; start: number; end: number }[], (system, prompt, what, images) => ask(engine, system, prompt, { id: 0, userId, what, refType: "cinema" }, images))
        : { skipped: "لا عقل متاح" };
      const v = verdictOf(voiceQc, fileQc, visual, plan.duration);
      job.qc = { verdict: v.verdict, notes: v.notes, voice: voiceQc, file: fileQc, visual, at: new Date().toISOString() };
      await writeFile(join(dir, "qc.json"), JSON.stringify(job.qc, null, 1));
      await say(job, `${v.verdict === "pass" ? "✓" : "›"} الفحص: ${v.verdict === "pass" ? "سليم" : v.verdict === "check" ? `${v.notes.length} ملاحظة تستحق نظرة` : "يحتاج إصلاحًا"}${"average" in visual ? ` — الناقد ${visual.average}/10` : ""}`);
      if ("frames" in visual && visual.frames.length) {
        // The thumbnail wants a picture (photo, globe, flag…), not a text card, when the video has one.
        const pictures = visual.frames.filter(f => ["photo", "scene", "globe", "flag", "launch", "assemble"].includes(f.shot) && f.score >= 6);
        const top = [...(pictures.length ? pictures : visual.frames)].sort((a, b) => b.score - a.score)[0];
        const k = visual.frames.indexOf(top);
        best = await readFile(join(dir, `qc${k}.jpg`)).catch(() => undefined);
        // The thumbnail is built on the shot's own photo when it has one (a video frame already carries the
        // video's words, which would fight the thumbnail's), otherwise on a bigger frame than the critic's copy.
        const shot = (plan.shots as { start: number; end: number; img?: string; type: string }[]).find(sh => top.t >= sh.start && top.t < sh.end);
        const photo = shot?.type === "photo" && shot?.img && !/\.svg$/i.test(shot.img) ? join(dir, shot.img.replace(/^\//, "")) : null;
        try {
          if (photo && existsSync(photo)) {
            await run("ffmpeg", ["-y", "-v", "error", "-i", photo, "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720", "-q:v", "2", join(dir, "best.jpg")]);
          } else {
            await run("ffmpeg", ["-y", "-v", "error", "-ss", String(top.t), "-i", final, "-frames:v", "1", "-vf", "scale=1280:-2", "-q:v", "2", join(dir, "best.jpg")]);
          }
          best = await readFile(join(dir, "best.jpg"));
        } catch { /* keep the small one */ }
      }
      for (let k = 0; k < 24; k++) await unlink(join(dir, `qc${k}.jpg`)).catch(() => undefined);
    } catch (e) {
      await say(job, `› الفحص الأخير لم يكتمل: ${e instanceof Error ? e.message.slice(0, 160) : e}`);
    }
    if (engine) {
      try {
        job.package = await writePackage({ dir, script, lineStarts, duration: plan.duration, sources: job.facts?.sources ?? [], credits, bestFrame: best ?? (await readFile(join(dir, "poster.jpg")).catch(() => undefined)), ask: askText });
        await say(job, `✓ حزمة النشر: «${job.package.title}»${job.package.thumbnail ? " + صورة مصغّرة" : ""}`);
      } catch (e) {
        await say(job, `› حزمة النشر لم تُكتب: ${e instanceof Error ? e.message.slice(0, 140) : e}`);
      }
    }
  }
  // Keep only the finished reel: the silent picture and the stems are big and can be made again.
  for (const f of ["silent.mp4", "mix.wav", "bed.wav", "voice.wav", "voice0.wav"]) await unlink(join(dir, f)).catch(() => undefined);
  job.video = `/api/output/cinema/${job.id}/final.mp4`;
  job.poster = `/api/output/cinema/${job.id}/poster.jpg`;
  job.status = "done";
  job.progress = 100;
  await say(job, "✓ جاهز");
}

/**
 * Finishes a job whose video was made but whose last stage (check + package) was cut off, e.g. the computer slept:
 * line starts come from the job, or from the voice files when an older job did not keep them.
 */
/** Where the sound starts and stops inside a voice clip (its lead-in and tail silences). */
export async function clipBounds(file: string) {
  const r = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "silencedetect=noise=-45dB:d=0.03", "-f", "null", "-"], { maxBuffer: 4 * 1024 * 1024 }).catch(e => ({ stdout: "", stderr: String((e as { stderr?: string }).stderr ?? "") }));
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const dur = Number(stdout.trim()) || 0;
  const starts = [...r.stderr.matchAll(/silence_start: ([\d.]+)/g)].map(m => +m[1]);
  const ends = [...r.stderr.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);
  const lead = starts[0] !== undefined && starts[0] < 0.02 && ends[0] !== undefined ? ends[0] : 0;
  const tailStart = starts.length && starts[starts.length - 1] > dur - 1.5 && (ends.length < starts.length || ends[ends.length - 1] >= dur - 0.12) ? starts[starts.length - 1] : dur;
  return { lead, spoken: tailStart, dur };
}

/**
 * Finishes a job that was recorded but failed while mixing (the voice word timings were not kept): each line's start
 * is found again from the subtitles in plan.json (anchored line by line, so no drift), the cues from the plan's own
 * times, then mix, final file, credits and the usual check + package.
 */
export async function resumeCinemaMix(id: string, userId: number | null = null, scriptOverride?: CinemaScript) {
  const job = await getCinemaJob(id);
  if (!job?.script) throw new Error("لا سكربت لهذا الفيديو");
  const dir = jobDir(id);
  if (!existsSync(join(dir, "silent.mp4"))) throw new Error("لا تسجيل صامت لهذا الفيديو");
  // A job saved before the draw-sharing fix holds prepared map highlights in its script: the episode file is passed instead.
  const script = cinemaScriptSchema.parse({ ...(scriptOverride ?? job.script), format: job.script.format });
  job.script = script;
  const page = JSON.parse(await readFile(join(dir, "plan.json"), "utf8")) as { shots: Record<string, unknown>[]; texts: Record<string, unknown>[]; subs?: { a: number }[]; duration: number };
  const files = script.lines.map((_, i) => join(dir, `line${i}.mp3`));
  const subs = (page.subs ?? []).map(x => x.a).sort((a, b) => a - b);
  const lineStarts: number[] = [];
  let t = 0.35, prevSpoken = 0;
  for (let i = 0; i < files.length; i++) {
    const b = await clipBounds(files[i]);
    const est = i === 0 ? t : lineStarts[i - 1] + prevSpoken + (script.lines[i].pause ?? 0.3);
    // The subtitle that opens this line starts where its first word does.
    let best = -1, gap = 1e9;
    for (const a of subs) { if (a < est + b.lead - 0.6) continue; if (a > est + b.lead + 1.2) break; const g = Math.abs(a - (est + b.lead)); if (g < gap) { gap = g; best = a; } }
    lineStarts.push(+(best >= 0 ? best - b.lead : est).toFixed(3));
    prevSpoken = b.spoken;
  }
  job.status = "mixing";
  await say(job, "› يُكمل المزج من التسجيل المحفوظ…");
  await mix(dir, files, lineStarts, cuesOfPlan(page) as Cue[], page.duration, script.music);
  const final = join(dir, "final.mp4");
  await run("ffmpeg", ["-y", "-v", "error", "-i", join(dir, "silent.mp4"), "-i", join(dir, "mix.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", final]);
  await dropParts(dir);
  await run("ffmpeg", ["-y", "-v", "error", "-ss", String(Math.min(2.5, page.duration / 3)), "-i", final, "-frames:v", "1", "-q:v", "3", join(dir, "poster.jpg")]);
  // Credits of the pictures, gathered again (the library keeps them, so nothing is fetched twice).
  const again = prepareDrawnBackdrops(compileCinema(script, script.lines.map(l => estimateTiming(l.say))));
  const tmp = join(dir, "credits-tmp");
  const credits = await resolveNeeds(again, tmp, userId, l => say(job, l)).catch(() => [] as string[]);
  await rm(tmp, { recursive: true, force: true }).catch(() => undefined);
  if (credits.length) await writeFile(join(dir, "credits.txt"), [...new Set(credits)].join("\n"));
  await writeRights(dir, { voice: script.voice || (script.lang === "en" ? "en-US-AndrewNeural" : "ar-SA-HamedNeural"), credits: [...new Set(credits)], libs: ["three.js (MIT)", "postprocessing (Zlib)", "topojson-client (ISC)", "GSAP (GreenSock standard no-charge licence)", "Rough.js (MIT)", "Vivus (MIT)"] });
  job.lineStarts = lineStarts;
  job.error = undefined;
  await finishJob(job, { dir, script, shots: page.shots, duration: page.duration, lineStarts, voiceFiles: files, credits, userId, engine: await engineFor(job) });
  return job;
}

export async function resumeCinemaReview(id: string, userId: number | null = null) {
  const job = await getCinemaJob(id);
  if (!job?.script) throw new Error("لا سكربت لهذا الفيديو");
  const dir = jobDir(id);
  if (!existsSync(join(dir, "final.mp4"))) throw new Error("لا فيديو نهائي بعد");
  const page = JSON.parse(await readFile(join(dir, "plan.json"), "utf8")) as { shots: Record<string, unknown>[]; duration: number };
  const files = job.script.lines.map((_, i) => join(dir, `line${i}.mp3`));
  let lineStarts = job.lineStarts;
  if (!lineStarts?.length) {
    lineStarts = [];
    let t = 0.35;
    for (let i = 0; i < files.length; i++) {
      if (i > 0) t += job.script.lines[i - 1].pause ?? 0.3;
      lineStarts.push(+t.toFixed(3));
      const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", files[i]]);
      t += Math.max(0.3, Number(stdout.trim()) - 0.15);
    }
  }
  const credits = existsSync(join(dir, "credits.txt")) ? (await readFile(join(dir, "credits.txt"), "utf8")).split("\n").filter(Boolean) : [];
  job.status = "reviewing";
  await save(job);
  await finishJob(job, { dir, script: job.script, shots: page.shots, duration: page.duration, lineStarts, voiceFiles: files, credits, userId, engine: await engineFor(job) });
  return job;
}

/** Copies a finished reel somewhere the owner keeps videos (Windows: Videos\ReellllLocaL). */
export async function exportCinema(id: string, to: string) {
  await copyFile(join(jobDir(id), "final.mp4"), to);
}
