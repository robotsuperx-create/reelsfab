/**
 * Publish package for a finished cinema video: YouTube/Facebook title, description (hook, chapters with timestamps,
 * sources from the fact gate, picture credits, AI-voice disclosure), tags, three alternative opening lines to test,
 * and a 1280×720 thumbnail made from the best-scored frame with a few huge words on it.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { CinemaScript } from "../../../shared/cinema";
import { extractJsonObject } from "../../../shared/code-craft/storyboard";
import { launchBrowser } from "../../worker/code-video";

export type PublishPackage = { title: string; description: string; tags: string[]; thumbText: string; hooks: string[]; chapters: string[]; thumbnail?: string };

export const stamp = (t: number) => {
  const s = Math.max(0, Math.floor(t));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
};

/** YouTube chapters: the first at 0:00, at least three, each at least 10 s long; otherwise none. */
export function chaptersOf(script: CinemaScript, lineStarts: number[], duration: number) {
  const marks = [{ t: 0, title: "Intro" }];
  script.lines.forEach((l, i) => { if (l.chapter && lineStarts[i] > 1) marks.push({ t: lineStarts[i], title: l.chapter }); });
  const ok = marks.length >= 3 && marks.every((m, k) => (marks[k + 1]?.t ?? duration) - m.t >= 10);
  return ok ? marks.map(m => `${stamp(m.t)} ${m.title}`) : [];
}

export async function writePackage(o: {
  dir: string; script: CinemaScript; lineStarts: number[]; duration: number; sources: string[]; credits: string[];
  bestFrame?: Buffer; ask: (system: string, prompt: string, what: string) => Promise<string>;
}): Promise<PublishPackage> {
  const narration = o.script.lines.map(l => l.say).join(" ").slice(0, 9000);
  const raw = await o.ask("You package videos for YouTube and Facebook. Answer with JSON only.", `Video narration (${o.script.lang === "ar" ? "Arabic" : "English"}, ${Math.round(o.duration)} s):
"""${narration}"""
Write in the narration's language:
- "title": ≤ 65 characters, curiosity + clarity, no clickbait lie, no ALL CAPS, at most one emoji (prefer none).
- "description": 2 short paragraphs (what the viewer will learn, why it matters), no hashtags spam, no invented claims.
- "tags": 12–15 search tags.
- "thumbText": 2–4 huge words for the thumbnail that add to the title (not repeat it).
- "hooks": 3 alternative first lines (≤ 14 words) to A/B test, each true to the video.
Return {"title":"","description":"","tags":[],"thumbText":"","hooks":[]}`, "حزمة النشر");
  const j = (extractJsonObject(raw) ?? {}) as Partial<PublishPackage>;
  const chapters = chaptersOf(o.script, o.lineStarts, o.duration);
  const ar = o.script.lang === "ar";
  const description = [
    String(j.description ?? "").trim(),
    chapters.length ? `${ar ? "الفصول" : "Chapters"}:\n${chapters.join("\n")}` : "",
    o.sources.length ? `${ar ? "المصادر" : "Sources"}:\n${o.sources.slice(0, 25).join("\n")}` : "",
    o.credits.length ? `${ar ? "حقوق الصور" : "Image credits"}:\n${[...new Set(o.credits)].slice(0, 30).join("\n")}` : "",
    ar ? "التعليق الصوتي بصوت مولّد بالذكاء الاصطناعي." : "Narration uses an AI-generated voice.",
  ].filter(Boolean).join("\n\n");
  const pkg: PublishPackage = {
    title: String(j.title ?? o.script.title).slice(0, 100),
    description: description.slice(0, 4900),
    tags: (Array.isArray(j.tags) ? j.tags : []).map(String).slice(0, 15),
    thumbText: String(j.thumbText ?? "").slice(0, 40),
    hooks: (Array.isArray(j.hooks) ? j.hooks : []).map(String).slice(0, 3),
    chapters,
  };
  if (o.bestFrame && pkg.thumbText) {
    try {
      await writeFile(join(o.dir, "thumbnail.jpg"), await renderThumbnail(o.bestFrame, pkg.thumbText, ar));
      pkg.thumbnail = "thumbnail.jpg";
    } catch (e) {
      console.warn("[cinema] thumbnail", e instanceof Error ? e.message : e);
    }
  }
  await writeFile(join(o.dir, "package.json"), JSON.stringify(pkg, null, 1));
  await writeFile(join(o.dir, "description.txt"), `${pkg.title}\n\n${pkg.description}\n\n${pkg.tags.join(", ")}`);
  return pkg;
}

const esc = (v: string) => v.replace(/[<>&"]/g, "");

/** 1280×720: the frame, darkened toward the words' side, with 2–4 huge outlined words. */
export async function renderThumbnail(frame: Buffer, text: string, rtl: boolean) {
  const fonts = (n: string) => readFile(join(process.cwd(), "node_modules", "@fontsource", "cairo", "files", n)).catch(() => null);
  const cairo = (await fonts("cairo-latin-900-normal.woff2")) ?? Buffer.alloc(0);
  const cairoAr = (await fonts("cairo-arabic-900-normal.woff2")) ?? Buffer.alloc(0);
  const words = esc(text).split(/\s+/).filter(Boolean);
  const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:T;font-weight:900;src:url(data:font/woff2;base64,${cairo.toString("base64")}) format("woff2")}
@font-face{font-family:T;font-weight:900;src:url(data:font/woff2;base64,${cairoAr.toString("base64")}) format("woff2");unicode-range:U+0600-06FF}
html,body{margin:0;width:1280px;height:720px;overflow:hidden;background:#000}
.bg{position:absolute;inset:0;background:url(data:image/jpeg;base64,${frame.toString("base64")}) center/cover;filter:saturate(1.25) contrast(1.12) brightness(.85) blur(1.5px);transform:scale(1.03)}
.sh{position:absolute;inset:0;background:linear-gradient(${rtl ? "270deg" : "90deg"},rgba(0,0,0,.92) 0%,rgba(0,0,0,.7) 50%,rgba(0,0,0,.1) 85%)}
.t{position:absolute;top:50%;${rtl ? "right" : "left"}:60px;transform:translateY(-50%);width:760px;direction:${rtl ? "rtl" : "ltr"};font-family:T,sans-serif;font-weight:900;line-height:.98;color:#fff;font-size:${words.length > 3 ? 104 : 124}px;text-transform:${rtl ? "none" : "uppercase"};-webkit-text-stroke:3px #000;paint-order:stroke fill;text-shadow:0 10px 30px rgba(0,0,0,.7)}
.t span:last-child{color:#ffd23f}
</style><div class="bg"></div><div class="sh"></div><div class="t">${words.map(w => `<span>${w}</span>`).join(" ")}</div>`;
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => (document as Document & { fonts?: FontFaceSet }).fonts?.ready);
    return await page.screenshot({ type: "jpeg", quality: 90 });
  } finally {
    await browser.close().catch(() => undefined);
  }
}
