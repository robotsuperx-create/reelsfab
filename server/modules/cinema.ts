import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { CINEMA_FORMATS, CINEMA_MUSIC, cinemaScriptSchema } from "../../shared/cinema";
import { CINEMA_SERIES, CINEMA_SERIES_INFO, type CinemaSeries } from "../../shared/cinema-series";
import type { CodeAgentEngine } from "../../shared/code-video";
import { memberProcedure } from "../procedures";
import { router } from "../_core/trpc";
import { agentEngines, ask } from "../services/code-agent";
import { getCinemaJob, listCinemaJobs, resumeCinemaReview, startCinemaJob } from "../services/cinema";
import { writeCinemaScript, writeLongCinema } from "../services/cinema/director";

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
  const lang = /[؀-ۿ]/.test(input.idea) ? "ar" : "en";
  const voice = input.voice ?? (info && lang === "en" ? info.voice : undefined);
  const music = input.music ?? ((info?.music as (typeof CINEMA_MUSIC)[number] | undefined) ?? undefined);
  return startCinemaJob({
    idea: input.idea,
    userId,
    options: { format: input.format, seconds: input.seconds, voice, music, engine, series, facts: input.facts },
    // Over 2.5 minutes the director plans chapters first, then writes them one by one (a quiz is written in one go).
    write: job => (input.seconds > 150 && series !== "quiz" ? writeLongCinema : writeCinemaScript)({
      idea: input.idea, seconds: input.seconds, format: input.format, lang, series,
      ask: (system, prompt, what) => ask(engine, system, prompt, { id: 0, userId, what, refType: "cinema" }),
      log: async line => { job.log.push(line); },
    }),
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
});
