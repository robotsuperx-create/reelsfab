/**
 * Cuts a long episode into vertical reels (Shorts) that send viewers to it: for each picked moment the studio's
 * writer retells that passage for a vertical screen — a hook in the first two seconds, short spoken lines, one
 * payoff — on the same painted places as the episode, and ends by pointing to the full episode.
 * Usage: tsx scripts/write-reels.ts <episode.json> <picks.json> <out-dir> [series=story]
 * picks.json: [{"title":"<reel title>","from":<first line, 1-based>,"to":<last line>,"angle":"<what the reel is about, the hook>"}]
 */
import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cinemaScriptSchema } from "../shared/cinema";
import type { CinemaSeries } from "../shared/cinema-series";
import { agentEngines, ask } from "../server/services/code-agent";
import { writeLongCinema } from "../server/services/cinema/director";

type Pick = { title: string; from: number; to: number; angle: string; seconds?: number };
const [epFile, picksFile, outDir, series = "story"] = process.argv.slice(2);
const ep = cinemaScriptSchema.parse(JSON.parse((await readFile(epFile, "utf8")).replace(/^﻿/, "")));
const picks = JSON.parse(await readFile(picksFile, "utf8")) as Pick[];
const e = await agentEngines();
const engine = e.claudeCode ? "claude-code" : e.api ? "api" : null;
if (!engine) throw new Error("no writer: sign in to Claude Code or add the Anthropic key in the Integrations page");
await mkdir(outDir, { recursive: true });

const VERTICAL = `VERTICAL REEL (YouTube Shorts / Reels), 60–90 s, made to send the viewer to the full episode:
- Line 1 lands in the first 2 seconds: the most striking fact, image or question of the passage — no greeting, no "in this video", no title reading.
- Spoken for a phone: short lines (4–9 words), one idea each, fast and warm, the viewer addressed directly ("تخيّلْ"، "لاحظْ"، "هل تعرف…؟"). One clear story arc: hook → the moment → the turn → the payoff.
- Only facts that are in the passage below; same wording rules as the episode (honorifics, third person for every country, revered people as "noble" figures or plaques).
- Frames are vertical: keep figures and labels in the middle band (x 0.25–0.75), one figure per shot at most two; maps zoomed on the place (zoom 1.4–2).
- The last line points to the full episode: «القصةُ كاملةً في حلقةِ: هيهات منّا الذلّة» (or a close variant), nothing about likes or subscribing.`;

for (const [k, p] of picks.entries()) {
  const lines = ep.lines.slice(p.from - 1, p.to);
  const used = new Set(lines.flatMap(l => l.shots.map(s => s.src?.startsWith("draw:") ? s.src.slice(5) : "")).filter(Boolean));
  used.add("board");
  const backdrops = (ep.backdrops ?? []).filter(b => used.has(b.id));
  const seconds = p.seconds ?? 75;
  const passage = lines.map(l => l.say).join("\n");
  const name = `reel-${String(k + 1).padStart(2, "0")}`;
  console.log(`… ${name}: ${p.title} (lines ${p.from}–${p.to}, ${backdrops.length} places)`);
  const script = await writeLongCinema({
    idea: `${p.title}\n\n${VERTICAL}`,
    seconds, format: "9:16", lang: "ar", series: series as CinemaSeries,
    outline: { title: p.title, music: ep.music, grade: ep.grade, backdrops, chapters: [{ title: p.title, seconds, beats: [`ANGLE: ${p.angle}`, `THE PASSAGE FROM THE EPISODE (the only source of facts):\n${passage}`] }] },
    ask: (system, prompt, what) => ask(engine, system, prompt, { id: 0, userId: null, what, refType: "cinema" }),
  });
  await writeFile(join(outDir, `${name}.json`), JSON.stringify({ ...script, title: p.title }, null, 1), "utf8");
  const words = script.lines.reduce((a, l) => a + l.say.split(/\s+/).length, 0);
  console.log(`✓ ${name}: ${script.lines.length} lines, ${words} words (~${Math.round(words / 1.77)} s)`);
}
process.exit(0);
