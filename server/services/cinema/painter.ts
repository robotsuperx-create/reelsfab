/**
 * The paint room: places drawn in code. A description goes to the writer, which answers with drawing code for the
 * house pen (the same ink, hatching, palettes and pieces as every built-in backdrop); the code is painted in the
 * headless browser, errors go back for a fix, and one look at the picture polishes it. Pictures and their code are
 * kept in a library (output/cinema-bg/library) so an episode, the studio page and a re-render all share them.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { launchBrowser } from "../../worker/code-video";
import { serveCinema } from "./recorder";
import { outputDir } from "../../output";
import type { DrawSpec } from "../../../shared/cinema";

export const paintLibrary = () => join(outputDir(), "cinema-bg", "library");
/** The picture's address for signed-in members. */
export const paintingUrl = (p: Pick<Painting, "id" | "updated">) => `/api/output/cinema-bg/library/${p.id}.jpg?v=${encodeURIComponent(p.updated)}`;
export type PaintTime = "day" | "dawn" | "dusk" | "night";
export type Painting = { id: string; prompt: string; time: PaintTime; code: string; created: string; updated: string; error?: string | null };
export type AskPaint = (system: string, prompt: string, what: string, images?: Buffer[]) => Promise<string>;

/** What the writer of drawing code is told: the pen, the page and the house style. */
export const PAINT_SYSTEM = `You paint ONE background picture for an illustrated documentary, in code. You write the BODY of a JavaScript function that receives the pen \`k\` and draws on a 1920×1080 canvas (x right, y down). Answer with the code only, no fences, no explanation.

HOUSE STYLE (every picture of the channel looks like this — follow it):
- Hand-drawn comic illustration: bold dark ink outlines (the pen's shapes wobble a little by themselves), flat muted fills, cross-hatched shadows (k.hatch) on the shaded side of every big volume, one warm glowing accent (k.glow).
- A wide cinematic establishing shot with depth: paint BACK TO FRONT — sky, far silhouettes (smaller, paler: k.mix(color, skyColor, 0.4)), middle ground, near ground.
- Keep the LOWER 30% (y > 760) mostly open floor/ground: the round characters stand there. Big objects go to the sides or the back.
- NO people, NO letters, numbers, words, logos or real flags (a flag is plain colour stripes only).
- Colours: pass fills through k.tone(color) so the time of day lights them (night is cool and dim, dusk warm). Palette: warm sand/ochre/olive/terracotta with muted blues; avoid pure saturated colours.
- Rich but readable: 25–80 drawn elements, varied sizes; repeat elements in loops with k.R() variation (k.R() is a seeded 0..1 random).

THE PEN k (all sizes in pixels of the 1920×1080 page):
- k.W=1920, k.H=1080, k.time ("day"|"dawn"|"dusk"|"night"), k.T (the time palette: k.T.sky = [top, middle, horizon] colours, k.T.lit 0..1 how many windows are lit), k.INK (ink colour), k.ctx (the raw CanvasRenderingContext2D, for anything else: gradients, arcs, bezier curves).
- k.R() random 0..1 (seeded, same picture every time); k.mix(c1, c2, t) blends two #rrggbb colours; k.lerp(a, b, t); k.clamp(v, a, b); k.tone(c) lights a colour for the time of day.
- Outdoor base: k.sky(horizon=0.62) fills a gradient sky (stars and moon at night, sun glow otherwise); k.ground(y, color="#c9a87a", lines=true) a ground plane from y down with texture strokes; k.cloud(x, y, scale).
- Shapes (inked + filled; fill null = outline only; sw = ink width, default 4): k.shape([[x,y],...], fill, sw) any polygon; k.rect(x, y, w, h, fill, sw); k.ellipse(cx, cy, rx, ry, fill, sw); k.line(x1, y1, x2, y2, sw=3, color=k.INK, alpha=1); k.box(x, y, w, h) → the 4 points of a rectangle (for hatch/shape).
- Light and shade: k.hatch(points, angle=35, gap=9, alpha=0.32) cross-hatches inside a polygon; k.glow(x, y, radius, color="#ffcf80", alpha=0.5) a soft light (lamps, fire, sunset, screens).
- Ready pieces (already in the house style): k.building(style, x, baseY, w, h) styles "old-arab" | "gulf" (glass towers) | "western" | "persian" | "levant" | "ruins"; k.dome(cx, baseY, r, color="#2aa6a0", minarets=true); k.palm(x, baseY, scale); k.lamp(x, baseY, h=160) street lamp; k.tent(x, y, scale, fill); k.ship(x, y, scale); k.warship(x, y, scale); k.crane(x, baseY, scale) port crane; k.pumpjack(x, baseY, scale) oil pump; k.smoke(x, y) a rising smoke column; k.rubble() a field of rubble and smoke over the lower part.
- Rooms: k.room(wallColor="#d8c7a8", floorColor="#8a6a4c", {floor: 0.66, panel: "#hex"}) paints wall + perspective floor and RETURNS the floor's y; k.windowView(x, y, w, h, style) a window with a city outside; k.flag(x, baseY, ["#hex", ...]) a stand with a plain striped flag; k.bookshelf(x, y, w, h); k.desk(x, y, w); k.deskLamp(x, y); k.chalkboard(x, y, w, h) with wordless diagrams; k.scales(x, y, scale) balance of justice.
- Draw things the pen has no piece for (a bridge, a stadium, a pipeline, a parliament, a tank, a satellite dish, an airport, a mosque interior, a cave...) yourself from k.shape / k.rect / k.ellipse / k.ctx curves, inked and hatched like the rest.

Write plain modern JavaScript (const/let, loops, helper functions inside the body). No async, no fetch, no DOM, no images, no text drawing (no fillText). Finish in under a second.`;

const hashId = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 12);
/** The library id of a description at a time of day (same words → same picture). */
export const paintingId = (prompt: string, time: PaintTime = "day") => hashId(`${time}|${prompt.trim().toLowerCase()}`);

/** Pulls the function body out of an answer (fences, a wrapping function, or plain code). */
export function extractCode(text: string) {
  let t = text.trim();
  const fence = t.match(/```(?:js|javascript)?\s*\n([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  const wrap = t.match(/^(?:function\s*\w*\s*\(\s*k\s*\)|\(\s*k\s*\)\s*=>)\s*\{([\s\S]*)\}\s*;?$/);
  if (wrap) t = wrap[1].trim();
  return t;
}

/* ------------------------------------------------------------ painting in the browser */

type Easel = { browser: Browser; page: import("playwright-core").Page; close: () => Promise<void> };
/** Opens the paint page once (a painting session can paint many pictures on it). */
export async function openEasel(): Promise<Easel> {
  await mkdir(paintLibrary(), { recursive: true });
  const { url, server } = await serveCinema(paintLibrary());
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.goto(url + "paint.html");
  await page.waitForFunction(() => (window as unknown as { READY?: boolean }).READY === true, null, { timeout: 60_000 });
  return { browser, page, close: async () => { await browser.close().catch(() => {}); server.close(); } };
}

/** Paints a spec on an open easel: the JPEG and the error of custom code, if it broke (then the picture is the fallback). */
export async function paintOn(easel: Easel, spec: DrawSpec, w = 1920, h = 1080) {
  const run = easel.page.evaluate(([s, ww, hh]) => (window as unknown as { paint: (a: unknown, b: number, c: number) => Promise<{ image: string; error: string | null }> }).paint(s, ww as number, hh as number), [spec, w, h] as const);
  const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error("الرسم استغرق أكثر من 20 ثانية (حلقة لا تنتهي؟)")), 20_000));
  const r = await Promise.race([run, timeout]);
  return { jpg: Buffer.from(r.image.split(",")[1], "base64"), error: r.error };
}

/** Paints one spec in a fresh browser (for the studio page and previews). */
export async function paintSpec(spec: DrawSpec, w = 1920, h = 1080) {
  const easel = await openEasel();
  try {
    return await paintOn(easel, spec, w, h);
  } catch (e) {
    // A hung page (an endless loop in custom code) cannot paint again: the easel is thrown away with it.
    return { jpg: null, error: e instanceof Error ? e.message : String(e) };
  } finally {
    await easel.close();
  }
}

/* ------------------------------------------------------------ writing the code */

/**
 * Writes the drawing code for a description: write → paint → fix errors (≤2) → one look at the picture → keep the
 * better version. Saves it in the library and returns it.
 */
export async function paintCode(prompt: string, o: { time?: PaintTime; ask: AskPaint; log?: (l: string) => void; seed?: number; look?: boolean }): Promise<Painting & { jpg: Buffer }> {
  const time = o.time ?? "day";
  const log = o.log ?? (() => {});
  const task = `PLACE: ${prompt.trim()}\nTIME OF DAY: ${time} (the pen already lights colours for it through k.tone and k.sky).`;
  let code = extractCode(await o.ask(PAINT_SYSTEM, task, "رسم مكان بالكود"));
  const easel = await openEasel();
  const spec = (c: string): DrawSpec => ({ kind: "custom", time, code: c, prompt, ...(o.seed !== undefined ? { seed: o.seed } : {}) });
  try {
    let shot: { jpg: Buffer | null; error: string | null } = { jpg: null, error: null };
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        shot = await paintOn(easel, spec(code));
      } catch (e) {
        shot = { jpg: null, error: e instanceof Error ? e.message : String(e) };
      }
      if (!shot.error) break;
      if (attempt === 2) break;
      log(`  ↻ إصلاح خطأ في كود الرسم: ${shot.error.slice(0, 120)}`);
      code = extractCode(await o.ask(PAINT_SYSTEM, `${task}\n\nYOUR CODE:\n${code}\n\nIT FAILED WITH: ${shot.error}\nReturn the whole corrected function body.`, "رسم مكان بالكود (إصلاح)"));
    }
    if (shot.error || !shot.jpg) throw new Error(`تعذّر رسم «${prompt.slice(0, 60)}» بالكود: ${shot.error ?? "بلا صورة"}`);
    // One look: the writer sees its picture and improves composition, depth and the empty floor.
    if (o.look !== false) {
      const small = await paintOn(easel, spec(code), 960, 540).catch(() => null);
      const better = extractCode(await o.ask(PAINT_SYSTEM, `${task}\n\nYOUR CODE:\n${code}\n\nThe attached image is what it painted. Judge it as the channel's art director: is the place recognisable at a glance? depth (far/middle/near)? hatching on shaded sides? one warm accent? lower 30% open for the characters? nothing that looks like text? Fix the weakest points and return the whole improved function body.`, "رسم مكان بالكود (تحسين)", small ? [small.jpg] : []));
      const again = await paintOn(easel, spec(better)).catch(e => ({ jpg: null, error: e instanceof Error ? e.message : String(e) }));
      if (!again.error && again.jpg) { code = better; shot = again; } else log("  · بقيت النسخة الأولى (التحسين لم يُرسم)");
    }
    const now = new Date().toISOString();
    const painting: Painting = { id: paintingId(prompt, time), prompt: prompt.trim(), time, code, created: now, updated: now, error: null };
    await savePainting(painting, shot.jpg!);
    return { ...painting, jpg: shot.jpg! };
  } finally {
    await easel.close();
  }
}

/* ------------------------------------------------------------ the library */

const fileOf = (id: string, ext: "json" | "jpg") => {
  if (!/^[a-z0-9-]{4,40}$/.test(id)) throw new Error("bad id");
  return join(paintLibrary(), `${id}.${ext}`);
};
export async function savePainting(p: Painting, jpg: Buffer) {
  await mkdir(paintLibrary(), { recursive: true });
  const old = await getPainting(p.id).catch(() => null);
  await writeFile(fileOf(p.id, "json"), JSON.stringify({ ...p, created: old?.created ?? p.created }, null, 1));
  await writeFile(fileOf(p.id, "jpg"), jpg);
}
export async function getPainting(id: string): Promise<Painting | null> {
  try {
    return JSON.parse(await readFile(fileOf(id, "json"), "utf8")) as Painting;
  } catch {
    return null;
  }
}
export async function listPaintings(): Promise<Painting[]> {
  const names = await readdir(paintLibrary()).catch(() => [] as string[]);
  const all = await Promise.all(names.filter(n => n.endsWith(".json")).map(n => getPainting(n.slice(0, -5))));
  return all.filter((p): p is Painting => !!p).sort((a, b) => b.updated.localeCompare(a.updated));
}
export async function removePainting(id: string) {
  await rm(fileOf(id, "json"), { force: true });
  await rm(fileOf(id, "jpg"), { force: true });
}
/** Re-paints a painting after its code (or time) was edited by hand. Keeps the old picture when the new code breaks. */
export async function repaint(id: string, change: { code?: string; time?: PaintTime }) {
  const p = await getPainting(id);
  if (!p) throw new Error("الرسمة غير موجودة");
  const next = { ...p, code: change.code ?? p.code, time: change.time ?? p.time };
  const shot = await paintSpec({ kind: "custom", time: next.time, code: next.code, prompt: next.prompt });
  if (shot.error || !shot.jpg) return { ok: false as const, error: shot.error ?? "بلا صورة" };
  await savePainting({ ...next, updated: new Date().toISOString(), error: null }, shot.jpg);
  return { ok: true as const };
}

/** Rewrites a painting's code from a note in plain words ("add a crowd of flags", "make it night rain"), looking at it. */
export async function revisePainting(id: string, note: string, ask: AskPaint) {
  const p = await getPainting(id);
  if (!p) throw new Error("الرسمة غير موجودة");
  const easel = await openEasel();
  try {
    const before = await paintOn(easel, { kind: "custom", time: p.time, code: p.code, prompt: p.prompt }, 960, 540).catch(() => null);
    const task = `PLACE: ${p.prompt}\nTIME OF DAY: ${p.time}\n\nYOUR CODE:\n${p.code}\n\nThe attached image is what it paints now. THE OWNER ASKS: ${note.trim()}\nApply it (keep everything else that works) and return the whole function body.`;
    let code = extractCode(await ask(PAINT_SYSTEM, task, "تعديل رسم بالكود", before ? [before.jpg] : []));
    let shot = await paintOn(easel, { kind: "custom", time: p.time, code, prompt: p.prompt }).catch(e => ({ jpg: null, error: e instanceof Error ? e.message : String(e) }));
    if (shot.error) {
      code = extractCode(await ask(PAINT_SYSTEM, `${task}\n\nYOUR NEW CODE:\n${code}\n\nIT FAILED WITH: ${shot.error}\nReturn the whole corrected function body.`, "تعديل رسم بالكود (إصلاح)"));
      shot = await paintOn(easel, { kind: "custom", time: p.time, code, prompt: p.prompt }).catch(e => ({ jpg: null, error: e instanceof Error ? e.message : String(e) }));
    }
    if (shot.error || !shot.jpg) throw new Error(`لم يُرسم التعديل: ${shot.error ?? "بلا صورة"}`);
    await savePainting({ ...p, code, updated: new Date().toISOString(), error: null }, shot.jpg);
  } finally {
    await easel.close();
  }
}

/**
 * Before an episode is voiced: every custom backdrop that has a description but no code yet is painted in code
 * (from the library when the same place was painted before). The code is written into the script so a retry reuses it.
 */
export async function paintCustomBackdrops<S extends { backdrops?: { id: string; draw?: DrawSpec; prompt?: string }[] }>(script: S, ask: AskPaint | null, log: (l: string) => void | Promise<void>): Promise<S> {
  const todo = (script.backdrops ?? []).filter(b => b.draw?.kind === "custom" && !b.draw.code?.trim());
  if (!todo.length) return script;
  if (!ask) throw new Error(`في الحلقة ${todo.length} مكانًا مخصّصًا يُرسم بالكود، ولا كاتب متاح — اربط Claude Code أو مفتاح Anthropic`);
  const backdrops = [...(script.backdrops ?? [])];
  // An episode needs many places (one every ~8 s): several painters work at once, each on its own easel.
  const workers = Math.max(1, Math.min(4, Number(process.env.CINEMA_PAINTERS) || 4));
  let next = 0, done = 0;
  const failed: string[] = [];
  const one = async () => {
    for (;;) {
      const k = next++;
      if (k >= todo.length) return;
      const b = todo[k];
      const prompt = (b.draw!.prompt || b.prompt || b.id).trim();
      const time = (b.draw!.time ?? "day") as PaintTime;
      const known = await getPainting(paintingId(prompt, time));
      try {
        const code = known?.code ?? (await paintCode(prompt, { time, ask, log: l => void log(l) })).code;
        const i = backdrops.findIndex(x => x.id === b.id);
        backdrops[i] = { ...b, draw: { ...b.draw!, code } };
        await log(`› رُسم المكان «${prompt.slice(0, 70)}» (${++done}/${todo.length})${known ? " — من المكتبة" : ""}`);
      } catch (e) {
        failed.push(b.id);
        await log(`✗ لم يُرسم «${prompt.slice(0, 60)}»: ${e instanceof Error ? e.message.slice(0, 120) : e}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(workers, todo.length) }, one));
  // A place that could not be painted at all is drawn as a study rather than stopping the whole episode.
  for (const id of failed) { const i = backdrops.findIndex(x => x.id === id); if (i >= 0) backdrops[i] = { ...backdrops[i], draw: { kind: "study", time: backdrops[i].draw?.time ?? "day" } as DrawSpec }; }
  await log(`✓ رُسمت ${done} أماكن جديدة بالكود${failed.length ? ` (${failed.length} لم تُرسم فصارت غرفة الراوي)` : ""}`);
  return { ...script, backdrops };
}
