import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { cinemaScriptSchema, compileCinema, estimateTiming } from "../../shared/cinema";
import { CINEMA_BRIEF } from "./cinema/director";

vi.mock("./cinema/index", () => ({ archivalPhoto: vi.fn(async () => null), cutout: async () => false, depthMap: async () => false }));

const example = () => {
  const raw = CINEMA_BRIEF.slice(CINEMA_BRIEF.indexOf("EXAMPLE"));
  return cinemaScriptSchema.parse({ ...JSON.parse(raw.slice(raw.indexOf("{"))), look: "illustrated" });
};

describe("putting back a picture a finished episode went without", () => {
  const dirs: string[] = [];
  afterAll(async () => { for (const d of dirs) await rm(d, { recursive: true, force: true }); });

  it("finds the dropped photo by its shot number and puts it back on its own words", async () => {
    const root = await mkdtemp(join(tmpdir(), "refill-"));
    dirs.push(root);
    process.env.OUTPUT_DIR = root;
    const dir = join(root, "cinema", "job1");
    await mkdir(join(dir, "a"), { recursive: true });
    const script = example();
    const full = compileCinema(script, script.lines.map(l => estimateTiming(l.say)));
    const target = full.needs.find(n => n.wiki === "Mohammad Reza Pahlavi")!;
    const k = target.shot;
    expect(k).toBeGreaterThan(0);
    // What the pipeline made: every other picture saved under its shot number, the portrait missing and taken out.
    const shots = structuredClone(full.shots);
    for (const n of full.needs) {
      if (shots[n.shot].type === "photo" && n.shot !== k) { await writeFile(join(dir, "a", `p${n.shot}.jpg`), "x"); shots[n.shot].img = `/a/p${n.shot}.jpg`; }
      for (const m of (n.photos ?? []).keys()) await writeFile(join(dir, "a", `s${n.shot}p${m}.jpg`), "x");
    }
    shots[k - 1].end = shots[k].end;
    shots.splice(k, 1);
    const { needs: _n, cues: _c, lineStarts, ...page } = full;
    await writeFile(join(dir, "plan.json"), JSON.stringify({ ...page, shots }));
    await writeFile(join(dir, "job.json"), JSON.stringify({ script, lineStarts, log: ["02:39:33 › لا صورة حرة لـ «Mohammad Reza Pahlavi» — يبقى المشهد السابق مكانها"] }));
    await writeFile(join(dir, "description.txt"), "وصف\n\nحقوق الصور:\nWikipedia / Wikimedia Commons: Tehran\n");
    const own = join(root, "shah.jpg");
    await writeFile(own, "jpeg");

    const { refillPhotos } = await import("./cinema/refill");
    const dry = await refillPhotos("job1", { dry: true });
    expect(dry.still).toEqual(["Mohammad Reza Pahlavi"]);
    expect(dry.ranges).toEqual([]);

    const r = await refillPhotos("job1", { map: { "Mohammad Reza Pahlavi": own } });
    expect(r.filled).toEqual(["Mohammad Reza Pahlavi"]);
    expect(r.ranges).toHaveLength(1);
    const after = JSON.parse(await readFile(join(dir, "plan.json"), "utf8")) as { shots: { type: string; start: number; end: number; img?: string }[] };
    expect(after.shots).toHaveLength(full.shots.length);
    const back = after.shots[k];
    expect(back.img).toMatch(/^\/a\/rf\w+p\d+\.jpg$/);
    expect(back.type).toBe("photo");
    expect(Math.abs(back.start - full.shots[k].start)).toBeLessThan(0.35);
    expect(after.shots[k - 1].end).toBe(back.start);
    expect(back.end).toBe(after.shots[k + 1]?.start ?? page.duration);
    expect(r.ranges[0][0]).toBeLessThanOrEqual(back.start);
    expect(r.ranges[0][1]).toBeGreaterThanOrEqual(back.end);
    expect(await readFile(join(dir, "description.txt"), "utf8")).toMatch(/حقوق الصور:\nMohammad Reza Pahlavi: picture supplied by the channel\nWikipedia/);
    expect(await readFile(join(dir, "credits.txt"), "utf8")).toMatch(/Mohammad Reza Pahlavi: picture supplied by the channel/);
    // A second run finds nothing missing.
    const again = await refillPhotos("job1", {});
    expect(again.filled).toEqual([]);
    expect(again.ranges).toEqual([]);
  });
});
