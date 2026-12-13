/**
 * Corrects one spoken line of a finished cinema film without rendering it again: the line is voiced anew, its
 * subtitles and on-screen words are rebuilt in plan.json, the sound is mixed again and only that stretch of it is
 * laid into the final film (crossfaded, the rest of the sound untouched). The new line must fit the old one's time.
 * Then the picture of that stretch is re-recorded with the new words: the patch-cinema command it prints.
 *   tsx scripts/revoice-line.ts <job id> <line index> <line.json: { "say", "speak", "texts"? }>
 */
import "dotenv/config";
import { execFile } from "node:child_process";
import { copyFile, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { compileCinema, cuesOfPlan, type CinemaScript } from "../shared/cinema";
import { outputDir } from "../server/output";
import { getCinemaJob, mix, voiceLines } from "../server/services/cinema";
import type { Cue } from "../server/worker/sound/soundtrack";

const run = promisify(execFile);
const [id, idx, spec] = process.argv.slice(2);
const n = Number(idx);
const dir = join(outputDir(), "cinema", id);
const job = await getCinemaJob(id);
if (!job?.script || !job.lineStarts?.length) throw new Error("no script or line starts for this job");
const script = job.script as CinemaScript;
const fresh = JSON.parse((await readFile(spec, "utf8")).replace(/^﻿/, "")) as { say: string; speak?: string; texts?: CinemaScript["lines"][number]["texts"] };
const line = { ...script.lines[n], say: fresh.say, ...(fresh.speak ? { speak: fresh.speak } : {}), ...(fresh.texts ? { texts: fresh.texts } : {}) };
const start = job.lineStarts[n];
const next = job.lineStarts[n + 1];
if (start == null || next == null) throw new Error("only a line with a line after it can be corrected here");

// 1. The new voice, in the film's own voice and settings.
const tmp = await mkdtemp(join(dir, "revoice-"));
const mini = { ...script, lines: [line] } as CinemaScript;
const voiced = await voiceLines(mini, tmp);
const timing = voiced.timings[0];
const last = timing.words[timing.words.length - 1];
const spoken = last ? last.s + last.d : timing.seconds;
const room = next - start;
console.log(`new line speaks ${spoken.toFixed(2)} s; its place holds ${room.toFixed(2)} s with the pause`);
if (start + spoken + 0.12 > next) throw new Error(`too long by ${(start + spoken + 0.12 - next).toFixed(2)} s — shorten the line`);

// 2. Subtitles and on-screen words of that line, compiled as the engine does, moved to the line's place.
const plan = JSON.parse(await readFile(join(dir, "plan.json"), "utf8")) as { shots: Record<string, unknown>[]; texts: Record<string, unknown>[]; subs?: { a: number; b: number; text: string }[]; duration: number; hush?: { t: number; dur: number }[] };
await copyFile(join(dir, "plan.json"), join(dir, `plan.before-line${n}.json`));
const c = compileCinema(mini, [timing]);
const shift = start - c.lineStarts[0];
const mine = (t: number) => t >= start && t < next;
const oldTexts = plan.texts.filter(x => mine(x.at as number));
const newTexts = c.texts.map(x => {
  const t = { ...x } as Record<string, unknown> & { at: number; until: number; words?: { w: string; at: number }[] };
  t.at = +(t.at + shift).toFixed(3);
  if (t.words) t.words = t.words.map(w => ({ ...w, at: +(w.at + shift).toFixed(3) }));
  // In the film the line ends where the next begins (alone, the compiler ran it to the end of the clip).
  t.until = +Math.max(next - 0.15, t.at + 0.6, t.words?.length ? t.words.at(-1)!.at + 1.4 : 0).toFixed(3);
  return t;
});
plan.texts = [...plan.texts.filter(x => !mine(x.at as number)), ...newTexts].sort((a, b) => (a.at as number) - (b.at as number));
const newSubs = (c.subs ?? []).map(s => ({ ...s, a: +(s.a + shift).toFixed(3), b: +(s.b + shift).toFixed(3) }));
const subs = [...(plan.subs ?? []).filter(s => !mine(s.a)), ...newSubs].sort((a, b) => a.a - b.a);
for (let k = 0; k + 1 < subs.length; k++) subs[k].b = Math.min(subs[k].b, +(subs[k + 1].a - 0.02).toFixed(3));
plan.subs = subs;
await writeFile(join(dir, "plan.json"), JSON.stringify(plan));
console.log(`subtitles: ${newSubs.map(s => s.text).join(" | ")}; on-screen words: ${newTexts.map(t => t.text).join(" | ") || "none"}`);

// 3. The voice file of that line, then the whole sound mixed again from the plan.
await copyFile(join(dir, `line${n}.mp3`), join(dir, `line${n}.before.mp3`));
await copyFile(voiced.files[0], join(dir, `line${n}.mp3`));
const files = script.lines.map((_, i) => join(dir, `line${i}.mp3`));
await mix(dir, files, job.lineStarts, cuesOfPlan(plan) as Cue[], plan.duration, script.music ?? "epic");

// 4. Only the corrected stretch of the new mix goes into the film's sound, with 40 ms crossfades at both ends.
const a = +(start + 0.03).toFixed(3), b = +(next + 0.02).toFixed(3), x = 0.04;
const old = join(dir, "old.wav"), out = join(dir, "spliced.wav");
await run("ffmpeg", ["-y", "-v", "error", "-i", join(dir, "final.mp4"), "-vn", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", old]);
const diff = async (from: number, to: number) => {
  const { stderr } = await run("ffmpeg", ["-v", "info", "-i", old, "-i", join(dir, "mix.wav"), "-filter_complex", `[0:a]atrim=${from}:${to},asetpts=PTS-STARTPTS[o];[1:a]atrim=${from}:${to},asetpts=PTS-STARTPTS,volume=-1[m];[o][m]amix=inputs=2:normalize=0,volumedetect`, "-f", "null", "-"], { maxBuffer: 8 * 1024 * 1024 });
  return stderr.match(/mean_volume: (-?[\d.]+|-inf) dB/)?.[1] ?? "?";
};
console.log(`old vs new sound just before the stretch (mean of the difference): ${await diff(Math.max(0, a - 8), a - 0.2)} dB`);
const f = [
  `[0:a]atrim=0:${a + x / 2},asetpts=PTS-STARTPTS[A]`,
  `[1:a]atrim=${a - x / 2}:${b + x / 2},asetpts=PTS-STARTPTS[B]`,
  `[0:a]atrim=${b - x / 2},asetpts=PTS-STARTPTS[C]`,
  `[A][B]acrossfade=d=${x}:c1=tri:c2=tri[AB]`,
  `[AB][C]acrossfade=d=${x}:c1=tri:c2=tri[out]`,
];
await run("ffmpeg", ["-y", "-v", "error", "-i", old, "-i", join(dir, "mix.wav"), "-filter_complex", f.join(";"), "-map", "[out]", "-c:a", "pcm_s16le", out], { maxBuffer: 16 * 1024 * 1024 });
await copyFile(join(dir, "final.mp4"), join(dir, `final.before-line${n}.mp4`));
await run("ffmpeg", ["-y", "-v", "error", "-i", join(dir, "final.mp4"), "-i", out, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", join(dir, "final.revoiced.mp4")]);
await rename(join(dir, "final.revoiced.mp4"), join(dir, "final.mp4"));
for (const p of [old, out, join(dir, "mix.wav")]) await rm(p, { force: true });
await rm(tmp, { recursive: true, force: true });

// 5. The script of the job keeps the corrected line (the QC and any later resume read it).
script.lines[n] = line;
job.updatedAt = new Date().toISOString();
await writeFile(join(dir, "job.json"), JSON.stringify(job, null, 1));

// 6. The picture of the stretch must be recorded again with the new subtitles and words.
const ends = [...oldTexts, ...newTexts].map(t => t.until as number);
const from = +(Math.min(start, ...[...oldTexts, ...newTexts].map(t => t.at as number)) - 0.3).toFixed(2);
const to = +(Math.max(next, ...ends) + 0.6).toFixed(2);
console.log(`✓ line ${n} voiced again in ${join(dir, "final.mp4")} (backups: final.before-line${n}.mp4, line${n}.before.mp3, plan.before-line${n}.json)`);
console.log(`now: tsx scripts/patch-cinema.ts ${id} ${from}-${to}`);
process.exit(0);
