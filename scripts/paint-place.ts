/**
 * Paints one place in code from the command line (same as the studio's «كود ← صورة» room).
 *   tsx scripts/paint-place.ts "<description>" [day|dawn|dusk|night] [out.jpg]      the writer draws it
 *   tsx scripts/paint-place.ts --code <file.js> "<description>" [time]              code written elsewhere → library
 */
import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import { agentEngines, ask } from "../server/services/code-agent";
import { paintCode, paintSpec, paintingId, savePainting, type PaintTime } from "../server/services/cinema/painter";

const args = process.argv.slice(2);
if (args[0] === "--code") {
  const [, file, prompt, time = "day"] = args;
  const code = await readFile(file, "utf8");
  const shot = await paintSpec({ kind: "custom", time: time as PaintTime, code, prompt });
  if (shot.error || !shot.jpg) throw new Error(`the code did not paint: ${shot.error}`);
  const now = new Date().toISOString();
  const id = paintingId(prompt, time as PaintTime);
  await savePainting({ id, prompt, time: time as PaintTime, code, created: now, updated: now, error: null }, shot.jpg);
  console.log(`✓ ${id} → output/cinema-bg/library/${id}.jpg`);
  process.exit(0);
}
const [prompt, time = "day", out] = args;
if (!prompt) throw new Error('usage: tsx scripts/paint-place.ts "<description>" [time] [out.jpg]');
const e = await agentEngines();
const engine = e.claudeCode ? "claude-code" : e.api ? "api" : null;
if (!engine) throw new Error("no writer: sign in to Claude Code or add the Anthropic key in the Integrations page");
const t0 = Date.now();
const p = await paintCode(prompt, { time: time as PaintTime, log: l => console.log(l), ask: (system, pr, what, images) => ask(engine, system, pr, { id: 0, userId: null, what, refType: "cinema" }, images) });
if (out) await writeFile(out, p.jpg);
console.log(`✓ ${p.id} (${engine}, ${Math.round((Date.now() - t0) / 1000)}s, ${p.code.length} chars of code) → output/cinema-bg/library/${p.id}.jpg`);
process.exit(0);
