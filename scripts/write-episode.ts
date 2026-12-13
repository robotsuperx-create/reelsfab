/**
 * Writes a long illustrated episode from the owner's outline (chapters, beats, places), chapter by chapter, with
 * the studio's writer, and saves the script plus a readable copy of the narration for review.
 * Each finished part is saved beside the script (<script>.parts.json), so an interrupted run resumes where it stopped.
 * An outline longer than 20 minutes is written as several episodes (<script>-1.json, -2.json, …), never one long video.
 * Usage: tsx scripts/write-episode.ts <outline.json> <script-out.json> [series=story] [piece]  (piece: write only that piece of a long outline)
 */
import "dotenv/config";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { agentEngines, ask } from "../server/services/code-agent";
import { splitOutline, writeLongCinema, type Outline } from "../server/services/cinema/director";
import { CHANNEL_BRAND, MAX_EPISODE_SECONDS, type CinemaSeries } from "../shared/cinema-series";

const [outFile, scriptFile, series = "story", onlyPiece] = process.argv.slice(2);
const outline = JSON.parse((await readFile(outFile, "utf8")).replace(/^﻿/, "")) as Outline;
const e = await agentEngines();
const found = e.claudeCode ? "claude-code" : e.api ? "api" : null;
if (!found) throw new Error("no writer: sign in to Claude Code, or add the Anthropic key (or a DeepSeek key) in the Integrations page");
const engine = found;
async function writeOne(outline: Outline, scriptFile: string, chapterFrom = 1) {
const seconds = outline.chapters.reduce((a, c) => a + c.seconds, 0);
const t0 = Date.now();
const log = async (l: string) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${l}`);
const readable = (lines: { say: string; chapter?: string }[]) => lines.map(l => `${l.chapter ? `\n## ${l.chapter}\n\n` : ""}${l.say}`).join("\n");
const parts: string[] = [];
const partsFile = scriptFile.replace(/\.json$/, ".parts.json");
const saved: ({ say: string; chapter?: string }[] | null)[] = existsSync(partsFile) ? JSON.parse(await readFile(partsFile, "utf8")) : [];
saved.forEach((l, k) => { if (l?.length) parts[k] = `${k === 0 ? `# ${outline.title}\n` : ""}${readable(l)}`; });
const script = await writeLongCinema({
  idea: `${outline.title}\n\nThe owner's outline below is the law: chapters and beats in this order, told in depth.`,
  seconds, format: "16:9", lang: "ar", series: series as CinemaSeries, outline, log,
  ask: (system, prompt, what) => ask(engine, system, prompt, { id: 0, userId: null, what, refType: "cinema" }),
  resume: saved as never,
  onPart: async (k, lines) => {
    saved[k] = lines;
    await writeFile(partsFile, JSON.stringify(saved), "utf8");
    parts[k] = `${k === 0 ? `# ${outline.title}\n` : ""}${readable(lines)}`;
    await writeFile(scriptFile.replace(/\.json$/, ".md"), parts.filter(Boolean).join("\n"), "utf8");
  },
});
// Parts kept from an earlier run carry their lines but not their places: keep the places of the earlier script file.
if (existsSync(scriptFile)) {
  const prior = (JSON.parse(await readFile(scriptFile, "utf8")).backdrops ?? []) as { id: string }[];
  const have = new Set((script.backdrops ?? []).map(b => b.id));
  const used = new Set(script.lines.flatMap(l => l.shots.map(s => s.src ?? "")).filter(s => s.startsWith("draw:")).map(s => s.slice(5)));
  for (const b of prior) if (used.has(b.id) && !have.has(b.id)) (script.backdrops ??= []).push(b as never);
}
// The channel's opening on the film's first piece, its closing on the last; chapters count on across the pieces.
const brand = CHANNEL_BRAND[series as CinemaSeries];
if (brand && !outline.continued) script.intro = { name: brand.name, ...(brand.tagline ? { tagline: brand.tagline } : {}) };
if (brand && !outline.continues) script.outro = { name: brand.name, ...(outline.nextEpisode ? { next: outline.nextEpisode.slice(0, 40) } : {}) };
if (chapterFrom > 1) script.chapterFrom = chapterFrom;
await writeFile(scriptFile, JSON.stringify(script, null, 1), "utf8");
const words = script.lines.reduce((a, l) => a + l.say.split(/\s+/).length, 0);
console.log(`✓ ${script.lines.length} lines, ${words} words (~${Math.round(words / 1.77 / 60)} min), ${script.backdrops?.length ?? 0} backdrops → ${scriptFile}`);
}

// A joined film ("joined": true in the outline) is still written and rendered in pieces of at most 20 minutes, but each
// piece knows how the one before it ended, so the seams carry no recap, hook or goodbye; join the videos afterwards.
const episodes = splitOutline(outline, Math.min(outline.pieceSeconds ?? MAX_EPISODE_SECONDS, MAX_EPISODE_SECONDS));
for (const [k, ep] of episodes.entries()) {
  const file = episodes.length > 1 ? scriptFile.replace(/\.json$/, `-${k + 1}.json`) : scriptFile;
  if (ep.continued && k > 0) {
    const prevFile = scriptFile.replace(/\.json$/, `-${k}.json`);
    if (existsSync(prevFile)) ep.before = (JSON.parse(await readFile(prevFile, "utf8")).lines as { say: string }[]).slice(-2).map(l => l.say).join(" ");
  }
  if (onlyPiece && Number(onlyPiece) !== k + 1) continue;
  console.log(`… ${ep.title}${episodes.length > 1 ? ` (${k + 1}/${episodes.length})` : ""} → ${file}`);
  await writeOne(ep, file, 1 + episodes.slice(0, k).reduce((a, x) => a + x.chapters.length, 0));
}
process.exit(0);
