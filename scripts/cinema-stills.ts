/**
 * Stills of a recorded job at given seconds (from its plan.json and pictures), to inspect a shot without re-recording.
 * Usage: tsx scripts/cinema-stills.ts <job id> <t1,t2,...>  → output/cinema/<id>/stills/t<sec>.jpg
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { outputDir } from "../server/output";
import { recordCinema } from "../server/services/cinema/recorder";

const [id, times] = process.argv.slice(2);
const dir = join(outputDir(), "cinema", id);
const plan = JSON.parse(await readFile(join(dir, "plan.json"), "utf8")) as { w: number; h: number };
const r = await recordCinema({ dir, width: plan.w, height: plan.h, stills: times.split(",").map(Number) });
console.log(`${r.frames} stills → ${join(dir, "stills")}`);
if (r.errors.length) console.log(r.errors.slice(0, 8).join("\n"));
process.exit(0);
