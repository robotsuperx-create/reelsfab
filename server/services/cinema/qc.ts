/**
 * Quality gates after a cinema video is made: the narration is heard again by Whisper and compared word by word with
 * the script (names and numbers a voice can mispronounce), the file is measured (black or frozen stretches,
 * loudness, audio/picture length), a critic looks at one frame per shot, and every outside asset is logged with its
 * licence. The verdict never blocks the video — it tells the owner what to look at before publishing.
 */
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { wordKey, type CinemaScript } from "../../../shared/cinema";
import { extractJsonObject } from "../../../shared/code-craft/storyboard";

const run = promisify(execFile);

export type VoiceCheck = { wer: number; misses: { line: number; expected: string; heard: string }[]; engine: string } | { skipped: string };
export type FileCheck = { duration: number; audioDuration: number; lufs: number | null; truePeak: number | null; black: { start: number; end: number }[]; frozen: { start: number; end: number }[]; silent: { start: number; end: number }[] };
export type VisualCheck = { average: number; frames: { t: number; shot: string; score: number; note: string }[] } | { skipped: string };
export type QcReport = { verdict: "pass" | "check" | "fail"; notes: string[]; voice: VoiceCheck; file: FileCheck; visual: VisualCheck; at: string };

/* ------------------------------------------------------------------ voice: does the audio say the script? */

/** Word-level alignment (Levenshtein on word keys): which script words were heard as something else, or not at all. */
export function alignWords(expected: string[], heard: string[]) {
  const a = expected.map(wordKey), b = heard.map(wordKey);
  const eq = (x: string, y: string) => x === y || nearArabic(x, y);
  const n = a.length, m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (eq(a[i - 1], b[j - 1]) ? 0 : 1));
  const wrong: { i: number; heard: string }[] = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (eq(a[i - 1], b[j - 1]) && d[i][j] === d[i - 1][j - 1]) { i--; j--; continue; }
    if (d[i][j] === d[i - 1][j - 1] + 1) { wrong.push({ i: i - 1, heard: heard[j - 1] }); i--; j--; }
    else if (d[i][j] === d[i - 1][j] + 1) { wrong.push({ i: i - 1, heard: "—" }); i--; }
    else j--;
  }
  while (i > 0) { wrong.push({ i: i - 1, heard: "—" }); i--; }
  return { wer: n ? d[n][m] / n : 0, wrong: wrong.reverse() };
}

/**
 * Arabic as a listener (and Whisper) hears it: ظ/ض and ذ/ز sound alike, hamza seats fold, and the model often
 * drops or adds one letter of a long word (a shadda, a prefix و/ب/ل). Close spellings of the same word pass.
 */
const AR = /[\u0600-\u06ff]/;
const arEar = (k: string) => k.replace(/ظ/g, "ض").replace(/ذ/g, "ز").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "");
function lev(x: string, y: string) {
  const d = Array.from({ length: x.length + 1 }, (_, i) => [i, ...Array(y.length).fill(0)]);
  for (let j = 1; j <= y.length; j++) d[0][j] = j;
  for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
  return d[x.length][y.length];
}
export function nearArabic(x: string, y: string) {
  if (!AR.test(x) || !AR.test(y)) return false;
  const a = arEar(x), b = arEar(y);
  if (a === b) return true;
  const n = Math.min(a.length, b.length);
  return n >= 3 && lev(a, b) <= (n >= 5 ? 2 : 1);
}

/** Numbers in words and digits are the same thing to a listener: "274" said as "two hundred seventy-four" is fine. */
const SMALL = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const NUMWORD = /^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|trillion|and|percent|point)$/;
/**
 * Arabic number words (after wordKey: no vowels, ا for hamza, ه for ة), with "و" (and) and "ال" (the) in front. Whisper
 * writes a spoken year as one figure ("ألفٍ وتسعِمئةٍ واثنين وثمانين" → "1982"), which used to read as four misses and
 * filled the list before the film's real slips were reached.
 */
const ARNUM = new Set(("واحد واحده اثنان اثنين اثنتان اثنتين ثلاث ثلاثه اربع اربعه خمس خمسه ست سته سبع سبعه ثمان ثماني ثمانيه تسع تسعه عشر عشره " +
  "احد احدي عشرون عشرين ثلاثون ثلاثين اربعون اربعين خمسون خمسين ستون ستين سبعون سبعين ثمانون ثمانين تسعون تسعين " +
  "مئه مائه مئتان مئتين مايتان ثلاثمئه اربعمئه خمسمئه ستمئه سبعمئه ثمانمئه تسعمئه ثلاثمائه اربعمائه خمسمائه ستمائه سبعمائه ثمانمائه تسعمائه " +
  "الف الفا الفين الفان الاف مليون ملايين مليار مليارات بالمئه بالمائه").split(" "));
export function arabicNumberWord(k: string) {
  const w = wordKey(k);
  return [w, w.replace(/^و/, ""), w.replace(/^ال/, ""), w.replace(/^وال/, ""), w.replace(/^و?ب?ال?/, "")].some(x => ARNUM.has(x));
}
/** British and American spellings are the same word to the ear. */
const us = (k: string) => k.replace(/ise/g, "ize").replace(/our/g, "or").replace(/tre(s?)$/, "ter$1").replace(/ll/g, "l");
/** Words as a listener hears them: "385,000" → "385000", "two-thirds" → "two" "thirds", Whisper's ",000" glued back. */
export function speechTokens(text: string) {
  const out: string[] = [];
  for (const raw of text.replace(/(\d),(?=\d{3}\b)/g, "$1").split(/[\s\-–—]+/)) {
    if (!raw) continue;
    if (/^[,.]\d+/.test(raw) && out.length && /\d$/.test(out[out.length - 1])) { out[out.length - 1] += raw.replace(/^,/, ""); continue; }
    if (wordKey(raw)) out.push(raw);
  }
  return out;
}
function spokenEq(exp: string, heard: string) {
  const e = wordKey(exp), h = wordKey(heard);
  if (e === h || us(e) === us(h) || nearArabic(e, h)) return true;
  // "a hundred" written as words and heard as "100" (or the reverse) is the same thing said.
  if ((/\d/.test(h) && (NUMWORD.test(e) || arabicNumberWord(exp))) || (/\d/.test(e) && (NUMWORD.test(h) || arabicNumberWord(heard)))) return true;
  if (/^\d+$/.test(e) && SMALL[Number(e)] === h) return true;
  if (/^\d+$/.test(h) && SMALL[Number(h)] === e) return true;
  return false;
}

export async function voiceCheck(script: CinemaScript, files: string[], transcribe: (file: string, lang: string) => Promise<{ word: string }[]>): Promise<VoiceCheck> {
  const misses: { line: number; expected: string; heard: string }[] = [];
  let errors = 0, total = 0;
  for (let k = 0; k < files.length; k++) {
    const expected = speechTokens(script.lines[k].say);
    let heard: string[];
    try {
      heard = speechTokens((await transcribe(files[k], script.lang)).map(w => w.word.trim()).join(" "));
    } catch (e) {
      return { skipped: `Whisper: ${e instanceof Error ? e.message.slice(0, 120) : e}` };
    }
    const { wrong } = alignWords(expected, heard);
    // A number said in words and written by Whisper as one figure: the other words of that number come out "missing".
    const figures = heard.some(h => /\d/.test(h));
    const real = wrong.filter(w => !spokenEq(expected[w.i], w.heard) && !(figures && arabicNumberWord(expected[w.i]) && (w.heard === "—" || /\d/.test(w.heard))));
    errors += real.length;
    total += expected.length;
    // Names and numbers matter; a dropped "the" does not.
    for (const w of real) {
      const word = expected[w.i];
      if (/\d/.test(word) || /^[A-Z\u0600-\u06FF]/.test(word) || wordKey(word).length >= 6) misses.push({ line: k + 1, expected: word, heard: w.heard });
    }
  }
  return { wer: total ? +(errors / total).toFixed(3) : 0, misses: misses.slice(0, 300), engine: "whisper" };
}

/* ------------------------------------------------------------------ the file */

const ranges = (log: string, a: RegExp, b: RegExp) => {
  const starts = [...log.matchAll(a)].map(m => Number(m[1]));
  const ends = [...log.matchAll(b)].map(m => Number(m[1]));
  return starts.map((s, k) => ({ start: +s.toFixed(2), end: +(ends[k] ?? s).toFixed(2) }));
};

export async function fileCheck(file: string): Promise<FileCheck> {
  const probe = async (stream: string) => {
    const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", stream, "-show_entries", "stream=duration", "-of", "csv=p=0", file]);
    return Number(stdout.trim().split("\n")[0]) || 0;
  };
  const fmt = async () => {
    const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
    return Number(stdout.trim()) || 0;
  };
  // A copied video stream often carries no duration of its own; the container's is then the picture's length.
  const duration = (await probe("v:0")) || (await fmt()), audioDuration = (await probe("a:0")) || duration;
  const { stderr } = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", file,
    "-filter_complex", "[0:v]fps=6,scale=320:-2,blackdetect=d=1.0:pix_th=0.06,freezedetect=n=0.002:d=4[v];[0:a]ebur128=peak=true,silencedetect=n=-50dB:d=2.5[a]",
    "-map", "[v]", "-map", "[a]", "-f", "null", "-"], { maxBuffer: 64 * 1024 * 1024 });
  const lufs = /I:\s+(-?[\d.]+) LUFS/.exec(stderr.slice(stderr.lastIndexOf("Summary:")));
  const peak = /Peak:\s+(-?[\d.]+) dBFS/.exec(stderr.slice(stderr.lastIndexOf("Summary:")));
  return {
    duration: +duration.toFixed(2),
    audioDuration: +audioDuration.toFixed(2),
    lufs: lufs ? Number(lufs[1]) : null,
    truePeak: peak ? Number(peak[1]) : null,
    black: ranges(stderr, /black_start:([\d.]+)/g, /black_end:([\d.]+)/g),
    frozen: ranges(stderr, /freeze_start: ([\d.]+)/g, /freeze_end: ([\d.]+)/g),
    silent: ranges(stderr, /silence_start: ([\d.]+)/g, /silence_end: ([\d.]+)/g),
  };
}

/* ------------------------------------------------------------------ the critic */

export type AskImages = (system: string, prompt: string, what: string, images: Buffer[]) => Promise<string>;

export async function visualCheck(file: string, dir: string, shots: { type: string; start: number; end: number }[], ask: AskImages): Promise<VisualCheck> {
  // One frame in the middle of each shot (at most 24, evenly spread), small enough to send in batches.
  const all = shots.filter(s => s.end - s.start > 0.6);
  const pick = all.length <= 24 ? all : Array.from({ length: 24 }, (_, k) => all[Math.floor((k * all.length) / 24)]);
  const frames: { t: number; shot: string; buf: Buffer }[] = [];
  for (const [k, s] of pick.entries()) {
    const t = +(s.start + Math.min(2.2, (s.end - s.start) * 0.6)).toFixed(2);
    const out = join(dir, `qc${k}.jpg`);
    await run("ffmpeg", ["-y", "-v", "error", "-ss", String(t), "-i", file, "-frames:v", "1", "-vf", "scale=768:-2", "-q:v", "4", out]);
    frames.push({ t, shot: s.type, buf: await readFile(out) });
  }
  const scored: { t: number; shot: string; score: number; note: string }[] = [];
  try {
    for (let k = 0; k < frames.length; k += 8) {
      const batch = frames.slice(k, k + 8);
      const raw = await ask("You are a strict art director reviewing frames of a finished YouTube video. Answer with JSON only.",
        `Score each of these ${batch.length} frames (in order) from 1 to 10 as a frame of a top-quality YouTube documentary/quiz video: readability of any text (cut off? overlapping? too small? spelled wrong?), composition, image quality (blurry, pixelated, watermark, wrong subject, empty screen), polish. Be strict: 9–10 only for frames that look like a top channel.
Shot types in order: ${batch.map(b => b.shot).join(", ")}.
Return {"frames":[{"n":1,"score":7,"note":"<the main problem, or 'ok'>"}]}`, "الناقد البصري", batch.map(b => b.buf));
      const got = (extractJsonObject(raw) as { frames?: { n: number; score: number; note?: string }[] })?.frames ?? [];
      batch.forEach((b, n) => {
        const f = got.find(x => x.n === n + 1);
        scored.push({ t: b.t, shot: b.shot, score: Math.max(1, Math.min(10, Number(f?.score) || 5)), note: String(f?.note ?? "").slice(0, 200) });
      });
    }
  } catch (e) {
    return { skipped: `الناقد: ${e instanceof Error ? e.message.slice(0, 120) : e}` };
  }
  const average = scored.length ? +(scored.reduce((a, f) => a + f.score, 0) / scored.length).toFixed(1) : 0;
  return { average, frames: scored };
}

/* ------------------------------------------------------------------ verdict + rights */

export function verdictOf(voice: VoiceCheck, file: FileCheck, visual: VisualCheck, expected: number): { verdict: QcReport["verdict"]; notes: string[] } {
  const notes: string[] = [];
  let fail = false, check = false;
  if (Math.abs(file.duration - file.audioDuration) > 0.6) { check = true; notes.push(`طول الصوت ${file.audioDuration} ث والصورة ${file.duration} ث`); }
  if (expected && Math.abs(file.duration - expected) > 2) { check = true; notes.push(`المدة ${file.duration} ث والمتوقع ${expected.toFixed(1)} ث`); }
  if (file.lufs != null && (file.lufs < -16.5 || file.lufs > -11.5)) { check = true; notes.push(`مستوى الصوت ${file.lufs} LUFS (المطلوب نحو −14)`); }
  if (file.truePeak != null && file.truePeak > -0.5) { check = true; notes.push(`ذروة الصوت ${file.truePeak} dBFS (قريبة من التشويه)`); }
  for (const b of file.black.slice(0, 3)) { check = true; notes.push(`شاشة سوداء ${b.start}–${b.end} ث`); }
  for (const f of file.frozen.slice(0, 3)) { check = true; notes.push(`صورة مجمّدة ${f.start}–${f.end} ث`); }
  for (const s of file.silent.slice(0, 3)) { check = true; notes.push(`صمت ${s.start}–${s.end} ث`); }
  if ("wer" in voice) {
    if (voice.wer > 0.15) { fail = true; notes.push(`الصوت لا يطابق النص في ${(voice.wer * 100).toFixed(0)}% من الكلمات`); }
    for (const m of voice.misses.slice(0, 6)) { check = true; notes.push(`السطر ${m.line}: «${m.expected}» سُمع «${m.heard}»`); }
  } else notes.push(`فحص الصوت لم يعمل: ${voice.skipped}`);
  if ("average" in visual) {
    if (visual.average < 5.5) { fail = true; notes.push(`الناقد أعطى ${visual.average}/10 في المتوسط`); }
    for (const f of visual.frames.filter(x => x.score <= 5).slice(0, 5)) { check = true; notes.push(`لقطة ${f.shot} عند ${f.t} ث: ${f.score}/10 — ${f.note}`); }
  } else notes.push(`الناقد لم يعمل: ${visual.skipped}`);
  return { verdict: fail ? "fail" : check ? "check" : "pass", notes };
}

/** Every outside thing in the video and the licence it came with. */
export async function writeRights(dir: string, o: { voice: string; credits: string[]; libs: string[] }) {
  const rights = {
    narration: o.voice.startsWith("kokoro")
      ? { what: `Kokoro TTS voice ${o.voice}`, licence: "Apache-2.0 (model weights)", commercial: "yes" }
      : { what: `Microsoft Edge neural voice ${o.voice} via edge-tts`, licence: "Microsoft online read-aloud service; no explicit commercial licence", commercial: "unclear — check before monetizing" },
    music: { what: "music bed synthesized by the studio (server/worker/sound)", licence: "own work", commercial: "yes" },
    sfx: { what: "sound effects synthesized by the studio", licence: "own work", commercial: "yes" },
    pictures: o.credits,
    maps: { what: "world-atlas (Natural Earth 1:50m)", licence: "public domain (Natural Earth) / ISC (world-atlas)", commercial: "yes" },
    flags: { what: "flag-icons", licence: "MIT", commercial: "yes" },
    fonts: { what: "Cairo, Reem Kufi (Fontsource)", licence: "SIL Open Font License 1.1", commercial: "yes" },
    libraries: o.libs,
  };
  await writeFile(join(dir, "rights.json"), JSON.stringify(rights, null, 1));
  return rights;
}
