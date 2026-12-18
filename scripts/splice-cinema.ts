/**
 * Lays re-recorded stretches (patch<k>.mp4 from patch-cinema) into a finished film without re-encoding the hour:
 * only the keyframe-to-keyframe pieces around each patch are encoded again, the rest is copied, the sound is kept.
 * Usage: tsx scripts/splice-cinema.ts <job id> <from-to,from-to,...>   (same ranges as patch-cinema, same order)
 */
import "dotenv/config";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { outputDir } from "../server/output";
import { filmEncoder } from "../server/services/cinema/recorder";

const run = promisify(execFile);
const big = { maxBuffer: 256 * 1024 * 1024 };
const [id, spec] = process.argv.slice(2);
const dir = join(outputDir(), "cinema", id);
const src = join(dir, "final.mp4");
const ranges = spec.split(",").map(r => r.split("-").map(Number) as [number, number]);
for (const k of ranges.keys()) if (!existsSync(join(dir, `patch${k}.mp4`))) throw new Error(`patch${k}.mp4 missing`);

const { stdout: dur } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src]);
const duration = Number(dur.trim());
const { stdout: kfOut } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-skip_frame", "nokey", "-show_entries", "frame=pts_time", "-of", "csv=p=0", src], big);
const keys = kfOut.split(/[\s,]+/).map(Number).filter(n => Number.isFinite(n)).sort((a, b) => a - b);
if (keys.length < 2) throw new Error("no keyframes read from the film");
const before = (t: number) => keys.filter(k => k <= t).pop() ?? 0;
const after = (t: number) => keys.find(k => k >= t) ?? duration;

// Pieces to encode again (merged when they touch), each with the patches inside it.
type Piece = { s: number; e: number; patches: number[] };
const pieces: Piece[] = [];
ranges.forEach(([a, b], k) => {
  const s = before(a), e = after(b);
  const last = pieces[pieces.length - 1];
  if (last && s <= last.e) { last.e = Math.max(last.e, e); last.patches.push(k); } else pieces.push({ s, e, patches: [k] });
});
const work = join(dir, "splice");
await rm(work, { recursive: true, force: true });
await mkdir(work, { recursive: true });
const list: string[] = [];
let t = 0, n = 0;
// The same encoder as the film itself, so the copied and the re-encoded pieces join cleanly.
const fps = (JSON.parse(await readFile(join(dir, "plan.json"), "utf8").catch(() => "{}")) as { fps?: number }).fps ?? 30;
const enc = [...(await filmEncoder()), "-r", String(fps)];
for (const p of pieces) {
  if (p.s > t + 0.001) {
    const f = join(work, `c${n++}.mp4`);
    await run("ffmpeg", ["-y", "-v", "error", "-ss", String(t), "-to", String(p.s), "-i", src, "-map", "0:v", "-c", "copy", "-avoid_negative_ts", "make_zero", f], big);
    list.push(f);
  }
  const f = join(work, `p${n++}.mp4`);
  const inputs = ["-ss", String(p.s), "-to", String(p.e), "-i", src, ...p.patches.flatMap(k => ["-i", join(dir, `patch${k}.mp4`)])];
  const parts: string[] = [];
  let last = "0:v";
  p.patches.forEach((k, j) => {
    const [a, b] = ranges[k];
    parts.push(`[${j + 1}:v]setpts=PTS-STARTPTS+${(a - p.s).toFixed(3)}/TB[q${j}]`);
    parts.push(`[${last}][q${j}]overlay=enable='between(t,${(a - p.s).toFixed(3)},${(b - p.s - 0.001).toFixed(3)})':eof_action=pass[o${j}]`);
    last = `o${j}`;
  });
  await run("ffmpeg", ["-y", "-v", "error", ...inputs, "-filter_complex", parts.join(";"), "-map", `[${last}]`, ...enc, f], big);
  list.push(f);
  t = p.e;
}
if (t < duration - 0.001) {
  const f = join(work, `c${n++}.mp4`);
  await run("ffmpeg", ["-y", "-v", "error", "-ss", String(t), "-i", src, "-map", "0:v", "-c", "copy", "-avoid_negative_ts", "make_zero", f], big);
  list.push(f);
}
const listFile = join(work, "list.txt");
await writeFile(listFile, list.map(f => `file '${f.replace(/\\/g, "/")}'`).join("\n"));
const video = join(work, "video.mp4");
await run("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", video], big);
const out = join(dir, "final.spliced.mp4");
await run("ffmpeg", ["-y", "-v", "error", "-i", video, "-i", src, "-map", "0:v", "-map", "1:a", "-c", "copy", "-shortest", "-movflags", "+faststart", out], big);
const { stdout: d2 } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]);
if (Math.abs(Number(d2.trim()) - duration) > 1) throw new Error(`spliced length ${d2.trim()} ≠ ${duration}`);
await rename(src, join(dir, "final.before-patch.mp4"));
await rename(out, src);
await rm(work, { recursive: true, force: true });
console.log(`✓ spliced ${ranges.length} stretches in ${pieces.length} re-encoded pieces → ${src} (old file kept as final.before-patch.mp4)`);
process.exit(0);
