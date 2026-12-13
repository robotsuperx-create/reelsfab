/**
 * The "code → video" agent: turns an idea into the HTML animation(s) the room renders.
 * Two engines, chosen per video:
 *   - "api": the Claude API key in the integrations vault (pay per use, cost logged);
 *   - "claude-code": the Claude Code CLI installed on this computer, signed in with the owner's subscription —
 *     no key; it runs with no tools at all (it can only answer), from a temp folder, without the studio's secrets.
 * Short videos (≤ 90 s) are one file. Longer ones (up to 40 min) get a plan — one style guide and 30–60 s segments —
 * then one file per segment, all rendered and joined. Every file is test-rendered for a second; errors go back
 * to the agent once to be fixed.
 */
import { libraryForDirector, prepareStoryboard } from "./code-media";
import { findTemplate, templateBrief } from "../../shared/code-craft/templates";
import type { Storyboard } from "../../shared/code-craft/storyboard";
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq, sql } from "drizzle-orm";
import { assets, codeVideos } from "../../drizzle/schema";
import { CLAUDE_DEFAULT_MODEL } from "../../shared/domain";
import { CODE_VIDEO_SEGMENT_MAX, CODE_VIDEO_SINGLE_MAX, MOTION_QUALITY_RULES, STYLE_RECIPES, codeVideoSize, formatDuration, sizeForSource, themeFor, type AgentMode, type CodeAgentEngine, type CodeAgentInput, type CodeVideoPlan, type OverlayInput } from "../../shared/code-video";
import { KIT_API_DOC } from "../../shared/code-craft/kit";
import { guessKind, type VideoKind } from "../../shared/code-craft/knowledge";
import { composeVideo, type Review } from "./code-director";
import { storageDownload, storageKeyFromUrl } from "../storage";
import { buildOverlayHtml, resolveAnimatedIcons, resolveCutaways, resolveEmoji, resolveOverlayPhotos, writeOverlayPlan } from "./overlay-director";
import type { CompiledOverlay } from "../../shared/overlay";
import { alignToVoice, detectScenes, frameTimes, grabFrames, mapForPrompt, probeVideo, sceneIndex, sentencesFrom, transcribeLocal, transcribeOpenAI, voicedIntervals, type FrameNote, type VideoMap, type Word } from "./video-understanding";
import { getDb, getSettings, requireDb } from "../db";
import { captureStills, overlayStills, renderCodeVideo } from "../worker/code-video";
import { callText } from "./ai";
import { providerConfigured } from "./ai-providers";
import { kickCodeVideoQueue } from "./code-videos";

const GSAP = "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js";

/* ------------------------------------------------------------ engines */

let cliCheck: { at: number; ok: boolean; version?: string } | null = null;

function claudeCommand() {
  return process.env.CLAUDE_CODE_PATH?.trim() || "claude";
}

/** Environment for the CLI: no API keys (it must use the subscription login) and none of the studio's secrets. */
function cliEnv() {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined) continue;
    if (/^ANTHROPIC_|KEY|SECRET|TOKEN|PASSWORD|DATABASE|SUPABASE|_DB_|COOKIE|SESSION/i.test(k)) continue;
    env[k] = v;
  }
  return env;
}

function runCli(args: string[], input: string, timeoutMs: number): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const win = process.platform === "win32";
    // On Windows the CLI is a .cmd shim, which Node only starts through the shell; arguments are pre-quoted.
    const child = spawn(win ? `"${claudeCommand()}"` : claudeCommand(), win ? args.map(a => (a === "" ? '""' : /[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)) : args, {
      cwd: tmpdir(),
      env: cliEnv(),
      shell: win,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", d => { stdout += d; });
    child.stderr.on("data", d => { stderr += d; });
    child.on("error", e => { clearTimeout(timer); reject(e); });
    child.on("close", code => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
    child.stdin.on("error", () => undefined);
    child.stdin.end(input, "utf8");
  });
}

export async function claudeCodeAvailable() {
  if (cliCheck && Date.now() - cliCheck.at < 5 * 60_000) return cliCheck;
  try {
    const r = await runCli(["--version"], "", 20_000);
    const version = /([\d.]+)\s*\(Claude Code\)/.exec(r.stdout)?.[1];
    cliCheck = { at: Date.now(), ok: r.code === 0 && Boolean(version), version };
  } catch {
    cliCheck = { at: Date.now(), ok: false };
  }
  return cliCheck;
}

export async function agentEngines() {
  // "api" also stands for a DeepSeek key alone: the vault then writes with DeepSeek (see callText).
  const [api, deepseek, cli] = await Promise.all([providerConfigured("anthropic").catch(() => false), providerConfigured("deepseek").catch(() => false), claudeCodeAvailable()]);
  return { api: Boolean(api || deepseek), claudeCode: cli.ok, claudeCodeVersion: cli.version ?? null, deepseek: Boolean(deepseek) };
}

/** One answer from the Claude Code CLI: no tools, our system prompt only, nothing saved. */
async function askClaudeCode(system: string, prompt: string, images: Buffer[] = []) {
  const dir = await mkdtemp(join(tmpdir(), "code-agent-"));
  try {
    const sysFile = join(dir, "system.txt");
    await writeFile(sysFile, system, "utf8");
    const model = process.env.CODE_AGENT_CLI_MODEL?.trim() || "sonnet";
    // Text jobs get no tools at all; a visual review may only Read the stills written into this temp folder.
    const files: string[] = [];
    for (let i = 0; i < images.length; i++) {
      const f = join(dir, `frame${i + 1}.jpg`);
      await writeFile(f, images[i]);
      files.push(f);
    }
    const toolArgs = files.length ? ["--tools", "Read", "--allowedTools", "Read", "--add-dir", dir, "--max-turns", String(files.length + 2)] : ["--tools", "", "--max-turns", "1"];
    const fullPrompt = files.length ? `${prompt}\n\nThe frames are these image files (open each with the Read tool):\n${files.join("\n")}` : prompt;
    const r = await runCli(["-p", "--output-format", "json", "--model", model, ...toolArgs, "--system-prompt-file", sysFile, "--no-session-persistence", "--strict-mcp-config"], fullPrompt, 15 * 60_000);
    let data: { result?: string; is_error?: boolean; subtype?: string } | null = null;
    try { data = JSON.parse(r.stdout.trim().split("\n").filter(Boolean).pop() ?? ""); } catch { /* not JSON */ }
    if (!data) throw new Error(`Claude Code لم يُرجع ردًا مفهومًا: ${(r.stderr || r.stdout).slice(0, 300)}`);
    if (data.is_error || !data.result) {
      const why = `${data.result ?? data.subtype ?? ""} ${r.stderr}`.trim();
      if (/login|auth|credential|sign in/i.test(why)) throw new Error("Claude Code على هذا الجهاز غير مسجّل الدخول — افتح الطرفية واكتب claude ثم سجّل الدخول باشتراكك");
      if (/limit|usage|quota/i.test(why)) throw new Error(`بلغ اشتراكك حدّ الاستعمال الآن: ${why.slice(0, 200)}`);
      throw new Error(`Claude Code: ${why.slice(0, 300) || "فشل"}`);
    }
    return data.result;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function ask(engine: CodeAgentEngine, system: string, prompt: string, ref: { id: number; userId?: number | null; what: string; refType?: "code_video" | "episode" | "cinema" }, images: Buffer[] = []) {
  if (engine === "claude-code") {
    try {
      return await askClaudeCode(system, prompt, images);
    } catch (e) {
      // Claude Code signed out or at its limit on this computer: the vault answers instead — the Claude key, or, when
      // Claude is unavailable there too, a DeepSeek key (callText switches by itself) — rather than nothing.
      if (!(e instanceof Error && /غير مسجّل الدخول|حدّ الاستعمال/.test(e.message))) throw e;
      const [claudeKey, deepseekKey] = await Promise.all([providerConfigured("anthropic").catch(() => false), providerConfigured("deepseek").catch(() => false)]);
      if (!claudeKey && !(deepseekKey && !images.length)) throw e;
      console.warn("[code-agent] Claude Code signed out — answering with the API key");
    }
  }
  const settings = await getSettings().catch(() => null);
  const model = (settings as { episodeModel?: string } | null)?.episodeModel || CLAUDE_DEFAULT_MODEL;
  const episode = ref.refType === "episode";
  return callText({ model, system, prompt, images: images.length ? images.map(b => `data:image/jpeg;base64,${b.toString("base64")}`) : undefined, maxTokens: episode ? 32000 : 20000, description: episode ? `أنيميشن الحلقة #${ref.id}: ${ref.what}` : ref.refType === "cinema" ? `ريل سينمائي: ${ref.what}` : `كود ← فيديو #${ref.id}: ${ref.what}`, refType: ref.refType ?? "code_video", refId: ref.id, userId: ref.userId ?? undefined });
}

/* ------------------------------------------------------------ prompts */

export function rules(width: number, height: number, styleId?: string | null) {
  const vertical = height > width;
  const style = STYLE_RECIPES.find(s => s.id === styleId);
  return `You write ONE self-contained HTML file that plays an animation recorded into a video, frame by frame, by a headless browser.
Hard rules:
- Canvas exactly ${width}x${height}: html, body { width:${width}px; height:${height}px; margin:0; overflow:hidden }. Background covers everything.
- It starts by itself on load: no clicks, no hover, no audio, no video files, no fetch/XHR, no external images.
- Draw everything with HTML/CSS, inline SVG, canvas or emoji.
- Libraries only from cdnjs.cloudflare.com or cdn.jsdelivr.net. Prefer the motion kit below (it brings GSAP); otherwise GSAP: <script src="${GSAP}"></script> and ONE gsap.timeline() for the whole piece. Fonts only from Google Fonts (Arabic: Alexandria, Cairo, IBM Plex Sans Arabic, Tajawal; Latin: Inter, Space Grotesk, JetBrains Mono).
- Timing must come from GSAP/CSS animations/requestAnimationFrame/setTimeout — the recorder controls the clock. Never rely on real time passing between page load and the first frame.
- Text in the language of the idea; Arabic pages use <html dir="rtl" lang="ar">, Arabic display type line-height ≥ 1.45.
- Readable on a phone: body text ≥ ${vertical ? 40 : 34}px, titles ≥ ${vertical ? 80 : 64}px.${vertical ? " Keep key content out of the top 180px and bottom 320px (platform UI)." : ""}
- Facts: NO specific numbers, percentages, prices, dates or quotes unless they appear in the idea or the brief — use qualitative words instead ("prices keep climbing"). If numbers are given, use them exactly.
- Layout: use the whole frame — compose each moment centred in the safe area, never a small cluster at the top. No element may overlap another at any moment (when one text replaces another, fade the old one out first). Keep ≥ 32px between text blocks and ≥ 60px from the edges.
- Visual quality: a deliberate palette (2–3 colours + neutrals), real hierarchy, smooth eased motion, no clutter, no lorem ipsum.
- Never letter-spacing on Arabic, never split Arabic words into letters (it breaks the joined script): animate whole words or lines.
- The main timeline must not repeat forever; end it with tl.set({}, {}, <the duration in seconds>) so its length is exactly the requested duration.
${style ? `STYLE (follow exactly): ${style.recipe}
` : ""}Motion quality (what separates a pro piece from a demo):
${MOTION_QUALITY_RULES.map(r => `- ${r}`).join("\n")}
${KIT_API_DOC}
Use the kit for layout, type and motion wherever it fits, and add your own elements and tweens on cv.tl for what it does not cover.
Output ONLY the HTML document, starting with <!doctype html> and ending with </html>. No explanations, no markdown fences.`;
}

export function extractHtml(text: string) {
  const fenced = /```(?:html)?\s*([\s\S]*?)```/i.exec(text);
  const body = (fenced ? fenced[1] : text).trim();
  const start = body.search(/<!doctype html|<html[\s>]/i);
  const end = body.toLowerCase().lastIndexOf("</html>");
  if (start < 0) throw new Error("الوكيل لم يُرجع ملف HTML");
  return end > start ? body.slice(start, end + 7) : body.slice(start);
}

function extractJson<T>(text: string): T {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const body = (fenced ? fenced[1] : text).trim();
  const a = body.indexOf("{");
  const b = body.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("الوكيل لم يُرجع خطة صالحة");
  return JSON.parse(body.slice(a, b + 1)) as T;
}

/** Plans a long video: one style guide and segments of 30–60 s whose lengths add up to the total. */
function planPrompt(idea: string, durationSec: number, width: number, height: number, styleId?: string | null) {
  const n = Math.ceil(durationSec / CODE_VIDEO_SEGMENT_MAX);
  const chosen = STYLE_RECIPES.find(s => s.id === styleId);
  return `Plan an animated explainer video of exactly ${durationSec} seconds (${formatDuration(durationSec)}), ${width}x${height}, made of ${n} consecutive segments.
Idea (from the owner): """${idea}"""
Return ONLY JSON: {"style": "...", "segments": [{"title": "...", "seconds": 45, "brief": "..."}]}
- "style": ${chosen ? `based on this chosen look (keep its palette, fonts and motion): ${chosen.recipe} — expanded into ` : ""}a precise visual style guide every segment must follow — palette as hex values, fonts, background treatment, motion language, recurring motifs, how titles and numbers look. Same language as the idea for any on-screen words.
- exactly ${n} segments; each "seconds" between 30 and 60; the sum must be exactly ${durationSec}.
- each "brief": what appears on screen second by second in that segment (texts to show, shapes, transitions), 60–140 words, so a separate writer can build it without seeing the others. The first segment opens with a strong hook title; the last closes the story.
- a clear narrative arc across segments; no repetition between segments.`;
}

function segmentPrompt(idea: string, plan: CodeVideoPlan, i: number) {
  const seg = plan.segments[i];
  return `Write segment ${i + 1} of ${plan.segments.length} of one continuous video. This file must last exactly ${seg.seconds} seconds.
Overall idea: """${idea}"""
STYLE GUIDE (follow exactly, it is shared by every segment): ${plan.style}
Segment title: ${seg.title}
What happens in this segment: ${seg.brief}
${i > 0 ? "It continues from the previous segment: start on the same background, no new intro card." : "This is the opening: grab attention in the first 2 seconds."}
${i < plan.segments.length - 1 ? "End on a frame that leads into the next segment (no outro card, no fade to black)." : "This is the ending: close the story with a strong final frame."}`;
}

/* ------------------------------------------------------------ job */

let running = false;
const queue: number[] = [];

async function log(id: number, line: string) {
  const db = await requireDb();
  const stamp = new Date().toISOString().slice(11, 19);
  await db
    .update(codeVideos)
    .set({ agentLog: sql`coalesce(${codeVideos.agentLog}, '[]'::jsonb) || ${JSON.stringify([`${stamp} ${line}`])}::jsonb`, updatedAt: new Date() })
    .where(eq(codeVideos.id, id));
}

/** A one-second test render: script errors and requests that were blocked go back to the agent. */
export async function testRender(html: string, width: number, height: number) {
  try {
    const r = await renderCodeVideo({ html, width: Math.round(width / 2), height: Math.round(height / 2), durationSec: 1, fps: 30 });
    const errors = r.consoleErrors.filter(e => !/favicon/i.test(e));
    return [...errors, ...r.blocked.map(u => `blocked request (not allowed): ${u}`)];
  } catch (e) {
    return [e instanceof Error ? e.message : String(e)];
  }
}

const REVIEW_SYSTEM = `You are a strict motion-design reviewer for short social videos. You look at still frames of an HTML animation and report only real, visible defects. Answer with JSON only: {"ok": true|false, "issues": ["..."]}.`;

/** Looks at four moments of the animation and lists visible defects (overlaps, cut-off text, empty frames…). */
async function visualReview(engine: CodeAgentEngine, html: string, w: number, h: number, seconds: number, ref: { id: number; userId?: number | null; what: string }) {
  const at = [0.12, 0.38, 0.65, 0.93].map(f => Math.max(0.3, +(seconds * f).toFixed(2)));
  const { stills } = await captureStills({ html, width: w, height: h, at, scale: 0.5 });
  const prompt = `These are ${stills.length} frames (at ${at.map(t => `${t}s`).join(", ")}) of a ${w}x${h} animated video, in order.
Check each frame for: text overlapping other text or shapes; text cut off by the frame edge; letters of Arabic words disconnected or reversed; text too small to read on a phone or too low contrast; a frame mostly empty or all content crowded into one small area; anything that looks broken.
Return {"ok": true, "issues": []} if it is publishable, otherwise ok=false and up to 6 short, concrete issues naming the frame and the element.`;
  const raw = await ask(engine, REVIEW_SYSTEM, prompt, { ...ref, what: `${ref.what} (مراجعة بصرية)` }, stills);
  try {
    const r = extractJson<{ ok?: boolean; issues?: string[] }>(raw);
    const issues = (r.issues ?? []).map(String).filter(Boolean).slice(0, 6);
    return r.ok === false && issues.length ? issues : [];
  } catch {
    return [];
  }
}

async function writeChecked(engine: CodeAgentEngine, system: string, prompt: string, w: number, h: number, seconds: number, ref: { id: number; userId?: number | null; what: string }) {
  let html = extractHtml(await ask(engine, system, prompt, ref));
  const problems = await testRender(html, w, h);
  if (problems.length) {
    await log(ref.id, `› ${ref.what}: ${problems.length} خطأ في التجربة — يصلحه الوكيل`);
    const fix = `${prompt}\n\nYour previous file had these problems when test-rendered:\n- ${problems.slice(0, 8).join("\n- ")}\n\nHere it is. Return the corrected complete file.\n\n${html}`;
    html = extractHtml(await ask(engine, system, fix, { ...ref, what: `${ref.what} (إصلاح)` }));
  }
  // The agent looks at its own frames once and fixes what it sees.
  const issues = await visualReview(engine, html, w, h, seconds, ref).catch(() => [] as string[]);
  if (issues.length) {
    await log(ref.id, `› ${ref.what}: المراجعة البصرية وجدت ${issues.length} عيبًا — يصلحها`);
    const fix = `${prompt}\n\nA reviewer looked at frames of your file and found:\n- ${issues.join("\n- ")}\n\nFix every point without changing the timing or the overall idea. Here is your file; return the corrected complete file.\n\n${html}`;
    const fixed = extractHtml(await ask(engine, system, fix, { ...ref, what: `${ref.what} (تحسين)` }));
    if (!(await testRender(fixed, w, h)).length) html = fixed;
  } else {
    await log(ref.id, `› ${ref.what}: المراجعة البصرية ✓`);
  }
  return html;
}

export async function startAgentVideo(input: CodeAgentInput, userId?: number | null) {
  const db = await requireDb();
  const size = codeVideoSize(input.size);
  const title = input.idea.replace(/\s+/g, " ").trim().slice(0, 80);
  const [row] = await db
    .insert(codeVideos)
    .values({ title, html: "", width: size.width, height: size.height, durationSec: input.durationSec, fps: input.fps, quality: input.quality ?? "standard", status: "writing", idea: input.idea, engine: input.engine, agentLog: [], analysis: { styleId: input.styleId, mode: input.mode ?? "compose", kind: input.kind, accent: input.accent, sound: input.sound ?? "auto", mood: input.mood, musicAssetId: input.musicAssetId, stock: input.stock === true, library: input.library === true, templateId: input.templateId }, createdBy: userId ?? null })
    .returning({ id: codeVideos.id });
  queue.push(row.id);
  void drainAgent(input.autoConvert);
  return row;
}

async function drainAgent(autoConvert: boolean) {
  if (running) return;
  running = true;
  try {
    for (let id = queue.shift(); id; id = queue.shift()) await writeVideo(id, autoConvert);
  } finally {
    running = false;
  }
}

async function writeVideo(id: number, autoConvert: boolean) {
  const db = await requireDb();
  const [job] = await db.select().from(codeVideos).where(eq(codeVideos.id, id));
  if (!job?.idea || !job.engine) return;
  if (job.sourceKey) return writeOverlay(id, autoConvert);
  const engine = job.engine as CodeAgentEngine;
  const opts = (job.analysis ?? {}) as AgentOptions;
  const system = rules(job.width, job.height, opts.styleId);
  const ref = { id, userId: job.createdBy, what: "" };
  try {
    await log(id, `$ agent --engine ${engine} --mode ${opts.mode ?? "code"} --duration ${job.durationSec}s --size ${job.width}x${job.height}`);
    if (opts.mode === "compose") {
      await composeJob(id, job, engine, opts, autoConvert);
    } else if (job.durationSec <= CODE_VIDEO_SINGLE_MAX) {
      await log(id, "› يكتب الأنيميشن…");
      const prompt = `Make an animation of exactly ${job.durationSec} seconds.\nIdea (from the owner): """${job.idea}"""`;
      const html = await writeChecked(engine, system, prompt, job.width, job.height, job.durationSec, { ...ref, what: "الأنيميشن" });
      await db.update(codeVideos).set({ html, title: guessTitleFrom(html) ?? job.title, status: autoConvert ? "queued" : "draft", updatedAt: new Date() }).where(eq(codeVideos.id, id));
      await log(id, autoConvert ? "✓ مكتوب ومجرَّب — دخل طابور التحويل" : "✓ مكتوب ومجرَّب — افتحه وراجعه ثم حوّله");
    } else {
      let plan = job.plan?.segments?.length ? job.plan : null; // a retry keeps the plan and the segments already written
      if (!plan) {
        await log(id, "› يخطّط المقاطع ودليل الأسلوب…");
        const raw = extractJson<CodeVideoPlan>(await ask(engine, "You are a senior motion designer and documentary editor. Answer with JSON only.", planPrompt(job.idea, job.durationSec, job.width, job.height, (job.analysis as { styleId?: string } | null)?.styleId), { ...ref, what: "خطة المقاطع" }));
        plan = normalizePlan(raw, job.durationSec);
        await db.update(codeVideos).set({ plan, updatedAt: new Date() }).where(eq(codeVideos.id, id));
        await log(id, `✓ الخطة: ${plan.segments.length} مقطع`);
      }
      for (let i = 0; i < plan.segments.length; i++) {
        if (plan.segments[i].html) continue;
        await log(id, `› يكتب المقطع ${i + 1}/${plan.segments.length}: ${plan.segments[i].title}`);
        plan.segments[i].html = await writeChecked(engine, system, segmentPrompt(job.idea, plan, i), job.width, job.height, plan.segments[i].seconds, { ...ref, what: `المقطع ${i + 1}` });
        await db.update(codeVideos).set({ plan, html: plan.segments[0].html ?? "", updatedAt: new Date() }).where(eq(codeVideos.id, id));
      }
      await db.update(codeVideos).set({ status: autoConvert ? "queued" : "draft", updatedAt: new Date() }).where(eq(codeVideos.id, id));
      await log(id, autoConvert ? "✓ كل المقاطع مكتوبة — دخلت طابور التحويل" : "✓ كل المقاطع مكتوبة — اضغط تحويل");
    }
    if (autoConvert) void kickCodeVideoQueue();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await log(id, `✗ ${msg}`).catch(() => undefined);
    await db.update(codeVideos).set({ status: "failed", error: msg.slice(0, 1000), updatedAt: new Date() }).where(eq(codeVideos.id, id));
  }
}

type AgentOptions = { templateId?: string; styleId?: string; mode?: AgentMode; kind?: VideoKind; accent?: string; storyboard?: unknown; reviews?: Review[]; stock?: boolean; library?: boolean; credits?: string[] };

/**
 * Compose mode: the director plans storyboards that the motion kit plays, with the critic loop. Long videos keep the
 * segment plan (one shared look) and compose each segment; segments already written survive a retry.
 */
async function composeJob(id: number, job: typeof codeVideos.$inferSelect, engine: CodeAgentEngine, opts: AgentOptions, autoConvert: boolean) {
  const db = await requireDb();
  const kind = opts.kind ?? guessKind(job.idea ?? "", job.durationSec);
  const theme = themeFor(opts.styleId, kind);
  const ref = { id, userId: job.createdBy, what: "" };
  const askFor = (system: string, prompt: string, what: string, images?: Buffer[]) => ask(engine, system, prompt, { ...ref, what }, images ?? []);
  // Pictures: what the director may ask for, and one shared "already used" set so a long video never repeats one.
  const library = opts.library ? await libraryForDirector().catch(() => null) : null;
  const media = { stock: opts.stock === true, library: opts.library === true, libraryText: library?.text };
  const used = new Set<string>();
  const credits = new Set<string>();
  const prepare = async (sb: Storyboard) => {
    const r = await prepareStoryboard(sb, { stock: media.stock, library: media.library, width: job.width, height: job.height, userId: job.createdBy, used });
    r.credits.forEach(c => credits.add(c));
    return r;
  };
  // A chosen template fixes structure and style; the idea is its scenario.
  const tpl = findTemplate(opts.templateId);
  const tplTheme = tpl ? tpl.theme : theme;
  const base = { idea: job.idea ?? "", width: job.width, height: job.height, theme: tplTheme, themeChosen: Boolean(opts.styleId) || Boolean(tpl), kind: tpl?.kind ?? kind, accent: opts.accent ?? tpl?.accent, ask: askFor, log: (line: string) => log(id, line), media, prepare, template: tpl ? templateBrief(tpl, job.idea ?? "") : undefined };
  if (job.durationSec <= CODE_VIDEO_SINGLE_MAX) {
    const r = await composeVideo({ ...base, durationSec: job.durationSec });
    const best = r.reviews[r.best];
    await db
      .update(codeVideos)
      .set({ html: r.html, title: r.storyboard.title?.slice(0, 160) || job.title, analysis: { ...opts, kind, storyboard: r.storyboard, reviews: r.reviews, credits: [...credits] }, status: autoConvert ? "queued" : "draft", updatedAt: new Date() })
      .where(eq(codeVideos.id, id));
    await log(id, `✓ جاهز — التقييم ${best?.overall || "—"}/10${autoConvert ? "، دخل طابور التحويل" : "، راجعه ثم حوّله"}`);
    return;
  }
  let plan = job.plan?.segments?.length ? job.plan : null;
  if (!plan) {
    await log(id, "› يخطّط المقاطع ودليل الأسلوب…");
    const raw = extractJson<CodeVideoPlan>(await ask(engine, "You are a senior motion designer and documentary editor. Answer with JSON only.", planPrompt(job.idea ?? "", job.durationSec, job.width, job.height, opts.styleId), { ...ref, what: "خطة المقاطع" }));
    plan = normalizePlan(raw, job.durationSec);
    await db.update(codeVideos).set({ plan, updatedAt: new Date() }).where(eq(codeVideos.id, id));
    await log(id, `✓ الخطة: ${plan.segments.length} مقطع`);
  }
  const reviews: Review[] = [];
  for (let i = 0; i < plan.segments.length; i++) {
    const seg = plan.segments[i];
    if (seg.html) continue;
    const r = await composeVideo({ ...base, durationSec: seg.seconds, themeChosen: true, segment: { index: i, count: plan.segments.length, title: seg.title, brief: seg.brief, style: plan.style }, rounds: 1 });
    seg.html = r.html;
    reviews.push(r.reviews[r.best]);
    await db.update(codeVideos).set({ plan, html: plan.segments[0].html ?? "", updatedAt: new Date() }).where(eq(codeVideos.id, id));
  }
  await db.update(codeVideos).set({ status: autoConvert ? "queued" : "draft", analysis: { ...opts, kind, reviews, credits: [...credits] }, updatedAt: new Date() }).where(eq(codeVideos.id, id));
  await log(id, autoConvert ? "✓ كل المقاطع جاهزة — دخلت طابور التحويل" : "✓ كل المقاطع جاهزة — اضغط تحويل");
}

function guessTitleFrom(html: string) {
  return /<title[^>]*>([^<]{1,160})<\/title>/i.exec(html)?.[1].trim() || null;
}

/** Keeps the agent's plan honest: 30–60 s per segment, exact total. */
export function normalizePlan(raw: CodeVideoPlan, total: number): CodeVideoPlan {
  const style = String(raw?.style ?? "").slice(0, 4000) || "Dark background, one accent colour, clean bold typography, smooth eased motion.";
  const given = Array.isArray(raw?.segments) ? raw.segments.filter(s => s && (s.brief || s.title)) : [];
  const n = Math.max(1, Math.ceil(total / CODE_VIDEO_SEGMENT_MAX));
  const base = Math.floor(total / n);
  let rest = total - base * n;
  const segments = Array.from({ length: n }, (_, i) => {
    const g = given[i] ?? given[given.length - 1] ?? { title: `الجزء ${i + 1}`, brief: "" };
    const seconds = base + (rest-- > 0 ? 1 : 0);
    return { title: String(g.title ?? `الجزء ${i + 1}`).slice(0, 120), seconds, brief: String(g.brief ?? "").slice(0, 2000) || `Part ${i + 1} of the story.` };
  });
  return { style, segments };
}

/** Called at startup: writing jobs cut off by a restart are marked so they can be retried. */
export async function failInterruptedAgentJobs() {
  const db = await getDb();
  if (!db) return;
  await db.update(codeVideos).set({ status: "failed", error: "توقّف الخادم أثناء الكتابة — أعد المحاولة", updatedAt: new Date() }).where(sql`${codeVideos.status} in ('writing', 'analyzing')`);
}

/** Retry a failed agent job (keeps segments already written). */
export async function retryAgentVideo(id: number, autoConvert: boolean) {
  const db = await requireDb();
  await db.update(codeVideos).set({ status: "writing", error: null, updatedAt: new Date() }).where(eq(codeVideos.id, id));
  queue.push(id);
  void drainAgent(autoConvert);
}

/* ------------------------------------------------------------ animation over the owner's video */

const VISION_SYSTEM = `You are a video editor's assistant. You look at frames of a video and describe them precisely for someone who will place animated text on top. Answer with JSON only.`;

/** The agent watches the video: frames in batches of 8, each described with the subject's position and free areas. */
async function watchFrames(engine: CodeAgentEngine, frames: Buffer[], times: number[], cuts: number[], words: Word[], ref: { id: number; userId?: number | null; what: string }) {
  const notes: FrameNote[] = [];
  for (let b = 0; b < frames.length; b += 8) {
    const batch = frames.slice(b, b + 8);
    const ts = times.slice(b, b + 8);
    const said = ts.map(t => words.filter(w => w.start <= t + 1.5 && w.end >= t - 1.5).map(w => w.word).join(" "));
    const prompt = `${batch.length} frames of one video, in order, at ${ts.map(t => `${t.toFixed(1)}s`).join(", ")}.
Speech around each frame: ${said.map((x, i) => `[${ts[i].toFixed(1)}s] ${x || "—"}`).join(" | ")}
For each frame return: what is on screen (one short sentence, concrete), the main subject (person/object) and its box as [x, y, w, h] in percent of the frame, which areas are free for text without covering the subject or faces (choose from: top, upper-third, middle, lower-third, bottom, left, right), any text already burned into the picture, and the dominant colours.
JSON: {"frames": [{"i": 1, "what": "...", "subject": "...", "box": [x, y, w, h], "free": ["top", "lower-third"], "text": "", "colors": "..."}]}`;
    const raw = await ask(engine, VISION_SYSTEM, prompt, { ...ref, what: `مشاهدة اللقطات ${b + 1}–${b + batch.length}` }, batch);
    let parsed: { frames?: { i?: number; what?: string; subject?: string; box?: number[]; free?: string[]; text?: string; colors?: string }[] } = {};
    try { parsed = extractJson(raw); } catch { /* keep going with what we have */ }
    batch.forEach((_, k) => {
      const f = parsed.frames?.find(x => x.i === k + 1) ?? parsed.frames?.[k];
      const box = Array.isArray(f?.box) && f!.box.length === 4 ? (f!.box.map(Number) as [number, number, number, number]) : undefined;
      notes.push({ t: ts[k], scene: sceneIndex(ts[k], cuts), what: String(f?.what ?? "").slice(0, 300), subject: f?.subject ? String(f.subject).slice(0, 120) : undefined, subjectBox: box, free: Array.isArray(f?.free) ? f!.free.map(String).slice(0, 6) : [], textOnScreen: f?.text ? String(f.text).slice(0, 200) : undefined, colors: f?.colors ? String(f.colors).slice(0, 120) : undefined });
    });
  }
  return notes;
}

export async function startOverlayVideo(input: OverlayInput, userId?: number | null) {
  const db = await requireDb();
  const [asset] = await db.select().from(assets).where(eq(assets.id, input.assetId));
  if (!asset) throw new Error("الفيديو غير موجود في المكتبة");
  const key = asset.storageKey ?? storageKeyFromUrl(asset.url);
  if (!key || !(asset.mimeType ?? "video/").startsWith("video/")) throw new Error("اختر ملف فيديو من المكتبة");
  const size = sizeForSource(asset.width ?? 1080, asset.height ?? 1920);
  const [row] = await db
    .insert(codeVideos)
    .values({
      title: `${(asset.title ?? "فيديوك").slice(0, 60)} + أنيميشن`,
      html: "",
      width: size.width,
      height: size.height,
      durationSec: Math.max(1, Math.round((asset.durationMs ?? 1000) / 1000)),
      fps: input.fps,
      status: "analyzing",
      idea: input.instruction,
      engine: input.engine,
      sourceKey: key,
      analysis: { transcriber: input.transcriber, language: input.language },
      agentLog: [],
      createdBy: userId ?? null,
    })
    .returning({ id: codeVideos.id });
  queue.push(row.id);
  void drainAgent(input.autoConvert);
  return row;
}

/** Downloads the source clip to a temp file (local media is read from disk). */
export async function sourceToFile(key: string) {
  const dir = await mkdtemp(join(tmpdir(), "overlay-src-"));
  const path = join(dir, "source.mp4");
  await writeFile(path, await storageDownload(key));
  return { path, cleanup: () => rm(dir, { recursive: true, force: true }).catch(() => undefined) };
}

function describePlan(c: CompiledOverlay) {
  const n: Record<string, number> = {};
  for (const it of c.items) n[it.type] = (n[it.type] ?? 0) + 1;
  const names: Record<string, string> = { punch: "جملة", counter: "عداد", icon: "أيقونة", list: "قائمة", lower3: "اسم", chapter: "فصل", photo: "صورة", flash: "وميض", crack: "تشقق", glow: "ضوء", particles: "جزيئات", quote: "خاتمة", emoji: "رمز متحرك" };
  const parts = Object.entries(n).map(([k, v]) => `${v} ${names[k] ?? k}`);
  if (c.zooms.length) parts.push(`${c.zooms.length} تقريب كاميرا`);
  if (c.cutaways.length) parts.push(`${c.cutaways.length} لقطة قطع`);
  if (c.grade.look !== "none") parts.push(`تلوين ${c.grade.look}`);
  if (c.music.mood !== "none") parts.push(`موسيقى ${c.music.mood}`);
  if (c.captions) parts.push("ترجمة بتوقيت الكلمات");
  return parts.join(" · ") || "—";
}
/** Moments worth checking: the middle of the first elements, spread over the video. */
function reviewTimes(c: CompiledOverlay, duration: number) {
  const mids = c.items.filter(i => i.type !== "flash").map(i => +((i.start + Math.min(i.end, i.start + 1.6)) / 2).toFixed(2));
  const pick: number[] = [];
  for (const k of [0, 0.25, 0.5, 0.75, 1]) { const t = mids[Math.min(mids.length - 1, Math.round(k * (mids.length - 1)))]; if (t != null && !pick.some(p => Math.abs(p - t) < 1)) pick.push(t); }
  if (!pick.length) pick.push(...[0.2, 0.5, 0.8].map(f => +(duration * f).toFixed(2)));
  return pick.slice(0, 5);
}

async function writeOverlay(id: number, autoConvert: boolean) {
  const db = await requireDb();
  const [job] = await db.select().from(codeVideos).where(eq(codeVideos.id, id));
  if (!job?.sourceKey || !job.idea || !job.engine) return;
  const engine = job.engine as CodeAgentEngine;
  const ref = { id, userId: job.createdBy, what: "" };
  const opts = (job.analysis ?? {}) as { transcriber?: "local" | "openai"; language?: string; map?: VideoMap };
  const src = await sourceToFile(job.sourceKey);
  try {
    let map = opts.map;
    if (!map) {
      await db.update(codeVideos).set({ status: "analyzing", updatedAt: new Date() }).where(eq(codeVideos.id, id));
      await log(id, "$ agent watch --video source.mp4");
      const info = await probeVideo(src.path);
      if (info.duration > 2400) throw new Error("الفيديو أطول من 40 دقيقة");
      await log(id, `› ${formatDuration(Math.round(info.duration))} · ${info.width}×${info.height} · ${info.fps}fps${info.hasAudio ? "" : " · بلا صوت"}`);
      const lang = opts.language && opts.language !== "auto" ? opts.language : undefined;
      let words: Word[] = [];
      if (info.hasAudio) {
        await log(id, opts.transcriber === "openai" ? "› يفرّغ الكلام (OpenAI Whisper)…" : "› يفرّغ الكلام على هذا الجهاز (Whisper — أول مرة ينزّل النموذج ~250MB)…");
        words = opts.transcriber === "openai" ? await transcribeOpenAI(src.path, lang) : await transcribeLocal(src.path, lang);
        if (opts.transcriber !== "openai" && words.length) {
          // Local Whisper places words ahead of the voice: put them back on what is actually heard.
          const voiced = await voicedIntervals(src.path).catch(() => []);
          const aligned = alignToVoice(words, voiced);
          if (aligned !== words) {
            const shift = aligned[0].start - words[0].start;
            words = aligned;
            await log(id, `› ضبط توقيت الكلمات على الصوت الفعلي (أول كلمة ${shift >= 0 ? "+" : ""}${shift.toFixed(2)} ث)`);
          }
        }
        await log(id, `✓ ${words.length} كلمة بتوقيتها`);
      }
      const cuts = await detectScenes(src.path);
      await log(id, `✓ ${cuts.length + 1} مشهد (قطعات عند ${cuts.slice(0, 8).map(t => t.toFixed(1)).join("، ")}${cuts.length > 8 ? "…" : ""})`);
      const times = frameTimes(info.duration, cuts);
      await log(id, `› يشاهد ${times.length} لقطة ويفهمها…`);
      const frames = await grabFrames(src.path, times);
      const notes = await watchFrames(engine, frames, times, cuts, words, { ...ref, what: "المشاهدة" });
      const bounds = [0, ...cuts, info.duration];
      const scenes = bounds.slice(0, -1).map((start, i) => {
        const inScene = notes.filter(n => n.scene === i);
        return { index: i, start, end: bounds[i + 1], summary: inScene.map(n => n.what).filter(Boolean).slice(0, 2).join(" ثم ") || "—" };
      });
      map = { ...info, aligned: true, language: lang, words, sentences: sentencesFrom(words), scenes, frames: notes, transcriber: info.hasAudio ? (opts.transcriber ?? "local") : "none" };
      const size = sizeForSource(info.width, info.height);
      await db.update(codeVideos).set({ analysis: { ...opts, map }, width: size.width, height: size.height, durationSec: Math.max(1, Math.round(info.duration)), status: "writing", updatedAt: new Date() }).where(eq(codeVideos.id, id));
      await log(id, "✓ فهم الفيديو ثانية بثانية — يكتب الأنيميشن فوقه…");
    } else {
      if (!map.aligned && map.transcriber === "local" && map.words?.length) {
        // A map made before the alignment existed: re-time its words on the voice once.
        const words = alignToVoice(map.words, await voicedIntervals(src.path).catch(() => []));
        map = { ...map, aligned: true, words, sentences: sentencesFrom(words) };
        await db.update(codeVideos).set({ analysis: { ...opts, map } }).where(eq(codeVideos.id, id));
        await log(id, "› ضبط توقيت الكلمات على الصوت الفعلي");
      }
      await db.update(codeVideos).set({ status: "writing", updatedAt: new Date() }).where(eq(codeVideos.id, id));
    }
    const [fresh] = await db.select().from(codeVideos).where(eq(codeVideos.id, id));
    const w = fresh.width, h = fresh.height;
    // The director writes a plan (never animation code); the tested overlay engine draws it.
    const director = (system: string, prompt: string, what: string) => ask(engine, system, prompt, { ...ref, what });
    const logLine = (s: string) => log(id, s);
    let { plan, compiled } = await writeOverlayPlan({ map, idea: job.idea, w, h, ask: director, log: logLine });
    await log(id, `✓ الخطة: ${describePlan(compiled)}`);
    // The agent looks at the candidate clips and keeps only one that really shows the moment.
    const pickClip = async (query: string, thumbs: Buffer[]) => {
      const raw = await ask(engine, VISION_SYSTEM, `These ${thumbs.length} images are thumbnails of stock video clips, numbered 1–${thumbs.length} in order. The edit needs b-roll showing: "${query}" — for a video about: """${(map!.sentences.map(x => x.text).join(" ") || job.idea || "").slice(0, 400)}""". Pick the ONE clip that LITERALLY shows this (people when the query is about people — no animals or objects as metaphors; the action itself, e.g. an argument must look like an argument) and and fits an emotional, cinematic edit (a real filmed scene with real lighting that matches the meaning — reject green/blue screens, flat single-colour backgrounds, isolated cut-outs, cartoons, text overlays and off-topic landmarks). If none clearly fits, answer 0. JSON: {"pick": n}`, { ...ref, what: "اختيار لقطة القطع" }, thumbs);
      try { return Number(extractJson<{ pick?: number }>(raw).pick ?? 0); } catch { return 0; }
    };
    const build = async () => { await resolveOverlayPhotos(compiled, job.createdBy ?? null, logLine); await resolveCutaways(compiled, job.createdBy ?? null, logLine, pickClip); await resolveEmoji(compiled, logLine); await resolveAnimatedIcons(compiled); return buildOverlayHtml(compiled); };
    let html = await build();
    // Looks at the overlay on the real frames and fixes what it sees.
    const at = reviewTimes(compiled, map.duration);
    const { stills } = await overlayStills({ html, videoPath: src.path, width: w, height: h, at });
    const raw = await ask(engine, REVIEW_SYSTEM, `These are ${stills.length} frames (at ${at.map(t => `${t}s`).join(", ")}) of a video with motion graphics laid over it. Check: text or graphics covering the face or the main subject, text cut off, unreadable over the footage, overlaps, captions not matching the speech, anything broken or ugly. Return {"ok": true, "issues": []} or ok=false with up to 6 concrete issues, each naming the second it happens.`, { ...ref, what: "مراجعة بصرية" }, stills);
    let issues: string[] = [];
    try { const r = extractJson<{ ok?: boolean; issues?: string[] }>(raw); issues = r.ok === false ? (r.issues ?? []).map(String).slice(0, 6) : []; } catch { /* no review */ }
    if (issues.length) {
      await log(id, `› المراجعة على الفيديو الحقيقي وجدت ${issues.length} عيبًا — يصلحها`);
      try {
        const again = await writeOverlayPlan({ map, idea: job.idea, w, h, ask: director, log: logLine, feedback: issues, previous: plan });
        if (again.compiled.items.length) { plan = again.plan; compiled = again.compiled; html = await build(); }
      } catch (e) { await log(id, `› التحسين لم يكتمل: ${e instanceof Error ? e.message.slice(0, 100) : e}`); }
    } else {
      await log(id, "› المراجعة على الفيديو الحقيقي ✓");
    }
    const overlay = { plan, zooms: compiled.zooms, cues: compiled.cues, grade: compiled.grade, music: compiled.music, cutaways: compiled.cutaways };
    await db.update(codeVideos).set({ html, analysis: { ...opts, map, overlay }, status: autoConvert ? "queued" : "draft", updatedAt: new Date() }).where(eq(codeVideos.id, id));
    await log(id, autoConvert ? "✓ مكتوب ومراجَع — دخل طابور التركيب" : "✓ مكتوب ومراجَع — اضغط تحويل");
    if (autoConvert) void kickCodeVideoQueue();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await log(id, `✗ ${msg}`).catch(() => undefined);
    await db.update(codeVideos).set({ status: "failed", error: msg.slice(0, 1000), updatedAt: new Date() }).where(eq(codeVideos.id, id));
  } finally {
    await src.cleanup();
  }
}
