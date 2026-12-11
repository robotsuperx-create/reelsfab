/**
 * Reads a written episode before it is voiced: length, the writer's own problem list, and the channel's wording rules
 * (third person, honorifics, no critics section, revered people never drawn as cartoons).
 * Usage: tsx scripts/check-episode.ts <script.json> [series=story]
 */
import { readFile } from "node:fs/promises";
import { cinemaScriptSchema } from "../shared/cinema";
import type { CinemaSeries } from "../shared/cinema-series";
import { scriptProblems, speaksAsTheCountry } from "../server/services/cinema/director";

const [file, series = "story"] = process.argv.slice(2);
const s = cinemaScriptSchema.parse(JSON.parse((await readFile(file, "utf8")).replace(/^﻿/, "")));
const plain = (t: string) => t.replace(/[ً-ْٰـ]/g, "");
const words = s.lines.reduce((n, l) => n + l.say.split(/\s+/).filter(Boolean).length, 0);
console.log(`${s.lines.length} lines, ${words} words ≈ ${Math.round(words / 1.77 / 60)} min, ${s.backdrops?.length ?? 0} backdrops`);

const notes: string[] = [];
let chapter = "(open)";
const firstInChapter = new Map<string, boolean>();
const REVERED = /الحسين|العباس|زينب|السجاد|علي الأكبر|القاسم|الرضيع|عبد الله بن الحسين|فاطمة|الإمام علي/;
const BANNED: [RegExp, string][] = [
  [/(معاوية|يزيد)[^.،]{0,12}رضي الله/, "no blessing on Muawiya or Yazid"],
  [/الرافضة/, 'say "الشيعة الإمامية الاثنا عشرية"'],
  [/في هذه الحلقة|في هذا الفصل/, "no 'in this episode/chapter'"],
  [/المنتقد|يرى المعارضون|يقول المعارضون|الطرف الآخر|في المقابل يرى/, "no critics' section"],
];
s.lines.forEach((l, i) => {
  if (l.chapter) { chapter = l.chapter; firstInChapter.clear(); }
  const say = plain(l.say);
  const we = speaksAsTheCountry(l.say);
  if (we) notes.push(`${i + 1} [${chapter}] speaks as the country: "${we}" — ${l.say}`);
  for (const [re, why] of BANNED) if (re.test(say)) notes.push(`${i + 1} [${chapter}] ${why}: ${l.say}`);
  if (/يزيد/.test(say) && !/يزيد بن|الحر بن يزيد/.test(say) && !firstInChapter.get("yazid")) {
    firstInChapter.set("yazid", true);
    if (!/يزيد لعنه الله/.test(say)) notes.push(`${i + 1} [${chapter}] first "يزيد" of the chapter without "لعنه الله": ${l.say}`);
  }
  for (const [name, honor] of [["الخميني", "قدس سره"], ["الخامنئي", "قدس سره"]] as const) {
    if (say.includes(name) && !firstInChapter.get(name)) {
      firstInChapter.set(name, true);
      if (!say.replace(/[ّ]/g, "").includes(honor)) notes.push(`${i + 1} [${chapter}] first "${name}" of the chapter without "${honor}": ${l.say}`);
    }
  }
  // Revered people named in the line: any round (cartoon) figure in its shots must not be them — listed for a look.
  if (REVERED.test(say)) for (const sh of l.shots) for (const f of sh.figures ?? []) if (f.kind !== "noble" && f.wear !== "glasses") notes.push(`${i + 1} [${chapter}] names a revered person and has a round figure (${f.wear ?? "-"}, ${f.color ?? "-"}) — check it is not them`);
});
const probs = scriptProblems(s, Math.round(words / 1.77), series as CinemaSeries).filter(p => !/the narration has|give it 2–3|is long \(|shot types/.test(p)); // pacing notes are the writer's, not blockers
console.log(`\nwriter checks (${probs.length}):\n${probs.slice(0, 60).map(p => `- ${p}`).join("\n")}`);
console.log(`\nwording (${notes.length}):\n${notes.map(n => `- ${n}`).join("\n")}`);
