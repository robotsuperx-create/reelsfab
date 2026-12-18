/**
 * Cuts a long episode into vertical reels (Shorts) that send viewers to it: for each picked moment the studio's
 * writer retells that passage for a vertical screen — a hook in the first two seconds, short spoken lines, one
 * payoff — on the same painted places as the episode, and ends by pointing to the full episode.
 * Usage: [EPISODE_NAME="…"] [REELS_ONLY=1,4] tsx scripts/write-reels.ts <episode.json> <picks.json> <out-dir> [series=story]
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

// The episode the reels send viewers to, as the narrator names it (Part 2 is not Part 1 under the same name):
// EPISODE_NAME="الجزءِ الثاني من: هيهات منّا الذلّة", else «حلقةِ: <the episode's title before any colon>».
const english = ep.lang === "en";
const EPISODE = process.env.EPISODE_NAME?.trim() || (english ? ep.title.split(/[:：]/)[0].trim() : `حلقةِ: ${ep.title.split(/[:：]/)[0].trim()}`);
// An English channel's reel: English address, the channel's own sign-off, its voice and set.
const VERTICAL_EN = `VERTICAL REEL (YouTube Shorts / Reels), 60–90 s, made to send the viewer to the full episode:
- Line 1 lands in the first 2 seconds: the most striking fact, image or question of the passage — no greeting, no "in this video", no title reading.
- Spoken for a phone: short lines (4–9 words), one idea each, tense and clear, the viewer addressed directly now and then ("Picture this.", "Notice the date.", "Here is the problem."). One clear arc: hook → the moment → the turn → an open question.
- Only facts that are in the passage below; the same rules as the episode (victims with dignity, no graphic detail, suspects are suspects).
- Frames are vertical: the investigation board, the desk and full-screen photos work best; keep labels short; one or two pins per line at most.
- The last line points to the full episode: "The full case is on Case Board: ${EPISODE}." (or a close variant), nothing about likes or subscribing.`;
const VERTICAL = english ? VERTICAL_EN : `VERTICAL REEL (YouTube Shorts / Reels), 60–90 s, made to send the viewer to the full episode:
- Line 1 lands in the first 2 seconds: the most striking fact, image or question of the passage — no greeting, no "in this video", no title reading.
- Spoken for a phone: short lines (4–9 words), one idea each, fast and warm, the viewer addressed directly ("تخيّلْ"، "لاحظْ"، "هل تعرف…؟"). One clear story arc: hook → the moment → the turn → the payoff.
- Only facts that are in the passage below; same wording rules as the episode (honorifics, third person for every country, revered people as "noble" figures or plaques).
- Frames are vertical: keep figures and labels in the middle band (x 0.25–0.75), one figure per shot at most two; maps zoomed on the place (zoom 1.4–2).
- The last line points to the full episode: «القصةُ كاملةً في ${EPISODE}» (or a close variant), nothing about likes or subscribing.`;

const failed: string[] = [];
const only = process.env.REELS_ONLY?.split(",").map(Number).filter(Boolean);
for (const [k, p] of picks.entries()) {
  if (only?.length && !only.includes(k + 1)) continue;
  const lines = ep.lines.slice(p.from - 1, p.to);
  const used = new Set(lines.flatMap(l => l.shots.map(s => s.src?.startsWith("draw:") ? s.src.slice(5) : "")).filter(Boolean));
  used.add("board");
  const backdrops = (ep.backdrops ?? []).filter(b => used.has(b.id));
  const seconds = p.seconds ?? 75;
  const passage = lines.map(l => l.say).join("\n");
  const name = `reel-${String(k + 1).padStart(2, "0")}`;
  console.log(`… ${name}: ${p.title} (lines ${p.from}–${p.to}, ${backdrops.length} places)`);
  // One reel that will not write is reported and skipped; the others still get written.
  const script = await writeLongCinema({
    idea: `${p.title}\n\n${VERTICAL}`,
    seconds, format: "9:16", lang: english ? "en" : "ar", series: series as CinemaSeries,
    outline: { title: p.title, music: ep.music, grade: ep.grade, backdrops, chapters: [{ title: p.title, seconds, beats: [`ANGLE: ${p.angle}`, `THE PASSAGE FROM THE EPISODE (the only source of facts):\n${passage}`] }] },
    ask: (system, prompt, what) => ask(engine, system, prompt, { id: 0, userId: null, what, refType: "cinema" }),
    log: async s => console.log(`  ${s}`),
  }).catch((err: unknown) => { console.log(`✗ ${name}: ${err instanceof Error ? err.message.split("\n")[0].slice(0, 300) : err}`); return null; });
  if (!script) { failed.push(name); continue; }
  // The episode's own voice and music (the writer leaves them to the studio's defaults).
  const reel = { ...script, title: p.title, ...(ep.voice ? { voice: ep.voice } : {}), ...(ep.music ? { music: ep.music } : {}), ...(ep.wall ? { wall: ep.wall } : {}) };
  await writeFile(join(outDir, `${name}.json`), JSON.stringify(reel, null, 1), "utf8");
  const words = script.lines.reduce((a, l) => a + l.say.split(/\s+/).length, 0);
  console.log(`✓ ${name}: ${script.lines.length} lines, ${words} words (~${Math.round(words / (english ? 2.4 : 1.77))} s)`);
}
if (failed.length) console.log(`✗ not written: ${failed.join(", ")} — run again with REELS_ONLY=<numbers>`);
process.exit(failed.length ? 1 : 0);
