/**
 * A film joined from pieces numbers its chapters on: shifts the chapter cards («01 — …») of one piece's plan by an
 * offset and prints the stretches to re-record with patch-cinema (only the cards change; the sound is untouched).
 *   tsx scripts/renumber-chapters.ts <job id> <offset>   →   then: tsx scripts/patch-cinema.ts <job id> <printed ranges>
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { outputDir } from "../server/output";

const [id, off] = process.argv.slice(2);
const file = join(outputDir(), "cinema", id, "plan.json");
const plan = JSON.parse(await readFile(file, "utf8")) as { texts: { text: string; style: string; at: number; until: number }[] };
const ranges: string[] = [];
for (const t of plan.texts) {
  const m = t.style === "kicker" ? String(t.text).match(/^(\d\d) — (.*)$/s) : null;
  if (!m) continue;
  t.text = `${String(Number(m[1]) + Number(off)).padStart(2, "0")} — ${m[2]}`;
  ranges.push(`${Math.max(0, t.at - 0.3).toFixed(2)}-${(t.until + 0.6).toFixed(2)}`);
}
await writeFile(file, JSON.stringify(plan), "utf8");
console.log(ranges.join(","));
