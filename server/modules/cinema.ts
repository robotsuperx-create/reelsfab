import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { CINEMA_FORMATS, CINEMA_MUSIC, cinemaScriptSchema } from "../../shared/cinema";
import { BOARD_SERIES, CINEMA_SERIES, CINEMA_SERIES_INFO, PHOTO_BOARD_SERIES, type CinemaSeries } from "../../shared/cinema-series";
import { buildDossier, dossierBrief } from "../services/cinema/dossier";
import { outputDir } from "../output";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CINEMA_CHANNELS, channelOfSeries, nextShortSlots } from "../../shared/cinema-channels";
import type { CodeAgentEngine } from "../../shared/code-video";
import { memberProcedure } from "../procedures";
import { router } from "../_core/trpc";
import { agentEngines, ask } from "../services/code-agent";
import { getCinemaJob, listCinemaJobs, resumeCinemaReview, startCinemaJob } from "../services/cinema";
import { writeCinemaScript, writeLongCinema } from "../services/cinema/director";
import { getPainting, listPaintings, paintCode, paintingId, paintingUrl, removePainting, repaint, revisePainting, type PaintTime } from "../services/cinema/painter";

/* The paint room: places drawn in code, in the background (a painting takes the writer a minute or two). */
type PaintTask = { key: string; prompt: string; time: PaintTime; status: "painting" | "done" | "failed"; log: string[]; error?: string; id?: string; startedAt: number };
const paintTasks = new Map<string, PaintTask>();
const TIMES = ["day", "dawn", "dusk", "night"] as const;
function runPaint(key: string, prompt: string, time: PaintTime, work: (log: (l: string) => void) => Promise<string>) {
  const t: PaintTask = { key, prompt, time, status: "painting", log: [], startedAt: Date.now() };
  paintTasks.set(key, t);
  for (const [k, v] of paintTasks) if (v.status !== "painting" && Date.now() - v.startedAt > 3_600_000) paintTasks.delete(k);
  void work(l => { t.log.push(l); })
    .then(id => { t.status = "done"; t.id = id; })
    .catch(e => { t.status = "failed"; t.error = e instanceof Error ? e.message : String(e); });
  return { key };
}
const paintRouter = router({
  /** Describe a place → the writer draws it in code (written, painted, fixed, looked at once) into the library. */
  start: memberProcedure.input(z.object({ prompt: z.string().trim().min(6, "صف المكان بجملة").max(600), time: z.enum(TIMES).default("day"), engine: z.enum(["claude-code", "api"]).optional() })).mutation(async ({ input, ctx }) => {
    const engine = await pickEngine(input.engine);
    const key = `p-${Date.now().toString(36)}`;
    return runPaint(key, input.prompt, input.time, async log => (await paintCode(input.prompt, { time: input.time, log, ask: (system, prompt, what, images) => ask(engine, system, prompt, { id: 0, userId: ctx.user?.id ?? null, what, refType: "cinema" }, images) })).id);
  }),
  /** A change in plain words to a painting already in the library. */
  revise: memberProcedure.input(z.object({ id: z.string().max(40), note: z.string().trim().min(3).max(600), engine: z.enum(["claude-code", "api"]).optional() })).mutation(async ({ input, ctx }) => {
    const p = await getPainting(input.id);
    if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "الرسمة غير موجودة" });
    const engine = await pickEngine(input.engine);
    return runPaint(`r-${Date.now().toString(36)}`, p.prompt, p.time, async () => { await revisePainting(p.id, input.note, (system, prompt, what, images) => ask(engine, system, prompt, { id: 0, userId: ctx.user?.id ?? null, what, refType: "cinema" }, images)); return p.id; });
  }),
  /** Code edited by hand (or another time of day): painted again at once. */
  save: memberProcedure.input(z.object({ id: z.string().max(40), code: z.string().max(30000).optional(), time: z.enum(TIMES).optional() })).mutation(async ({ input }) => {
    const r = await repaint(input.id, { code: input.code, time: input.time });
    if (!r.ok) throw new TRPCError({ code: "BAD_REQUEST", message: `الكود لم يُرسم: ${r.error}` });
    return { ok: true };
  }),
  remove: memberProcedure.input(z.object({ id: z.string().max(40) })).mutation(async ({ input }) => { await removePainting(input.id); return { ok: true }; }),
  get: memberProcedure.input(z.object({ id: z.string().max(40) })).query(async ({ input }) => {
    const p = await getPainting(input.id);
    if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "الرسمة غير موجودة" });
    return { ...p, url: paintingUrl(p) };
  }),
  /** The library and the paintings in progress. */
  list: memberProcedure.query(async () => ({
    paintings: (await listPaintings()).map(p => ({ id: p.id, prompt: p.prompt, time: p.time, updated: p.updated, url: paintingUrl(p) })),
    tasks: [...paintTasks.values()].sort((a, b) => b.startedAt - a.startedAt).slice(0, 12),
  })),
  /** A library painting as a backdrop entry for a script ({"id","draw"}). */
  backdrop: memberProcedure.input(z.object({ id: z.string().max(40) })).query(async ({ input }) => {
    const p = await getPainting(input.id);
    if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "الرسمة غير موجودة" });
    return { id: `place-${p.id.slice(0, 8)}`, draw: { kind: "custom" as const, time: p.time, prompt: p.prompt, code: p.code } };
  }),
  idOf: memberProcedure.input(z.object({ prompt: z.string().max(600), time: z.enum(TIMES).default("day") })).query(({ input }) => paintingId(input.prompt, input.time)),
});

const startInput = z.object({
  idea: z.string().trim().min(8, "اكتب الفكرة بجملة على الأقل").max(12000),
  seconds: z.number().int().min(15).max(3600).default(30),
  format: z.enum(CINEMA_FORMATS).default("9:16"),
  voice: z.string().max(60).optional(),
  music: z.enum(CINEMA_MUSIC).optional(),
  engine: z.enum(["claude-code", "api"]).optional(),
  /** A fixed show format (quiz, what-if, company story) the director follows episode after episode. */
  series: z.enum(CINEMA_SERIES).optional(),
  /** Fact gate (on by default). */
  facts: z.boolean().optional(),
});

async function pickEngine(want?: CodeAgentEngine) {
  const e = await agentEngines();
  const engine = want === "api" && e.api ? "api" : want === "claude-code" && e.claudeCode ? "claude-code" : e.claudeCode ? "claude-code" : e.api ? "api" : null;
  if (!engine) throw new TRPCError({ code: "BAD_REQUEST", message: "لا عقل للمخرج: سجّل الدخول في Claude Code على هذا الجهاز أو أضف مفتاح Claude في مركز التكاملات" });
  return engine as CodeAgentEngine;
}

/** Queues one video: the series fills in what the owner left empty (horizontal, English voice, music, length). */
export function queueCinema(input: z.infer<typeof startInput>, engine: CodeAgentEngine, userId: number | null) {
  const series: CinemaSeries | undefined = input.series;
  const info = series ? CINEMA_SERIES_INFO[series] : null;
  // A channel speaks its own language whatever language the idea was typed in (the owner briefs in Arabic).
  const lang = (series && channelOfSeries(series)?.language) || (/[؀-ۿ]/.test(input.idea) ? "ar" : "en");
  const voice = input.voice ?? (info && (lang === "en" || BOARD_SERIES.includes(series!)) ? info.voice : undefined);
  const music = input.music ?? ((info?.music as (typeof CINEMA_MUSIC)[number] | undefined) ?? undefined);
  return startCinemaJob({
    idea: input.idea,
    userId,
    options: { format: input.format, seconds: input.seconds, voice, music, engine, series, facts: input.facts },
    // Over 2.5 minutes the director plans chapters first, then writes them one by one (a quiz is written in one go).
    write: async job => {
      const askIt = (system: string, prompt: string, what: string) => ask(engine, system, prompt, { id: 0, userId, what, refType: "cinema" });
      const log = async (line: string) => { job.log.push(line); };
      let idea = input.idea;
      // The photo channels gather the story's dossier first (verified Wikipedia titles + the timeline of moments);
      // the writer then tells the story from it. A failed dossier never stops the episode.
      if (series && PHOTO_BOARD_SERIES.includes(series)) {
        try {
          const d = await buildDossier(input.idea, askIt, { lang, log });
          await writeFile(join(outputDir(), "cinema", job.id, "dossier.json"), JSON.stringify(d, null, 1), "utf8").catch(() => undefined);
          idea = `${input.idea}\n\n${dossierBrief(d)}`;
        } catch (e) {
          await log(`› ملف الصور لم يكتمل (${e instanceof Error ? e.message.slice(0, 100) : e}) — يكتب المخرج بدونه`);
        }
      }
      return (input.seconds > 150 && series !== "quiz" ? writeLongCinema : writeCinemaScript)({ idea, seconds: input.seconds, format: input.format, lang, series, ask: askIt, log });
    },
  });
}

/**
 * The lines of a Short: the cold open of a long video (everything before the first chapter), or for a quiz the hook
 * and the first two questions with their answers; capped near 60 s of speech (≈ 150 English words).
 */
export function shortLines<L extends { say: string; chapter?: string; shots: { type: string }[] }>(lines: L[]) {
  const out: L[] = [];
  let words = 0, quizzes = 0;
  for (const [k, l] of lines.entries()) {
    if (k > 0 && l.chapter) break;
    const isQuiz = l.shots.some(s => s.type === "quiz");
    if (isQuiz && quizzes === 2) break;
    const w = l.say.split(/\s+/).length;
    if (words + w > 150 && !(out.length && out[out.length - 1].shots.some(s => s.type === "quiz"))) break;
    out.push(l);
    words += w;
    if (isQuiz) quizzes++;
  }
  return out;
}

export const cinemaRouter = router({
  /** Starts a narrated cinema video: the director writes it, then facts, voice, pictures, recording, mix and review run in the background. */
  start: memberProcedure.input(startInput).mutation(async ({ input, ctx }) => queueCinema(input, await pickEngine(input.engine), ctx.user?.id ?? null)),
  /** Several episodes at once (one idea per entry), made one after another. */
  batch: memberProcedure
    .input(startInput.omit({ idea: true }).extend({ ideas: z.array(z.string().trim().min(8).max(4000)).min(1).max(20) }))
    .mutation(async ({ input, ctx }) => {
      const engine = await pickEngine(input.engine);
      const ids: string[] = [];
      for (const idea of input.ideas) ids.push((await queueCinema({ ...input, idea }, engine, ctx.user?.id ?? null)).id);
      return { ids };
    }),
  /** A finished script straight to the engine (written and fact-checked outside the director). */
  fromScript: memberProcedure.input(z.object({ script: cinemaScriptSchema, voice: z.string().max(60).optional(), music: z.enum(CINEMA_MUSIC).optional() })).mutation(async ({ input, ctx }) => {
    return startCinemaJob({ idea: input.script.title, script: input.script, userId: ctx.user?.id ?? null, options: { format: input.script.format, seconds: 0, voice: input.voice ?? input.script.voice, music: input.music ?? input.script.music, facts: false } });
  }),
  /** Same script again (no new writing): after a fix, or to try another voice or format. */
  /** Finishes a video whose last stage (check + publish package) was cut off. */
  finish: memberProcedure.input(z.object({ id: z.string().max(40) })).mutation(async ({ input, ctx }) => {
    const j = await getCinemaJob(input.id);
    if (!j) throw new TRPCError({ code: "NOT_FOUND", message: "لا فيديو بهذا الرقم" });
    if (j.status === "done") return { id: j.id };
    void resumeCinemaReview(input.id, ctx.user?.id ?? null).catch(e => console.warn("[cinema] finish", e instanceof Error ? e.message : e));
    return { id: j.id };
  }),
  retry: memberProcedure.input(z.object({ id: z.string().max(40), voice: z.string().max(60).optional(), format: z.enum(CINEMA_FORMATS).optional() })).mutation(async ({ input, ctx }) => {
    const j = await getCinemaJob(input.id);
    if (!j?.script) throw new TRPCError({ code: "BAD_REQUEST", message: "لا سكربت محفوظ لهذا الريل" });
    return startCinemaJob({ idea: j.idea, script: j.script, userId: ctx.user?.id ?? null, options: { ...j.options, voice: input.voice ?? j.options.voice, format: input.format ?? j.options.format, facts: j.facts ? false : j.options.facts } });
  }),
  /** A vertical Short cut from a finished long video: its cold open (up to the first chapter, ≤ 60 s) re-rendered 9:16. */
  short: memberProcedure.input(z.object({ id: z.string().max(40) })).mutation(async ({ input, ctx }) => {
    const j = await getCinemaJob(input.id);
    if (!j?.script) throw new TRPCError({ code: "BAD_REQUEST", message: "لا سكربت محفوظ لهذا الفيديو" });
    const lines = shortLines(j.script.lines);
    if (!lines.length) throw new TRPCError({ code: "BAD_REQUEST", message: "لا مقطع افتتاحي يصلح لـ Short" });
    const script = { ...j.script, title: `${j.script.title} #shorts`.slice(0, 160), format: "9:16" as const, lines: lines.map(l => ({ ...l, chapter: undefined })) };
    return startCinemaJob({ idea: `Short: ${j.idea}`.slice(0, 12000), script, userId: ctx.user?.id ?? null, options: { ...j.options, format: "9:16", seconds: 0, facts: false } });
  }),
  get: memberProcedure.input(z.object({ id: z.string().max(40) })).query(async ({ input }) => {
    const j = await getCinemaJob(input.id);
    if (!j) throw new TRPCError({ code: "NOT_FOUND", message: "غير موجود" });
    return j;
  }),
  list: memberProcedure.query(() => listCinemaJobs(30)),
  /** The studio's story channels with their latest episodes and the next free slots for their shorts. */
  channels: memberProcedure.query(async () => {
    const jobs = await listCinemaJobs(400);
    const now = new Date();
    return CINEMA_CHANNELS.map(c => {
      const mine = jobs.filter(j => j.options?.series === c.series);
      return {
        ...c,
        episodes: mine.slice(0, 8).map(j => ({ id: j.id, title: j.script?.title ?? j.idea.slice(0, 80), status: j.status, createdAt: j.createdAt })),
        made: mine.filter(j => j.status === "done").length,
        nextShorts: nextShortSlots(c, 3, now),
      };
    });
  }),
  paint: paintRouter,
});
