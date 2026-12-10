/**
 * Paints one place in code from the command line (same as the studio's «كود ← صورة» room).
 * Usage: tsx scripts/paint-place.ts "<description>" [day|dawn|dusk|night] [out.jpg]
 */
import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { agentEngines, ask } from "../server/services/code-agent";
import { paintCode, type PaintTime } from "../server/services/cinema/painter";

const [prompt, time = "day", out] = process.argv.slice(2);
if (!prompt) throw new Error('usage: tsx scripts/paint-place.ts "<description>" [time] [out.jpg]');
const e = await agentEngines();
const engine = e.claudeCode ? "claude-code" : e.api ? "api" : null;
if (!engine) throw new Error("no writer: sign in to Claude Code or add the Anthropic key in the Integrations page");
const t0 = Date.now();
const p = await paintCode(prompt, { time: time as PaintTime, log: l => console.log(l), ask: (system, pr, what, images) => ask(engine, system, pr, { id: 0, userId: null, what, refType: "cinema" }, images) });
if (out) await writeFile(out, p.jpg);
console.log(`✓ ${p.id} (${engine}, ${Math.round((Date.now() - t0) / 1000)}s, ${p.code.length} chars of code) → output/cinema-bg/library/${p.id}.jpg`);
process.exit(0);
