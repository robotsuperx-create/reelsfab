/**
 * Paints the custom places of a cinema script ahead of its render (while another episode records), and writes the
 * drawing code back into the script, so the render starts voicing at once.
 *   tsx scripts/paint-cinema.ts tools/cinema/episodes/<name>.json
 */
import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import { agentEngines, ask } from "../server/services/code-agent";
import { paintCustomBackdrops } from "../server/services/cinema/painter";

const file = process.argv[2];
const script = JSON.parse((await readFile(file, "utf8")).replace(/^﻿/, ""));
const e = await agentEngines();
const engine = e.claudeCode ? "claude-code" : e.api ? "api" : null;
if (!engine) throw new Error("no painter: sign in to Claude Code or add the Anthropic key in the Integrations page");
const painted = await paintCustomBackdrops(script, (system, prompt, what, images) => ask(engine, system, prompt, { id: 0, userId: null, what, refType: "cinema" }, images), l => console.log(l));
await writeFile(file, JSON.stringify(painted, null, 1), "utf8");
console.log(`✓ ${file}: ${(painted.backdrops ?? []).filter((b: { draw?: { code?: string } }) => b.draw?.code).length} places carry their drawing code`);
process.exit(0);
