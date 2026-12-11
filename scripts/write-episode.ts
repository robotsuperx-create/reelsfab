/**
 * Writes a long illustrated episode from the owner's outline (chapters, beats, places), chapter by chapter, with
 * the studio's writer, and saves the script plus a readable copy of the narration for review.
 * Usage: tsx scripts/write-episode.ts <outline.json> <script-out.json> [series=story]
 */
import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import { agentEngines, ask } from "../server/services/code-agent";
import { writeLongCinema, type Outline } from "../server/services/cinema/director";
import type { CinemaSeries } from "../shared/cinema-series";

const [outFile, scriptFile, series = "story"] = process.argv.slice(2);
const outline = JSON.parse((await readFile(outFile, "utf8")).replace(/^﻿/, "")) as Outline;
const seconds = outline.chapters.reduce((a, c) => a + c.seconds, 0);
const e = await agentEngines();
const engine = e.claudeCode ? "claude-code" : e.api ? "api" : null;
if (!engine) throw new Error("no writer: sign in to Claude Code or add the Anthropic key in the Integrations page");
const t0 = Date.now();
const log = async (l: string) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${l}`);
const readable = (lines: { say: string; chapter?: string }[]) => lines.map(l => `${l.chapter ? `\n## ${l.chapter}\n\n` : ""}${l.say}`).join("\n");
const parts: string[] = [];
const script = await writeLongCinema({
  idea: `${outline.title}\n\nThe owner's outline below is the law: chapters and beats in this order, told in depth.`,
  seconds, format: "16:9", lang: "ar", series: series as CinemaSeries, outline, log,
  ask: (system, prompt, what) => ask(engine, system, prompt, { id: 0, userId: null, what, refType: "cinema" }),
  onPart: async (k, lines) => {
    parts[k] = `${k === 0 ? `# ${outline.title}\n` : ""}${readable(lines)}`;
    await writeFile(scriptFile.replace(/\.json$/, ".md"), parts.filter(Boolean).join("\n"), "utf8");
  },
});
await writeFile(scriptFile, JSON.stringify(script, null, 1), "utf8");
const words = script.lines.reduce((a, l) => a + l.say.split(/\s+/).length, 0);
console.log(`✓ ${script.lines.length} lines, ${words} words (~${Math.round(words / 2.3 / 60)} min), ${script.backdrops?.length ?? 0} backdrops → ${scriptFile}`);
process.exit(0);
