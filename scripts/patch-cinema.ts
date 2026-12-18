/**
 * Re-records stretches of a finished cinema film and lays them over the final video (sound untouched): for shots
 * that came out wrong in a long recording. Usage: tsx scripts/patch-cinema.ts <job id> <from-to,from-to,...> (seconds)
 */
import "dotenv/config";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, rename, unlink } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { outputDir } from "../server/output";
import { filmEncoder, recordCinema } from "../server/services/cinema/recorder";
import { heavyTurn, waitForDisk } from "../server/services/cinema/disk-gate";

const run = promisify(execFile);
const [id, spec] = process.argv.slice(2);
const dir = join(outputDir(), "cinema", id);
const plan = JSON.parse(await readFile(join(dir, "plan.json"), "utf8")) as { w: number; h: number };
// One correction at a time, with room for a second copy of the film while the patched one is written.
const release = await heavyTurn(`patch ${id}`);
await waitForDisk(dir, 0.9, `patch ${id}`);
const ranges = (existsSync(spec) ? await readFile(spec, "utf8") : spec).trim().split(",").map(r => r.split("-").map(Number) as [number, number]);
const patches: string[] = [];
for (const [k, [a, b]] of ranges.entries()) {
  const out = join(dir, `patch${k}.mp4`);
  // Patches already recorded by an interrupted run are kept.
  if (existsSync(out) && !process.env.REPATCH) { console.log(`= patch ${k}: kept`); patches.push(out); continue; }
  const r = await recordCinema({ dir, width: plan.w, height: plan.h, fps: (plan as { fps?: number }).fps ?? 30, from: a, to: b, out });
  console.log(`✓ patch ${k}: ${a}–${b} s (${r.frames} frames)`);
  patches.push(out);
}
const parts: string[] = [];
let last = "0:v";
ranges.forEach(([a, b], k) => {
  parts.push(`[${k + 1}:v]setpts=PTS-STARTPTS+${a}/TB[p${k}]`);
  parts.push(`[${last}][p${k}]overlay=enable='between(t,${a},${b - 0.001})':eof_action=pass[v${k}]`);
  last = `v${k}`;
});
const tmp = join(dir, "final.patched.mp4");
await run("ffmpeg", ["-y", "-v", "error", "-i", join(dir, "final.mp4"), ...patches.flatMap(p => ["-i", p]), "-filter_complex", parts.join(";"), "-map", `[${last}]`, "-map", "0:a", ...(await filmEncoder()), "-c:a", "copy", "-movflags", "+faststart", tmp], { maxBuffer: 16 * 1024 * 1024 });
await rename(tmp, join(dir, "final.mp4"));
for (const p of patches) await unlink(p).catch(() => undefined);
console.log(`✓ patched ${ranges.length} stretches → ${join(dir, "final.mp4")}`);
process.exit(0);
