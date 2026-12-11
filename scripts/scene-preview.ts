/**
 * Preview of illustrated scene shots without voice or server: compiles a script with estimated timings, serves the
 * runtime and saves stills at given seconds. Usage: tsx scripts/scene-preview.ts <script.json> <dir> <t1,t2,...>
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { launchBrowser } from "../server/worker/code-video";
import { cinemaScriptSchema, compileCinema, estimateTiming } from "../shared/cinema";
import { serveCinema } from "../server/services/cinema/recorder";
import { prepareDrawnBackdrops } from "../server/services/cinema/backdrops";

const [file, dir, times] = process.argv.slice(2);
const script = cinemaScriptSchema.parse(JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, "")));
const plan = prepareDrawnBackdrops(compileCinema(script, script.lines.map(l => estimateTiming(l.say))));
let k = 0;
const seen = new Map<string, string>();
for (const n of plan.needs) {
  const s = plan.shots[n.shot] as Record<string, unknown>;
  if (s.type === "scene" && n.src) { if (!seen.has(n.src)) seen.set(n.src, `/a/${n.src.replace(/^bg:/, "")}`); s.img = seen.get(n.src); k++; }
  // Preview only: an archival photo's "wiki" names a file in <dir>/a/ (the real run fetches it from Wikipedia).
  if (s.type === "scene" && n.photos) (s.photos as { img?: string; wiki?: string; query?: string }[]).forEach(ph => { ph.img = `/a/${ph.wiki ?? ph.query}`; });
}
const { needs: _n, cues: _c, lineStarts: _l, ...page } = plan;
await mkdir(dir, { recursive: true });
await writeFile(join(dir, "plan.json"), JSON.stringify(page));
const { url, server } = await serveCinema(dir);
const browser = await launchBrowser(["--ignore-gpu-blocklist", "--enable-webgl", "--use-angle=swiftshader"]);
const p = await browser.newPage({ viewport: { width: plan.w, height: plan.h } });
p.on("console", m => { if (m.type() === "error") console.log("console:", m.text()); });
p.on("pageerror", e => console.log("pageerror:", e.message));
await p.goto(url);
await p.waitForFunction(() => (window as unknown as { READY?: boolean }).READY === true, null, { timeout: 120_000 });
const ts = times === "auto" ? plan.shots.map(s => +(((s.start as number) + (s.end as number)) / 2).toFixed(2)) : times.split(",").map(Number);
for (const t of ts) {
  await p.evaluate(tt => (window as unknown as { renderAt: (x: number) => void }).renderAt(tt), t);
  await p.screenshot({ path: join(dir, `f_${t.toFixed(2)}.jpg`), type: "jpeg", quality: 80 });
}
console.log(`${plan.shots.length} shots, ${plan.duration}s, ${k} scenes, stills: ${ts.join(", ")}`);
await browser.close();
server.close();
