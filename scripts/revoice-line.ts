/**
 * Corrects spoken lines of a finished cinema film without rendering it again: each line is voiced anew, its subtitles
 * and on-screen words are rebuilt in plan.json, the sound is mixed again ONCE and only those stretches of it are laid
 * into the final film (crossfaded, the rest of the sound untouched). A new line must fit the old one's time.
 * Then the picture of those stretches is re-recorded with the new words: the patch-cinema command it prints.
 *   tsx scripts/revoice-line.ts <job id> <line index> <line.json> [<line index> <line.json> …]
 *   line.json: { "say", "speak"?, "texts"? }
 * One backup of the film is kept (final.before-revoice.mp4, the first time only): a backup per line filled the disk
 * on a 23-minute film (460 MB each).
 */
import "dotenv/config";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { compileCinema, cuesOfPlan, type CinemaScript } from "../shared/cinema";
import { outputDir } from "../server/output";
import { getCinemaJob, mix, voiceLines, voiceOfJob } from "../server/services/cinema";
import { freeBytes, heavyTurn, waitForDisk } from "../server/services/cinema/disk-gate";
import type { Cue } from "../server/worker/sound/soundtrack";

const run = promisify(execFile);
const [id, ...rest] = process.argv.slice(2);
if (!id || rest.length < 2 || rest.length % 2) throw new Error("usage: tsx scripts/revoice-line.ts <job id> <line index> <line.json> [<line index> <line.json> …]");
const dir = join(outputDir(), "cinema", id);
const job = await getCinemaJob(id);
if (!job?.script || !job.lineStarts?.length) throw new Error("no script or line starts for this job");
const script = job.script as CinemaScript;
// The new line is spoken in the voice the film was really spoken in (Edge when Kokoro had failed), or it would not
// match the lines around it and would come out longer than the slot it must fit.
// rights.json names the narrator of the finished film even when the job's log has been trimmed.
const rights = existsSync(join(dir, "rights.json")) ? JSON.parse(await readFile(join(dir, "rights.json"), "utf8")) as { narration?: { what?: string } } : null;
const edgeInRights = rights?.narration?.what?.match(/Edge neural voice (\S+)/)?.[1];
const spokenIn = edgeInRights ?? voiceOfJob(job as { script?: { voice?: string; lang?: string }; log?: string[] });
if (spokenIn && spokenIn !== script.voice) { console.log(`= voice of this film: ${spokenIn} (script said ${script.voice})`); script.voice = spokenIn; }
const lineStarts = job.lineStarts;
// One correction at a time, and only with room for the film's sound three times over plus a copy of the film.
const release = await heavyTurn(`revoice ${id}`);
await waitForDisk(dir, 1.4, `revoice ${id}`);
type Text = Record<string, unknown> & { at: number; until: number; words?: { w: string; at: number }[] };
const plan = JSON.parse(await readFile(join(dir, "plan.json"), "utf8")) as { shots: Record<string, unknown>[]; texts: Text[]; subs?: { a: number; b: number; text: string }[]; duration: number; hush?: { t: number; dur: number }[]; sfx?: { t: number; name: string; gain?: number; dur?: number }[] };
if (!existsSync(join(dir, "plan.before-revoice.json"))) await copyFile(join(dir, "plan.json"), join(dir, "plan.before-revoice.json"));

const tmp = await mkdtemp(join(dir, "revoice-"));
const done: { n: number; start: number; next: number; from: number; to: number }[] = [];
for (let k = 0; k < rest.length; k += 2) {
  const n = Number(rest[k]);
  const fresh = JSON.parse((await readFile(rest[k + 1], "utf8")).replace(/^﻿/, "")) as { say: string; speak?: string; texts?: CinemaScript["lines"][number]["texts"] };
  const line = { ...script.lines[n], say: fresh.say, ...(fresh.speak ? { speak: fresh.speak } : {}), ...(fresh.texts ? { texts: fresh.texts } : {}) };
  const start = lineStarts[n];
  // The last line runs to the end of the film (the closing board stays on under it).
  const next = lineStarts[n + 1] ?? (n === script.lines.length - 1 ? +(plan.duration - 0.3).toFixed(3) : undefined);
  if (start == null || next == null) { console.log(`✗ line ${n}: no place for this line in the film`); continue; }

  // 1. The new voice, in the film's own voice and settings.
  // A chapter line keeps its chapter's number (alone, the compiler would number its card "01").
  const chapterFrom = (script.chapterFrom ?? 1) + script.lines.slice(0, n).filter(l => l.chapter).length;
  const mini = { ...script, lines: [line], chapterFrom } as CinemaScript;
  await mkdir(join(tmp, String(n)), { recursive: true });
  const voiced = await voiceLines(mini, join(tmp, String(n)));
  const timing = voiced.timings[0];
  const last = timing.words[timing.words.length - 1];
  const spoken = last ? last.s + last.d : timing.seconds;
  if (start + spoken + 0.12 > next) { console.log(`✗ line ${n}: too long by ${(start + spoken + 0.12 - next).toFixed(2)} s — shorten the line`); continue; }

  // 2. Subtitles and on-screen words of that line, compiled as the engine does, moved to the line's place.
  const c = compileCinema(mini, [timing]);
  const shift = start - c.lineStarts[0];
  const mine = (t: number) => t >= start && t < next;
  const oldTexts = plan.texts.filter(x => mine(x.at));
  const newTexts = c.texts.map(x => {
    const t = { ...x } as Text;
    t.at = +(t.at + shift).toFixed(3);
    if (t.words) t.words = t.words.map(w => ({ ...w, at: +(w.at + shift).toFixed(3) }));
    // In the film the line ends where the next begins (alone, the compiler ran it to the end of the clip).
    t.until = +Math.max(next - 0.15, t.at + 0.6, t.words?.length ? t.words.at(-1)!.at + 1.4 : 0).toFixed(3);
    return t;
  });
  plan.texts = [...plan.texts.filter(x => !mine(x.at)), ...newTexts].sort((a, b) => a.at - b.at);
  const newSubs = (c.subs ?? []).map(s => ({ ...s, a: +(s.a + shift).toFixed(3), b: +(s.b + shift).toFixed(3) }));
  const subs = [...(plan.subs ?? []).filter(s => !mine(s.a)), ...newSubs].sort((a, b) => a.a - b.a);
  for (let j = 0; j + 1 < subs.length; j++) subs[j].b = Math.min(subs[j].b, +(subs[j + 1].a - 0.02).toFixed(3));
  plan.subs = subs;
  // The director's sounds on that line follow its new words.
  const newSfx = (c.sfx ?? []).map(s => ({ ...s, t: +(s.t + shift).toFixed(3) }));
  if (plan.sfx?.length || newSfx.length) plan.sfx = [...(plan.sfx ?? []).filter(s => !mine(s.t)), ...newSfx].sort((a, b) => a.t - b.t);

  // 3. The voice file of that line (the first original is kept once).
  if (!existsSync(join(dir, `line${n}.before.mp3`))) await copyFile(join(dir, `line${n}.mp3`), join(dir, `line${n}.before.mp3`));
  await copyFile(voiced.files[0], join(dir, `line${n}.mp3`));
  script.lines[n] = line;
  const ends = [...oldTexts, ...newTexts].map(t => t.until);
  done.push({ n, start, next, from: +(Math.min(start, ...[...oldTexts, ...newTexts].map(t => t.at)) - 0.3).toFixed(2), to: +(Math.max(next, ...ends) + 0.6).toFixed(2) });
  console.log(`✓ line ${n + 1} voiced again (${spoken.toFixed(2)} s in ${(next - start).toFixed(2)} s): ${newSubs.map(s => s.text).join(" | ")}`);
}
if (!done.length) { await rm(tmp, { recursive: true, force: true }); await release(); console.log("nothing voiced again"); process.exit(1); }
await writeFile(join(dir, "plan.json"), JSON.stringify(plan));

// 4. The whole sound mixed again once from the plan; only the corrected stretches go into the film's sound, each
//    with 40 ms crossfades at both ends.
const files = script.lines.map((_, i) => join(dir, `line${i}.mp3`));
await mix(dir, files, lineStarts, cuesOfPlan(plan) as Cue[], plan.duration, script.music ?? "epic");
const old = join(dir, "old.wav"), out = join(dir, "spliced.wav"), x = 0.04;
await run("ffmpeg", ["-y", "-v", "error", "-i", join(dir, "final.mp4"), "-vn", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", old]);
const cuts = done.sort((a, b) => a.start - b.start).map(d => [+(d.start + 0.03).toFixed(3), +(d.next + 0.02).toFixed(3)] as const);
const parts: string[] = [];
let edge = 0;
cuts.forEach(([a, b], k) => {
  parts.push(`[0:a]atrim=${edge ? edge - x / 2 : 0}:${a + x / 2},asetpts=PTS-STARTPTS[o${k}]`);
  parts.push(`[1:a]atrim=${a - x / 2}:${b + x / 2},asetpts=PTS-STARTPTS[n${k}]`);
  edge = b;
});
parts.push(`[0:a]atrim=${edge - x / 2},asetpts=PTS-STARTPTS[tail]`);
const chain = cuts.flatMap((_, k) => [`o${k}`, `n${k}`]).concat("tail");
let acc = chain[0];
for (let k = 1; k < chain.length; k++) {
  const label = k === chain.length - 1 ? "out" : `x${k}`;
  parts.push(`[${acc}][${chain[k]}]acrossfade=d=${x}:c1=tri:c2=tri[${label}]`);
  acc = label;
}
await run("ffmpeg", ["-y", "-v", "error", "-i", old, "-i", join(dir, "mix.wav"), "-filter_complex", parts.join(";"), "-map", "[out]", "-c:a", "pcm_s16le", out], { maxBuffer: 16 * 1024 * 1024 });
// The whole old and new sound are no longer needed once the spliced one exists (a film's sound is ~250 MB each).
for (const p of [old, join(dir, "mix.wav")]) await rm(p, { force: true });
// One backup of the film, the first time — unless the disk is short (under 3 GB free), then none.
if (!existsSync(join(dir, "final.before-revoice.mp4"))) {
  if ((await freeBytes(dir)) > 3 * 1024 ** 3) await copyFile(join(dir, "final.mp4"), join(dir, "final.before-revoice.mp4"));
  else console.log("= no backup of the film: under 3 GB free on disk");
}
await run("ffmpeg", ["-y", "-v", "error", "-i", join(dir, "final.mp4"), "-i", out, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", join(dir, "final.revoiced.mp4")]);
await rename(join(dir, "final.revoiced.mp4"), join(dir, "final.mp4"));
for (const p of [old, out, join(dir, "mix.wav")]) await rm(p, { force: true });
await rm(tmp, { recursive: true, force: true });
await release();

// 5. The script of the job keeps the corrected lines (the QC and any later resume read it).
job.updatedAt = new Date().toISOString();
await writeFile(join(dir, "job.json"), JSON.stringify(job, null, 1));

// 6. The picture of those stretches must be recorded again with the new subtitles and words.
const spec = done.map(d => `${d.from}-${d.to}`).join(",");
console.log(`✓ ${done.length} lines voiced again in ${join(dir, "final.mp4")} (backup: final.before-revoice.mp4)`);
console.log(`now: tsx scripts/patch-cinema.ts ${id} ${spec}`);
process.exit(0);
