/**
 * Writes one episode of a story channel from a brief, as the studio does from an idea, but only the writing: the
 * photo dossier first (photo channels), then the outline and the chapters, the channel's opening and closing, its
 * voice, music and set. The script is then rendered with run-cinema.ts. Each finished part is saved beside the
 * script (<script>.parts.json) and the outline too (<script>.outline.json), so an interrupted run resumes.
 * Usage: tsx scripts/write-series-episode.ts <brief.txt> <script-out.json> <series> [seconds=1200] [next episode title]
 */
import "dotenv/config";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { agentEngines, ask } from "../server/services/code-agent";
import { buildDossier, dossierBrief } from "../server/services/cinema/dossier";
import { writeLongCinema, type Outline } from "../server/services/cinema/director";
import { channelOfSeries } from "../shared/cinema-channels";
import { CHANNEL_BRAND, CINEMA_SERIES_INFO, PHOTO_BOARD_SERIES, type CinemaSeries } from "../shared/cinema-series";

const [briefFile, scriptFile, seriesArg, secondsArg, nextEpisode] = process.argv.slice(2);
if (!briefFile || !scriptFile || !seriesArg) throw new Error("usage: tsx scripts/write-series-episode.ts <brief.txt> <script-out.json> <series> [seconds] [next episode]");
const series = seriesArg as CinemaSeries;
const seconds = Number(secondsArg) || CINEMA_SERIES_INFO[series].seconds;
const brief = (await readFile(briefFile, "utf8")).replace(/^\uFEFF/, "").trim();
const lang = channelOfSeries(series)?.language ?? "en";
const e = await agentEngines();
const engine = e.claudeCode ? "claude-code" : e.api ? "api" : null;
if (!engine) throw new Error("no writer: sign in to Claude Code, or add the Anthropic key (or a DeepSeek key) in the Integrations page");
const t0 = Date.now();
const log = async (l: string) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${l}`);
const askIt = (system: string, prompt: string, what: string) => ask(engine, system, prompt, { id: 0, userId: null, what, refType: "cinema" });

// 1. The dossier (verified Wikipedia titles and the timeline of moments), kept for a re-run.
let idea = brief;
const dossierFile = scriptFile.replace(/\.json$/, ".dossier.json");
if (PHOTO_BOARD_SERIES.includes(series)) {
  try {
    const d = existsSync(dossierFile) ? JSON.parse(await readFile(dossierFile, "utf8")) : await buildDossier(brief, askIt, { lang, log });
    await writeFile(dossierFile, JSON.stringify(d, null, 1), "utf8");
    idea = `${brief}\n\n${dossierBrief(d)}`;
  } catch (err) {
    await log(`› dossier failed (${err instanceof Error ? err.message.slice(0, 120) : err}) — writing without it`);
  }
}

// 2. The outline, planned once and kept (a re-run writes the missing parts of the same plan).
const outlineFile = scriptFile.replace(/\.json$/, ".outline.json");
const outline: Outline | undefined = existsSync(outlineFile) ? JSON.parse(await readFile(outlineFile, "utf8")) : undefined;
const partsFile = scriptFile.replace(/\.json$/, ".parts.json");
const saved: unknown[] = existsSync(partsFile) ? JSON.parse(await readFile(partsFile, "utf8")) : [];
const readable = (lines: { say: string; chapter?: string }[]) => lines.map(l => `${l.chapter ? `\n## ${l.chapter}\n\n` : ""}${l.say}`).join("\n");
const parts: string[] = [];
const script = await writeLongCinema({
  idea, seconds, format: "16:9", lang, series, log, ask: askIt,
  ...(outline ? { outline } : {}),
  resume: saved as never,
  onOutline: async o => { await writeFile(outlineFile, JSON.stringify(o, null, 1), "utf8"); },
  onPart: async (k, lines) => {
    saved[k] = lines;
    await writeFile(partsFile, JSON.stringify(saved), "utf8");
    parts[k] = readable(lines);
    await writeFile(scriptFile.replace(/\.json$/, ".md"), parts.filter(Boolean).join("\n"), "utf8");
  },
});

// 3. The channel's own set, voice, opening and closing.
const info = CINEMA_SERIES_INFO[series];
const brand = CHANNEL_BRAND[series];
script.voice = info.voice;
script.music = info.music as typeof script.music;
if (series === "crime") script.wall = "evidence";
if (brand) {
  script.intro = { name: brand.name, ...(brand.tagline ? { tagline: brand.tagline } : {}) };
  script.outro = { name: brand.name, ...(nextEpisode ? { next: nextEpisode.slice(0, 40) } : {}) };
}
await writeFile(scriptFile, JSON.stringify(script, null, 1), "utf8");
const words = script.lines.reduce((a, l) => a + l.say.split(/\s+/).length, 0);
console.log(`✓ «${script.title}»: ${script.lines.length} lines, ${words} words (~${Math.round(words / (lang === "ar" ? 1.77 : 2.4) / 60)} min) → ${scriptFile}`);
process.exit(0);
