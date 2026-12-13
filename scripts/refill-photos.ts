/**
 * Puts back the pictures a finished cinema episode went without, then re-records only those stretches.
 * Usage: tsx scripts/refill-photos.ts <job id> [--map pictures.json] [--skip "Name|Name"] [--dry] [--no-patch]
 *   pictures.json: { "<wiki title or query>": "C:/path/picture.jpg" | {"file":"…","credit":"Reuters"}, … } — pictures the channel supplies, for
 *   places, events and groups only (people come from Wikipedia/Commons and free photo libraries, never from elsewhere).
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { refillPhotos } from "../server/services/cinema/refill";

const args = process.argv.slice(2);
const id = args.find((a, i) => !a.startsWith("--") && !["--map", "--skip"].includes(args[i - 1]));
if (!id) throw new Error("usage: tsx scripts/refill-photos.ts <job id> [--map pictures.json] [--skip \"Name|Name\"] [--dry] [--no-patch]");
const mapAt = args.indexOf("--map");
const map = mapAt >= 0 ? (JSON.parse(readFileSync(args[mapAt + 1], "utf8").replace(/^\uFEFF/, "")) as Record<string, string | { file: string; credit?: string }>) : undefined;
const skipAt = args.indexOf("--skip");
const skip = skipAt >= 0 ? args[skipAt + 1].split("|").map(x => x.trim()).filter(Boolean) : undefined;
const dry = args.includes("--dry");
const r = await refillPhotos(id, { map, skip, dry, log: s => console.log(s) });
console.log(`✓ ${dry ? "would fill" : "filled"} ${r.filled.length}: ${r.filled.join(" | ") || "—"}`);
if (r.still.length) console.log(`› still without a picture (${r.still.length}): ${r.still.join(" | ")}`);
const spec = r.ranges.map(([a, b]) => `${a}-${b}`).join(",");
console.log(spec ? `stretches: ${spec}` : "nothing to re-record");
if (!dry && spec && !args.includes("--no-patch")) {
  execFileSync(process.execPath, [...process.execArgv, join(process.cwd(), "scripts", "patch-cinema.ts"), id, spec], { stdio: "inherit" });
}
process.exit(0);
