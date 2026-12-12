/**
 * Joins the pieces of one film (rendered as separate cinema jobs with the same settings) into a single video, with
 * YouTube chapters counted across the pieces and the image credits of all of them.
 *   tsx scripts/join-cinema.ts <out folder> <file name> <intro.txt> <job id> <job id> …
 */
import "dotenv/config";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { outputDir } from "../server/output";

const run = promisify(execFile);
const [outFolder, name, introFile, ...ids] = process.argv.slice(2);
await mkdir(outFolder, { recursive: true });
const dirs = ids.map(id => join(outputDir(), "cinema", id));
const dur = async (f: string) => Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f])).stdout.trim());
const stamp = (t: number) => { const s = Math.round(t); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };

const chapters: string[] = ["0:00 البداية"];
const credits = new Set<string>();
let offset = 0;
for (const d of dirs) {
  const plan = JSON.parse(await readFile(join(d, "plan.json"), "utf8")) as { texts: { text: string; style: string; at: number }[] };
  for (const t of plan.texts) if (t.style === "kicker" && /^\d\d — /.test(t.text)) chapters.push(`${stamp(offset + t.at)} ${t.text.replace(/^\d\d — /, "")}`);
  if (existsSync(join(d, "credits.txt"))) for (const l of (await readFile(join(d, "credits.txt"), "utf8")).split(/\r?\n/)) if (l.trim()) credits.add(l.trim());
  offset += await dur(join(d, "final.mp4"));
}
const list = join(outFolder, "pieces.txt");
await writeFile(list, dirs.map(d => `file '${join(d, "final.mp4").replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"), "utf8");
const out = join(outFolder, `${name}.mp4`);
await run("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", out], { maxBuffer: 16 * 1024 * 1024 });
const total = await dur(out);
const intro = existsSync(introFile) ? (await readFile(introFile, "utf8")).trim() : "";
await writeFile(join(outFolder, "description.txt"), `${intro}\n\nالفصول:\n${chapters.join("\n")}\n\nمصادر الصور:\n${[...credits].join("\n")}\n`, "utf8");
console.log(`✓ ${out}: ${stamp(total)} (pieces ${stamp(offset)}), ${chapters.length} chapters, ${credits.size} credits`);
process.exit(0);
