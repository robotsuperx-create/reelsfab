/**
 * Renders a cinema script file in this process (same pipeline as the studio's "from script"): voice, pictures,
 * recording, mix, quality check and publish package. The job appears in the studio's Cinema list.
 *   tsx scripts/run-cinema.ts tools/cinema/episodes/<name>.json [series]
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { cinemaScriptSchema } from "../shared/cinema";
import { getCinemaJob, startCinemaJob } from "../server/services/cinema";
import type { CinemaSeries } from "../shared/cinema-series";

const series = process.argv[3] as CinemaSeries | undefined;

const script = cinemaScriptSchema.parse(JSON.parse((await readFile(process.argv[2], "utf8")).replace(/^\uFEFF/, "")));
const { id } = await startCinemaJob({ idea: script.title, script, userId: null, options: { format: script.format, seconds: 0, voice: script.voice, music: script.music, facts: false, ...(series ? { series } : {}) } });
console.log("job", id);
let last = 0;
for (;;) {
  await new Promise(r => setTimeout(r, 5000));
  const j = await getCinemaJob(id);
  if (!j) continue;
  for (const l of j.log.slice(last)) console.log(l);
  last = j.log.length;
  if (j.status === "done" || j.status === "failed") { console.log(j.status, j.error ?? j.video ?? ""); process.exit(j.status === "done" ? 0 : 1); }
}
