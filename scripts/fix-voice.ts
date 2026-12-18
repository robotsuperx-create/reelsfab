/**
 * The narrator's slips, found and fixed (owner, 13 Dec 2026: "always check what the speaker says — he sometimes makes
 * mistakes"). The final check already hears every line again and lists the words heard differently (qc.json); here
 * the writer separates the voice's real slips (a name said wrong, a foreign word, a vowel that changes the meaning) from
 * the listener's noise, writes each slipped word the way it must sound into the studio's pronunciation list
 * (tools/cinema/pronounce.json — every later film benefits), then voices those lines again and re-records their
 * stretch of picture. Without --apply it only reports.
 *   tsx scripts/fix-voice.ts <job id> [--apply]
 */
import "dotenv/config";
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { agentEngines, ask } from "../server/services/code-agent";
import { getCinemaJob } from "../server/services/cinema";
import { outputDir } from "../server/output";
import { wordKey, type CinemaScript } from "../shared/cinema";

const run = promisify(execFile);
const [id, flag] = process.argv.slice(2);
const apply = flag === "--apply";
const dir = join(outputDir(), "cinema", id);
const job = await getCinemaJob(id);
if (!job?.script) throw new Error("no such job");
const script = job.script as CinemaScript;
const qc = JSON.parse(await readFile(join(dir, "qc.json"), "utf8").catch(() => "{}")) as { voice?: { misses?: { line: number; expected: string; heard: string }[] } };
const misses = qc.voice?.misses ?? [];
if (!misses.length) { console.log("✓ no words heard differently — nothing to fix"); process.exit(0); }

const e = await agentEngines();
const found = e.claudeCode ? "claude-code" : e.api ? "api" : null;
if (!found) throw new Error("no writer available");
const engine = found;

const listing = misses.map(m => `line ${m.line}: «${script.lines[m.line - 1]?.say ?? ""}» — written «${m.expected}», heard «${m.heard}»`).join("\n");
// An English film is read by an English voice: its fixes are English respellings in Latin letters (an Arabic spelling
// read by an English voice comes out as seconds of noise, and the line no longer fits its place).
const english = script.lang === "en";
const HOW = english
  ? `For each real slip give the word exactly as written in the line ("word") and how the voice must read it ("speak"): a respelling in plain English letters that an English text-to-speech voice reads correctly (e.g. Toschi → Toskee, Mageau → Mazho, Eycke → Iker), one word, no hyphens, no accents, no IPA, never another alphabet. A common English word the recogniser simply misheard is NOT a slip.`
  : `For each real slip give the word exactly as written in the line ("word") and how the voice must read it ("speak"): full Arabic vowels (tashkeel) for Arabic, or a phonetic Arabic/English spelling that a voice engine reads correctly (e.g. «إِبْسْتِين» for إبستين, "Ep-steen" style is not allowed in Arabic lines).`;
const askSlips = (extra: string) => ask(engine, `You are a strict ${english ? "English" : "Arabic and English"} voice-over director. Answer with JSON only.`, `A text-to-speech narrator read these lines; a speech recogniser then heard some words differently. Most differences are the recogniser's noise (numbers written as words, a dropped article, a spelling variant, a word split in two).${english ? "" : " The recogniser also hears the interdental letters badly: ذ comes out as ث، ز or ظ, ث as س or ف, ظ as ض — on 13 Dec the voice's «الذِّلَّة» was heard as الثل، الزلة، منذلة and الظل from the same audio — so a swap among these letters alone is its noise, not a slip."} Keep ONLY the narrator's real slips: a proper name or foreign word pronounced wrongly, or a vowel/consonant that changes the word.
${HOW}
${listing}
"name": true only for a proper name or foreign word (learnt for every later film); false for an ordinary Arabic word, whose vowels depend on its sentence (fixed in this line only).
JSON: {"slips":[{"line":<n>,"word":"<as written>","speak":"<as it must sound>","name":true|false,"why":"<≤ 8 words>"}]}${extra}`, { id: 0, userId: null, what: "مراجعة نطق المعلّق", refType: "cinema" });
type Slip = { line: number; word: string; speak: string; name?: boolean; why: string };
/** The writer's answer, read as JSON; a broken answer (an unescaped quote inside "why", say) is asked for again, twice at most. */
async function readSlips(): Promise<Slip[]> {
  let extra = "";
  for (let attempt = 1; ; attempt++) {
    const raw = await askSlips(extra);
    // The writer sometimes leaves a stray quote after a number ("line":67","word":…): mend that before reading.
    const text = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1).replace(/("line"\s*:\s*\d+)"(?=\s*,)/g, "$1");
    try { return (JSON.parse(text) as { slips?: Slip[] }).slips ?? []; }
    catch (err) {
      if (attempt >= 3) throw err;
      console.log(`… the answer was not valid JSON (${(err as Error).message.slice(0, 80)}); asking again`);
      extra = "\nYour previous answer was not valid JSON. Answer again with valid JSON only: no quotes inside strings, no comments.";
    }
  }
}
const slips = (await readSlips())
  .filter(s => script.lines[s.line - 1]?.say.includes(s.word.replace(/[ً-ْ]/g, "")) || script.lines[s.line - 1]?.say.includes(s.word))
  // An English line is only ever respelt in Latin letters.
  .filter(s => !english || /^[A-Za-z][A-Za-z' ]*$/.test(s.speak.trim()))
  // An English neural voice says ordinary words right; a "slip" on one is Whisper mishearing it ("Planes" heard as
  // "Plains"), and a respelling ("Playnz") only risks sounding worse. English films fix names and foreign words only.
  .filter(s => !english || (s.name && s.speak.trim().toLowerCase() !== s.word.replace(/[^A-Za-z' ]/g, "").toLowerCase()));
if (!slips.length) { console.log(`✓ ${misses.length} differences heard, none is a real slip of the narrator`); process.exit(0); }
for (const s of slips) console.log(`line ${s.line}: «${s.word}» → «${s.speak}»${s.name ? " [name: learnt]" : " [this line only]"} (${s.why})`);
if (!apply) { console.log("(report only — run again with --apply to fix)"); process.exit(0); }

// 1. The pronunciation list learns names and foreign words (keys are written without vowels, as the list expects).
//    An ordinary word is not learnt: its vowels depend on the sentence ("حقّ" is حقٌّ here, حقِّ there).
const lexFile = join(process.cwd(), "tools/cinema/pronounce.json");
const lex = JSON.parse((await readFile(lexFile, "utf8")).replace(/^\uFEFF/, "")) as Record<string, string>;
for (const s of slips) if (s.name) lex[s.word.replace(/[ً-ْٰ]/g, "")] = s.speak;
await writeFile(lexFile, `${JSON.stringify(lex, null, 1)}\n`, "utf8");
/** The line as the voice reads it, with this line's ordinary words written the way they must sound. */
const spoken = (n: number) => {
  const line = script.lines[n];
  let text = line.speak ?? line.say;
  for (const s of slips.filter(x => x.line - 1 === n && !x.name)) {
    const key = wordKey(s.word);
    text = text.split(/(\s+)/).map(tok => (wordKey(tok) === key ? tok.replace(/[\p{L}\p{M}]+/u, s.speak.replace(/[^\p{L}\p{M}]/gu, "")) : tok)).join("");
  }
  return text;
};

// 2. The lines voiced again in one go (one sound mix, one backup), then their picture re-recorded.
const ranges: [number, number][] = [];
const args: string[] = [];
for (const n of [...new Set(slips.map(s => s.line - 1))].sort((a, b) => a - b)) {
  const line = script.lines[n];
  const spec = join(dir, `fix-voice-line${n}.json`);
  const speak = spoken(n);
  await writeFile(spec, JSON.stringify({ say: line.say, ...(speak !== line.say ? { speak } : {}) }), "utf8");
  args.push(String(n), spec);
}
try {
  const { stdout } = await run(process.execPath, ["--import", "tsx", "scripts/revoice-line.ts", id, ...args], { maxBuffer: 16 * 1024 * 1024 });
  for (const l of stdout.split("\n")) if (/^[✓✗]/.test(l)) console.log(l);
  const m = stdout.match(/patch-cinema\.ts \S+ (\S+)/);
  if (m) for (const r of m[1].split(",")) { const [a, b] = r.split("-").map(Number); ranges.push([a, b]); }
} catch (err) {
  console.log(`✗ ${(err as { stderr?: string }).stderr?.split("\n").find(Boolean) ?? err}`);
}
if (!ranges.length) process.exit(0);
// Overlapping stretches are recorded once.
ranges.sort((a, b) => a[0] - b[0]);
const merged: [number, number][] = [];
for (const r of ranges) { const last = merged.at(-1); if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push([...r]); }
const spec = merged.map(([a, b]) => `${a}-${b}`).join(",");
await run(process.execPath, ["--import", "tsx", "scripts/patch-cinema.ts", id, spec], { maxBuffer: 16 * 1024 * 1024 });
console.log(`✓ ${slips.length} slips fixed on ${merged.length} stretches (${spec}); the list now has ${Object.keys(lex).length} words`);
process.exit(0);
