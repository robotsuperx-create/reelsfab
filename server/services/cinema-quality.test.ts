import { describe, expect, it } from "vitest";
import { DUO_WALK, boardDirection, cinemaScriptSchema, compileCinema, cuesOfPlan, estimateTiming, type DuoHostSpot } from "../../shared/cinema";
import { scriptProblems } from "./cinema/director";
import { relevantPassages } from "./cinema/factcheck";
import { chaptersOf, stamp } from "./cinema/package";
import { alignWords, verdictOf } from "./cinema/qc";

const quiz = (answerLine = "Saturn, with 274 confirmed moons as of 2025.", shotOnAnswer = false) => cinemaScriptSchema.parse({
  title: "q", format: "16:9", lang: "en", lines: [
    { say: "Which planet has the most known moons? Jupiter, Saturn, Uranus, or Neptune?", shots: [{ type: "quiz", question: "Which planet has the most known moons?", options: ["Jupiter", "Saturn", "Uranus", "Neptune"], answer: 1, countdown: 5, revealAt: "Saturn" }] },
    { say: answerLine, shots: shotOnAnswer ? [{ type: "dark" }] : [] },
    { say: "Next one is harder.", shots: [{ type: "dark" }] },
  ],
});

describe("quiz shot", () => {
  it("leaves the countdown silent after the question and reveals on the answer word", () => {
    const s = quiz();
    const timings = s.lines.map(l => estimateTiming(l.say));
    const plan = compileCinema(s, timings);
    const q = plan.shots[0] as Record<string, number>;
    expect(q.countTo - q.countFrom).toBeCloseTo(5, 3);
    // the answer line starts after the countdown
    expect(plan.lineStarts[1]).toBeGreaterThanOrEqual(q.countTo);
    expect(q.revealAt).toBeCloseTo(plan.lineStarts[1] + timings[1].words[0].s, 3);
    expect(plan.cues.filter(c => c.name === "tick")).toHaveLength(5);
    expect(plan.cues.some(c => c.name === "ding" && Math.abs(c.t - q.revealAt) < 1e-6)).toBe(true);
    // the card stays on through the answer line
    expect(plan.shots[1].start).toBeGreaterThan(plan.lineStarts[1]);
  });
  it("flags an answer line with a shot or without the right option", () => {
    expect(scriptProblems(quiz(undefined, true), 20, "quiz").some(p => p.includes("answer line must have no shot"))).toBe(true);
    expect(scriptProblems(quiz("It is the ringed giant."), 20, "quiz").some(p => p.includes("revealAt") || p.includes("must say the right option"))).toBe(true);
  });
});

describe("quality gates", () => {
  it("aligns heard words to the script", () => {
    const r = alignWords("Saturn has 274 moons".split(" "), "saturn has 247 moons".split(" "));
    expect(r.wrong).toEqual([{ i: 2, heard: "247" }]);
    expect(r.wer).toBeCloseTo(0.25);
  });
  it("judges a file", () => {
    const file = { duration: 180, audioDuration: 180.2, lufs: -14.1, truePeak: -1.3, black: [], frozen: [], silent: [] };
    expect(verdictOf({ wer: 0.02, misses: [], engine: "whisper" }, file, { average: 8.2, frames: [] }, 180).verdict).toBe("pass");
    expect(verdictOf({ wer: 0.3, misses: [], engine: "whisper" }, file, { average: 8.2, frames: [] }, 180).verdict).toBe("fail");
    expect(verdictOf({ wer: 0.02, misses: [], engine: "whisper" }, { ...file, black: [{ start: 3, end: 5 }] }, { average: 8, frames: [] }, 180).verdict).toBe("check");
  });
  it("picks the passage that holds the claim's number", () => {
    const text = "Saturn is the sixth planet.\n\nIt has a ring system.\n\nAs of 2025, Saturn has 274 confirmed moons, the most of any planet.";
    expect(relevantPassages(text, "Saturn has 274 moons", 120)).toContain("274");
  });
  it("writes YouTube chapters only when they are valid", () => {
    const s = cinemaScriptSchema.parse({ title: "t", lines: [{ say: "a" }, { say: "b", chapter: "Rise" }, { say: "c", chapter: "Fall" }] });
    expect(chaptersOf(s, [0, 20, 60], 120)).toEqual(["0:00 Intro", "0:20 Rise", "1:00 Fall"]);
    expect(chaptersOf(s, [0, 5, 60], 120)).toEqual([]);
    expect(stamp(3725)).toBe("1:02:05");
  });
});

import { speechTokens } from "./cinema/qc";
describe("speech tokens", () => {
  it("reads numbers and hyphens like a listener", () => {
    expect(speechTokens("about 385,000 kilometres, two-thirds of it")).toEqual(["about", "385000", "kilometres,", "two", "thirds", "of", "it"]);
    expect(speechTokens("385 ,000 km")).toEqual(["385000", "km"]);
  });
});

import { timingsFromHeard } from "../../shared/cinema";
describe("timings from what was heard", () => {
  it("gives every script word a time, matched or spread", () => {
    const t = timingsFromHeard("Saturn has 274 moons today.", [{ word: "Saturn", start: 0.1, end: 0.5 }, { word: "has", start: 0.55, end: 0.7 }, { word: "moons", start: 1.9, end: 2.2 }, { word: "today", start: 2.3, end: 2.7 }], 3);
    expect(t.words.map(w => w.w)).toEqual(["Saturn", "has", "274", "moons", "today."]);
    expect(t.words[0].s).toBeCloseTo(0.1);
    expect(t.words[2].s).toBeGreaterThanOrEqual(0.7);
    expect(t.words[2].s).toBeLessThan(1.9);
    expect(t.words[3].s).toBeCloseTo(1.9);
    expect(t.seconds).toBe(3);
  });
});

import { shortLines } from "../modules/cinema";
describe("short from a long video", () => {
  it("takes the cold open up to the first chapter", () => {
    const l = (say: string, chapter?: string) => ({ say, chapter, shots: [] as { type: string }[] });
    expect(shortLines([l("a b"), l("c d"), l("e", "Rise"), l("f")]).map(x => x.say)).toEqual(["a b", "c d"]);
  });
  it("keeps a quiz question with its answer and stops after two", () => {
    const q = (say: string) => ({ say, shots: [{ type: "quiz" }] as { type: string }[] });
    const a = (say: string) => ({ say, shots: [] as { type: string }[] });
    expect(shortLines([a("hook"), q("q1"), a("a1"), q("q2"), a("a2"), q("q3"), a("a3")]).map(x => x.say)).toEqual(["hook", "q1", "a1", "q2", "a2"]);
  });
});

describe("illustrated scenes", () => {
  it("compiles scene shots with dissolves, timed figures, labels and subtitles", async () => {
    const { cinemaScriptSchema, compileCinema, estimateTiming } = await import("../../shared/cinema");
    const script = cinemaScriptSchema.parse({
      title: "t", format: "16:9", look: "illustrated",
      lines: [
        { say: "ليلة السادس والعشرين من مارس استيقظت صنعاء على هدير الطائرات.", shots: [
          { type: "scene", src: "bg:yemen/sanaa.jpg", figures: [{ x: 0.5, pose: "talk", say: "مرحبا", sayAt: "صنعاء" }], labels: [{ text: "صنعاء", x: 0.5, y: 0.3, at: "صنعاء" }] },
          { type: "scene", at: "هدير", src: "bg:yemen/jets.jpg", fx: "sparks" }] },
        { say: "تحالف من عشر دول بدأ القصف.", shots: [{ type: "scene", src: "bg:yemen/warroom.jpg" }] },
      ],
    });
    const timings = script.lines.map(l => estimateTiming(l.say));
    const plan = compileCinema(script, timings);
    expect(plan.shots.map(s => s.type)).toEqual(["scene", "scene", "scene"]);
    expect(plan.shots.every(s => s.transition === "dissolve")).toBe(true);
    expect(plan.needs.map(n => n.src)).toEqual(["bg:yemen/sanaa.jpg", "bg:yemen/jets.jpg", "bg:yemen/warroom.jpg"]);
    const fig = (plan.shots[0].figures as { sayAt: number }[])[0];
    const lab = (plan.shots[0].labels as { at: number }[])[0];
    expect(fig.sayAt).toBeCloseTo(lab.at, 3);
    expect(lab.at).toBeGreaterThan(plan.shots[0].start as number);
    expect(plan.subs?.length).toBeGreaterThanOrEqual(3);
    for (let k = 0; k + 1 < plan.subs!.length; k++) expect(plan.subs![k].b).toBeLessThanOrEqual(plan.subs![k + 1].a);
    expect(plan.subs!.map(s => s.text).join(" ")).toBe(script.lines.map(l => l.say).join(" "));
  });
  it("keeps the episode script valid", async () => {
    const { cinemaScriptSchema } = await import("../../shared/cinema");
    const { readFileSync } = await import("node:fs");
    const s = cinemaScriptSchema.parse(JSON.parse(readFileSync("tools/cinema/episodes/houthis-saudi.json", "utf8")));
    expect(s.look).toBe("illustrated");
    expect(s.lines.length).toBeGreaterThan(30);
  });
});

describe("arabic voice check", () => {
  it("hears close Arabic spellings as the same word and keeps real misses", async () => {
    const { alignWords, nearArabic } = await import("./cinema/qc");
    expect(nearArabic("استيقظت", "استيقضت")).toBe(true);
    expect(nearArabic("تقوده", "انتقوده")).toBe(true);
    expect(nearArabic("الحوثيون", "الحفيون")).toBe(true);
    expect(nearArabic("صنعاء", "عدن")).toBe(false);
    const r = alignWords("استيقظت صنعاء على هدير الطائرات".split(" "), "استيقضت صنعاء على هدير الطاءرات".split(" "));
    expect(r.wer).toBe(0);
    const miss = alignWords("استيقظت صنعاء على هدير الطائرات".split(" "), "استيقضت عدن على هدير الطائرات".split(" "));
    expect(miss.wrong.map(w => w.heard)).toEqual(["عدن"]);
  });
});

describe("arabic numbers in the voice check", () => {
  it("hears a year said in words and written as one figure as the same thing, and still reports a changed name", async () => {
    const { voiceCheck } = await import("./cinema/qc");
    const { cinemaScriptSchema } = await import("../../shared/cinema");
    const script = cinemaScriptSchema.parse({ title: "t", format: "16:9", lines: [
      { say: "في عامِ ألفٍ وتسعِمئةٍ واثنين وثمانين، تأسّس حزبُ الله.", shots: [] },
      { say: "ستُّ منشآتٍ نوويّة في نطنز.", shots: [] },
      { say: "وصل الشهيد قاسم سليماني إلى بغداد.", shots: [] },
    ] });
    const heard = ["في عام 1982 تأسس حزب الله", "6 منشآت نووية في نطنز", "وصل الشهيد قاسم سليماني إلى دمشق"];
    const r = await voiceCheck(script, ["a", "b", "c"], async f => heard[["a", "b", "c"].indexOf(f)].split(" ").map(word => ({ word })));
    if (!("misses" in r)) throw new Error("skipped");
    expect(r.misses.filter(m => m.line < 3)).toEqual([]);
    expect(r.misses.map(m => m.line)).toEqual([3]);
  });
});

describe("logic series", () => {
  it("knows which backdrops a script still needs and flags non-scene shots", async () => {
    const { cinemaScriptSchema, sceneBackdropsUsed } = await import("../../shared/cinema");
    const { scriptProblems } = await import("./cinema/director");
    const s = cinemaScriptSchema.parse({
      title: "t", format: "16:9", look: "illustrated", backdrops: [{ id: "court-room", draw: { kind: "courtroom" } }],
      lines: [
        { say: "هل كل ما نسمعه صحيح أم أن هناك ما لا يقال لنا عادة في هذه القصة؟", shots: [{ type: "scene", src: "draw:court-room", figures: [{ x: 0.5, beats: [{ at: "صحيح", mood: "confused" }] }] }] },
        { say: "لنفكك الفكرة.", shots: [{ type: "launch" }, { type: "scene", src: "draw:lab-table" }] },
      ],
    });
    expect(sceneBackdropsUsed(s)).toEqual([]);
    const p = scriptProblems(s, 10, "logic");
    expect(p.some(x => x.includes('"launch" is not used in this show'))).toBe(true);
    expect(p.some(x => x.includes('"lab-table" is not in "backdrops"'))).toBe(true);
    const { compileCinema, estimateTiming } = await import("../../shared/cinema");
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    expect(plan.shots[0].draw).toMatchObject({ kind: "courtroom", time: "day" });
    expect(plan.needs.length).toBe(0);
    expect(p.some(x => x.includes("give it 2–3 scene shots"))).toBe(true);
  });
});

describe("the teacher's lesson, living maps, variety and the voice's vowels", () => {
  it("holds the board until its last line is written and read, and drops a shot that would only flash", async () => {
    const { cinemaScriptSchema, compileCinema, estimateTiming, boardReadSeconds } = await import("../../shared/cinema");
    const s = cinemaScriptSchema.parse({
      title: "t", format: "16:9", look: "illustrated",
      backdrops: [{ id: "board", draw: { kind: "classroom" } }, { id: "city", draw: { kind: "city" } }, { id: "desert", draw: { kind: "desert" } }],
      lines: [
        { say: "ما معنى التخصيب؟ لنشرحه على السبورة.", shots: [{ type: "scene", src: "draw:board", lesson: true }], board: [{ text: "تخصيب اليورانيوم", kind: "title", at: "التخصيب؟" }] },
        { say: "القنبلة تحتاج تسعين في المئة.", board: [{ text: "القنبلة: 90%", kind: "box", at: "القنبلة" }], shots: [] },
        { say: "ثم نذهب إلى طهران.", shots: [{ type: "scene", src: "draw:city" }, { type: "scene", src: "draw:desert", at: "طهران." }] },
      ],
    });
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    const lesson = plan.shots[0] as { lesson?: boolean; board: { text: string; at: number; dur: number }[]; end: number };
    expect(lesson.lesson).toBe(true);
    expect(lesson.board.map(b => b.text)).toEqual(["تخصيب اليورانيوم", "القنبلة: 90%"]);
    const last = lesson.board[1];
    expect(lesson.end).toBeGreaterThanOrEqual(+(last.at + last.dur + boardReadSeconds(last.text)).toFixed(2));
    expect(plan.cues.filter(c => c.name === "chalk").length).toBe(2);
  });
  it("flags board lines without a lesson, places used too often and unknown cities", async () => {
    const { cinemaScriptSchema } = await import("../../shared/cinema");
    const { scriptProblems } = await import("./cinema/director");
    const s = cinemaScriptSchema.parse({
      title: "t", format: "16:9", look: "illustrated",
      backdrops: [{ id: "hall", draw: { kind: "hall" } }, { id: "m", draw: { kind: "map", region: "iran", cities: [{ name: "Natanz" }, { name: "Xyzzyville" }] } }],
      lines: [
        { say: "القاعة الأولى.", shots: [{ type: "scene", src: "draw:hall" }], board: [{ text: "خطأ", at: "القاعة" }] },
        { say: "القاعة مرة أخرى.", shots: [{ type: "scene", src: "draw:hall" }, { type: "scene", src: "draw:hall" }, { type: "scene", src: "draw:hall" }] },
      ],
    });
    const p = scriptProblems(s, 4, "story");
    expect(p.some(x => x.includes("need a lesson on screen"))).toBe(true);
    expect(p.some(x => x.includes('"hall" is used 4 times'))).toBe(true);
    expect(p.some(x => x.includes('"Xyzzyville" is unknown'))).toBe(true);
    expect(p.some(x => x.includes('"Natanz" is unknown'))).toBe(false);
  });
  it("places map cities and arrows from real coordinates", async () => {
    const { prepareDrawnBackdrops } = await import("./cinema/backdrops");
    const plan = prepareDrawnBackdrops({ shots: [{ type: "scene", draw: { kind: "map", region: "iran", cities: [{ name: "Tehran", ar: "طهران" }, { name: "Nowhere" }], arrows: [{ from: "Israel", to: "Natanz" }] } }] as Record<string, unknown>[] });
    const d = plan.shots[0].draw as { cities: { ar: string; lat: number; lon: number }[]; arrows: { from: number[]; to: number[] }[] };
    expect(d.cities).toHaveLength(1);
    expect(d.cities[0].lat).toBeCloseTo(35.69, 1);
    expect(d.arrows[0].to[1]).toBeCloseTo(33.51, 1);
  });
  it("reads the vowelled twin with the pronunciation list on top", async () => {
    const { voiceText } = await import("./cinema/pronounce");
    expect(voiceText({ say: "وصل مصدق." })).toBe("وصل مُصَدِّق.");
    expect(voiceText({ say: "وصل مصدق.", speak: "وَصَلَ مُصَدِّقٌ." })).toBe("وَصَلَ مُصَدِّق.");
    expect(voiceText({ say: "والخميني في النجف" })).toBe("والخُمَيْنِي في النَّجَف");
  });
});

describe("paint room (places drawn in code)", () => {
  it("accepts custom places, asks for a description, and reads code out of any answer", async () => {
    const { cinemaScriptSchema } = await import("../../shared/cinema");
    const { scriptProblems } = await import("./cinema/director");
    const { extractCode, paintingId } = await import("./cinema/painter");
    const s = cinemaScriptSchema.parse({
      title: "t", format: "16:9", look: "illustrated",
      backdrops: [{ id: "stadium", draw: { kind: "custom", prompt: "A stadium at night", time: "night" } }, { id: "nothing", draw: { kind: "custom" } }],
      lines: [{ say: "ملعب فارغ في الليل.", shots: [{ type: "scene", src: "draw:stadium" }] }],
    });
    const p = scriptProblems(s, 5, "logic");
    expect(p.some(x => x.includes(`backdrop "nothing" is custom`))).toBe(true);
    expect(p.some(x => x.includes(`backdrop "stadium" is custom`))).toBe(false);
    expect(extractCode("```js\nk.sky();\n```")).toBe("k.sky();");
    expect(extractCode("function (k) {\n  k.sky(0.5);\n}")).toBe("k.sky(0.5);");
    expect(extractCode("(k) => { k.ground(700); }")).toBe("k.ground(700);");
    expect(paintingId(" A Stadium ", "night")).toBe(paintingId("a stadium", "night"));
    expect(paintingId("a stadium", "day")).not.toBe(paintingId("a stadium", "night"));
  });

  it("paints a custom backdrop before voicing and reuses the library", async () => {
    const { paintCustomBackdrops } = await import("./cinema/painter");
    const script = { backdrops: [{ id: "a", draw: { kind: "custom" as const, time: "day" as const, prompt: "x" + Date.now(), code: "k.sky();" } }, { id: "b", draw: { kind: "city" as const, time: "day" as const } }] };
    // Nothing to paint: the script comes back as it was, without asking anyone.
    expect(await paintCustomBackdrops(script, null, () => {})).toBe(script);
    await expect(paintCustomBackdrops({ backdrops: [{ id: "c", draw: { kind: "custom", time: "day", prompt: "a bridge" } }] }, null, () => {})).rejects.toThrow(/لا كاتب/);
  });
});

describe("archival photos and revered figures in illustrated scenes", () => {
  it("compiles photos with their words and asks the server for them; keeps noble figures still", async () => {
    const { cinemaScriptSchema, compileCinema, estimateTiming } = await import("../../shared/cinema");
    const { scriptProblems } = await import("./cinema/director");
    const s = cinemaScriptSchema.parse({
      title: "t", format: "16:9", look: "illustrated",
      backdrops: [{ id: "st", draw: { kind: "study" } }],
      lines: [{ say: "عاد الإمام إلى طهران واستقبله الملايين في الشوارع.", shots: [{ type: "scene", src: "draw:st",
        photos: [{ wiki: "Ruhollah Khomeini", caption: "طهران 1979", at: "الملايين" }, { query: "Tehran 1979 crowd" }],
        figures: [{ kind: "noble", x: 0.5, face: "back", say: "لا" }] }] }],
    });
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    const shot = plan.shots[0] as { photos: { at: number; wiki?: string }[] };
    expect(shot.photos).toHaveLength(2);
    expect(shot.photos[0].at).toBeGreaterThan(shot.photos[1].at);
    expect(plan.needs[0].photos).toEqual([{ wiki: "Ruhollah Khomeini", query: undefined }, { wiki: undefined, query: "Tehran 1979 crowd" }]);
    expect(scriptProblems(s, 5, "logic").some(p => p.includes('"noble" figure never speaks'))).toBe(true);
  });
});

import { speaksAsTheCountry } from "./cinema/director";
describe("narrator voice", () => {
  it("flags lines that speak as the country, not narrator-viewer or quoted speech", () => {
    expect(speaksAsTheCountry("طائراتٌ جاءتْ لعمليةٍ سريةٍ داخلَ أرضِنا")).toBe("أرضنا");
    expect(speaksAsTheCountry("سوريا وقفتْ معنا ثماني سنوات")).toBe("معنا");
    expect(speaksAsTheCountry("وباعتْنا غواصاتِ كيلو")).toBe("وباعتنا");
    expect(speaksAsTheCountry("علينا أن نعودَ ألفًا وثلاثمئة عام")).toBeNull();
    expect(speaksAsTheCountry("«هيهاتَ منّا الذلّة»")).toBeNull();
    expect(speaksAsTheCountry("سوريا وقفتْ معها ثماني سنوات")).toBeNull();
  });
});

import { splitOutline } from "./cinema/director";
describe("episode length rule", () => {
  it("cuts a long outline into episodes of at most 20 minutes, chapters whole and in order", () => {
    const chapters = Array.from({ length: 10 }, (_, i) => ({ title: `c${i}`, seconds: 400, beats: [`b${i}`] }));
    const eps = splitOutline({ title: "قصة", chapters });
    expect(eps.length).toBe(4);
    for (const ep of eps) expect(ep.chapters.reduce((a, c) => a + c.seconds, 0)).toBeLessThanOrEqual(1200);
    expect(eps.flatMap(e => e.chapters.map(c => c.title))).toEqual(chapters.map(c => c.title));
    expect(eps[1].title).toBe("قصة — الحلقة 2");
    expect(eps[1].chapters[0].beats[0]).toMatch(/recap/);
    expect(eps[0].chapters.at(-1)!.beats.at(-1)).toMatch(/hook to the next episode/);
    expect(splitOutline({ title: "قصيرة", chapters: chapters.slice(0, 2) })).toHaveLength(1);
  });
  it("a joined film is cut into pieces with no recap, hook or new title at the seams", () => {
    const chapters = Array.from({ length: 6 }, (_, i) => ({ title: `c${i}`, seconds: 500, beats: [`b${i}`] }));
    const eps = splitOutline({ title: "فيلم", chapters, joined: true });
    expect(eps.length).toBe(3);
    expect(eps.every(e => e.title === "فيلم")).toBe(true);
    expect(eps.flatMap(e => e.chapters.flatMap(c => c.beats))).toEqual(chapters.map(c => c.beats[0]));
    expect([eps[0].continued, eps[0].continues, eps[0].next]).toEqual([false, true, "c2"]);
    expect([eps[2].continued, eps[2].continues]).toEqual([true, false]);
  });
});

import { designSoundtrack } from "../worker/sound/soundtrack";
describe("house style: archive paper, kinetic words, ink, year bar, silence, living air", () => {
  const style = () => cinemaScriptSchema.parse({
    title: "s", format: "16:9", lang: "ar", look: "illustrated",
    backdrops: [{ id: "lab", draw: { kind: "lab" } }, { id: "city", draw: { kind: "city" } }],
    lines: [
      { say: "في عام ألفين وعشرة كانت أجهزة الطرد تدور بلا توقف", year: 2010, shots: [{ type: "scene", src: "draw:lab", fx: "embers" }], texts: [{ text: "أجهزة الطرد تدور", style: "kinetic" }] },
      { say: "ثم وصلت وثيقة سرية تقول إن الهجوم جاء من الداخل", year: 2011, silence: 2, shots: [{ type: "document", title: "سري", lines: ["تقرير", "الفيروس", "الهجوم جاء من الداخل"], mark: 2, markAt: "الهجوم", fx: "ash" }] },
      { say: "وفي عام ألفين واثني عشر عاد البرنامج أقوى", chapter: "العودة", year: 2012, shots: [{ type: "scene", src: "draw:city" }], texts: [{ text: "1000", style: "counter", to: 1000 }] },
    ],
  });
  it("times the red pen, the kinetic words, the ink page turn, the years and the silence", () => {
    const s = style(), timings = s.lines.map(l => estimateTiming(l.say));
    const plan = compileCinema(s, timings);
    const doc = plan.shots.find(x => x.type === "document")!;
    expect(doc.mark).toBe(2);
    expect(doc.fx).toBe("ash");
    expect(doc.markAt).toBeCloseTo(plan.lineStarts[1] + timings[1].words[6].s, 3);
    expect(plan.shots.find(x => x.type === "scene" && x.fx === "embers")).toBeTruthy();
    expect(plan.shots.at(-1)!.transition).toBe("ink");
    const kin = plan.texts.find(x => x.style === "kinetic")!;
    const words = kin.words as { w: string; at: number }[];
    expect(words.map(w => w.w)).toEqual(["أجهزة", "الطرد", "تدور"]);
    expect(words[0].at).toBeCloseTo(plan.lineStarts[0] + timings[0].words[5].s, 3);
    for (let k = 1; k < words.length; k++) expect(words[k].at).toBeGreaterThan(words[k - 1].at);
    expect(plan.era).toEqual({ from: 2010, to: 2012, marks: [2010, 2011, 2012].map((y, k) => ({ t: +plan.lineStarts[k].toFixed(3), y })) });
    // Two seconds of silence after the document line, and the music told to sink there.
    const end1 = plan.lineStarts[1] + timings[1].words.at(-1)!.s + timings[1].words.at(-1)!.d;
    expect(plan.lineStarts[2] - end1).toBeGreaterThanOrEqual(2 - 1e-6);
    expect(plan.hush).toEqual([{ t: +(end1 + 0.05).toFixed(3), dur: 2 }]);
    expect(plan.cues.some(c => c.name === "hush" && c.dur === 2)).toBe(true);
    expect(plan.cues.some(c => c.name === "chalk" && Math.abs(c.t - (doc.markAt as number)) < 1e-6)).toBe(true);
  });
  it("flags plain texts in the illustrated show, a kinetic phrase the line never says, and a mark off the paper", () => {
    const s = style();
    s.lines[0].texts.push({ text: "عنوان", style: "slam" } as never);
    s.lines[2].texts.push({ text: "كلمات غير موجودة هنا", style: "kinetic" } as never);
    (s.lines[1].shots[0] as { mark?: number }).mark = 5;
    const p = scriptProblems(s, 20, "story");
    expect(p.some(x => x.includes('only "kinetic"'))).toBe(true);
    expect(p.some(x => x.includes("must be words the line says"))).toBe(true);
    expect(p.some(x => x.includes('"mark" 5'))).toBe(true);
  });
  it("sinks the music into a silence", async () => {
    const rms = (a: Float32Array, from: number, to: number) => { let v = 0; for (let i = from; i < to; i++) v += a[i] * a[i]; return Math.sqrt(v / Math.max(1, to - from)); };
    const loud = await designSoundtrack({ durationSec: 8, cues: [], mood: "tense", seed: 3 });
    const hushed = await designSoundtrack({ durationSec: 8, cues: [{ t: 3, name: "hush", dur: 2 }], mood: "tense", seed: 3 });
    const pcm = (b: Buffer) => { const d = new Int16Array(b.buffer, b.byteOffset + 44, (b.length - 44) / 2); const l = new Float32Array(d.length / 2); for (let i = 0; i < l.length; i++) l[i] = d[i * 2] / 32768; return l; };
    const a = pcm(loud.wav), b = pcm(hushed.wav), SR = 48000;
    expect(rms(b, 3.5 * SR, 4.8 * SR)).toBeLessThan(rms(a, 3.5 * SR, 4.8 * SR) * 0.5);
    expect(rms(b, 6.5 * SR, 7.5 * SR)).toBeGreaterThan(rms(a, 6.5 * SR, 7.5 * SR) * 0.9);
  });
});

import { dropShots } from "./cinema/index";
describe("a photo with no free picture in a drawn episode", () => {
  it("leaves no dark hole: the shot before it runs on", () => {
    const plan = { shots: [{ type: "scene", start: 0, end: 3 }, { type: "photo", start: 3, end: 6, dropped: true }, { type: "scene", start: 6, end: 9 }] as Record<string, unknown>[] };
    dropShots(plan);
    expect(plan.shots.map(s => [s.type, s.start, s.end])).toEqual([["scene", 0, 6], ["scene", 6, 9]]);
  });
});

describe("lessons that run into the next chapter, late red pens, a photo lost after a board", () => {
  const lessonThenChapter = (extra: boolean) => cinemaScriptSchema.parse({
    title: "l", format: "16:9", lang: "ar", look: "illustrated",
    backdrops: [{ id: "board", draw: { kind: "classroom" } }, { id: "city", draw: { kind: "city" } }],
    lines: [
      { say: "ما معنى التخصيب؟ اليورانيوم الطبيعي فيه القليل فقط", shots: [{ type: "scene", src: "draw:board", lesson: true }], board: [{ text: "ما معنى التخصيب؟", kind: "title" }, { text: "٠٫٧٪ يورانيوم طبيعي", kind: "num", at: "الطبيعي" }] },
      { say: "والمحطات تحتاج ثلاثة إلى خمسة بالمئة والسلاح تسعين", board: [{ text: "٣–٥٪ محطات الكهرباء", kind: "num", at: "والمحطات" }, { text: "٩٠٪ القنبلة", kind: "box", at: "والسلاح" }] },
      ...(extra ? [{ say: "هذه هي الدرجات التي تراها على السبورة الآن كلها واضحة أمامك" }, { say: "وكل درجة منها تحتاج سنوات من العمل والمال والعلماء" }] : []),
      { say: "في صباح شتوي انفجرت دراجة نارية في طهران", chapter: "رجال المشروع", shots: [{ type: "scene", src: "draw:city" }] },
    ],
  });
  it("asks for one more sentence when the board is still up as the next chapter begins", () => {
    expect(scriptProblems(lessonThenChapter(false), 20, "story").some(p => p.includes("board is still being written"))).toBe(true);
    expect(scriptProblems(lessonThenChapter(true), 30, "story").some(p => p.includes("board is still being written"))).toBe(false);
  });
  it("keeps the chapter's ink page turn when the board holds its first shot away", () => {
    const s = lessonThenChapter(false);
    s.lines.push({ say: "ثم جاء الدور على عالم آخر", shots: [{ type: "scene", src: "draw:city", frame: { x: 0.3, y: 0.5, zoom: 1.4 } }], texts: [] } as never);
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    const after = plan.shots[plan.shots.findIndex(x => x.lesson) + 1];
    expect(after.transition).toBe("ink");
  });
  it("lets the red pen finish before the paper leaves", () => {
    const s = cinemaScriptSchema.parse({ title: "d", format: "16:9", lang: "ar", lines: [
      { say: "قالت التقارير إن العملية كانت مشتركة بين البلدين", shots: [{ type: "document", lines: ["عملية مشتركة"], mark: 0, markAt: "البلدين" }] },
      { say: "وبعدها تغير كل شيء", shots: [{ type: "dark" }] },
    ] });
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    expect(plan.shots[0].markAt as number).toBeLessThanOrEqual((plan.shots[0].end as number) - 1.5 + 1e-6);
  });
  it("after a lesson, a lost photo's time goes to the next shot, not to the board", () => {
    const plan = { shots: [{ type: "scene", lesson: true, start: 0, end: 30 }, { type: "photo", start: 30, end: 33, dropped: true, transition: "ink" }, { type: "scene", start: 33, end: 36 }] as Record<string, unknown>[] };
    dropShots(plan);
    expect(plan.shots.map(s => [s.start, s.end, s.transition ?? ""])).toEqual([[0, 30, ""], [30, 36, "ink"]]);
  });
});

import { filmEncoder } from "./cinema/recorder";
describe("roomy boards and upload-size films", () => {
  it("moves a long lesson on to a fresh board, the question carried over and the numbering going on", () => {
    const s = cinemaScriptSchema.parse({
      title: "b", format: "16:9", lang: "ar", look: "illustrated",
      backdrops: [{ id: "board", draw: { kind: "classroom" } }, { id: "city", draw: { kind: "city" } }],
      lines: [
        { say: "ما معنى التخصيب؟ الطبيعي فيه القليل فقط", shots: [{ type: "scene", src: "draw:board", lesson: true }], board: [{ text: "ما معنى التخصيب؟", kind: "title" }, { text: "الطبيعي أقل من واحد", kind: "num", at: "الطبيعي" }] },
        { say: "المحطات تحتاج خمسة والبحث يحتاج عشرين", board: [{ text: "المحطات خمسة", kind: "num", at: "المحطات" }, { text: "البحث عشرون", kind: "num", at: "والبحث" }] },
        { say: "والقنبلة تحتاج تسعين وإيران عند ستين", board: [{ text: "القنبلة تسعون", kind: "box", at: "والقنبلة" }, { text: "إيران ستون", kind: "num", at: "وإيران" }] },
        { say: "هذه هي الدرجات كلها على السبورة أمامك الآن" },
        { say: "ثم ننتقل إلى المدينة", shots: [{ type: "scene", src: "draw:city" }] },
      ],
    });
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    const boards = plan.shots.filter(x => x.lesson) as { start: number; end: number; board: { text: string; kind: string; at: number }[]; numFrom?: number }[];
    expect(boards).toHaveLength(2);
    expect(boards[0].board).toHaveLength(5);
    expect(boards[1].board.map(b => b.text)).toEqual(["ما معنى التخصيب؟", "إيران ستون"]);
    expect(boards[1].numFrom).toBe(3);
    expect(boards[1].start).toBeCloseTo(boards[0].end, 6);
    for (const b of boards[1].board) expect(b.at).toBeGreaterThanOrEqual(boards[1].start);
  });
  it("writes films at upload size, with the graphics chip when there is one", async () => {
    const args = await filmEncoder();
    expect(args).toContain("-c:v");
    expect(["h264_qsv", "libx264"]).toContain(args[args.indexOf("-c:v") + 1]);
    expect(args.join(" ")).toMatch(/-maxrate \d+k/);
  });
});
describe("the channel's board: opening, closing and a person's card", () => {
  const base = {
    title: "c", format: "16:9", lang: "ar", look: "illustrated",
    backdrops: [{ id: "board", draw: { kind: "classroom" } }, { id: "city", draw: { kind: "city" } }],
  };
  it("opens on the channel's name at the board, the voice after it, and closes on the board with the next episode", () => {
    const s = cinemaScriptSchema.parse({
      ...base, intro: { name: "عمق", tagline: "القصة من جذورها" }, outro: { name: "عمق", next: "محور المقاومة" }, chapterFrom: 26,
      lines: [
        { say: "في الثامن من أكتوبر فتح حزب الله جبهة", chapter: "جبهات الإسناد", shots: [{ type: "scene", src: "draw:city" }] },
        { say: "اشترك في القناة وانتظر الحلقة المقبلة", shots: [{ type: "flag", country: "IR" }] },
      ],
    });
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    const first = plan.shots[0] as { intro?: boolean; start: number; end: number; board: { text: string; kind: string }[] };
    expect(first.intro).toBe(true);
    expect(first.board.map(b => b.text)).toEqual(["عمق", "القصة من جذورها"]);
    expect(first.board[0].kind).toBe("logo");
    expect(plan.lineStarts[0]).toBeGreaterThanOrEqual(7.5);
    expect(plan.shots[1].transition).toBe("ink");
    // The closing replaces the last line's picture (no long flag at the end) and the film runs until it is read.
    const last = plan.shots[plan.shots.length - 1] as { lesson?: boolean; type: string; board: { text: string; at: number; dur: number }[] };
    expect(last.lesson).toBe(true);
    expect(plan.shots.some(x => x.type === "flag")).toBe(false);
    expect(last.board.map(b => b.text)).toEqual(["عمق", "الحلقة القادمة", "محور المقاومة", "اشترك ليصلك الجديد"]);
    const written = Math.max(...last.board.map(b => b.at + b.dur));
    expect(plan.duration).toBeGreaterThan(written + 2);
    expect(plan.texts.find(t => t.style === "kicker")?.text).toBe("26 — جبهات الإسناد");
  });
  it("pins a person's photograph on the board and keeps the chalk to its left", () => {
    const s = cinemaScriptSchema.parse({
      ...base,
      lines: [
        { say: "يحيى السنوار ولد في خان يونس", shots: [{ type: "scene", src: "draw:board", lesson: true, photos: [{ wiki: "Yahya Sinwar", caption: "يحيى السنوار", at: "يحيى" }] }], board: [{ text: "يحيى السنوار", kind: "title" }, { text: "ولد عام 1962 في خان يونس", kind: "line", at: "ولد" }] },
        { say: "ثم نعود إلى المدينة", shots: [{ type: "scene", src: "draw:city" }] },
      ],
    });
    expect(scriptProblems(s, 10, "story").filter(p => /lesson shot/.test(p))).toEqual([]);
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    const card = plan.shots.find(x => x.lesson) as { photos: { style: string; pin: boolean; x: number }[] };
    expect(card.photos).toHaveLength(1);
    expect(card.photos[0]).toMatchObject({ style: "pinned", pin: true });
    expect(card.photos[0].x).toBeGreaterThan(0.7);
    expect(plan.cues.some(c => c.name === "hit")).toBe(true);
  });
});
describe("a lesson always writes on the studio's board", () => {
  it("puts a lesson painted elsewhere back in the studio's classroom", () => {
    const s = cinemaScriptSchema.parse({
      title: "r", format: "16:9", lang: "ar", look: "illustrated",
      backdrops: [{ id: "classroom-return", draw: { kind: "custom", time: "day", prompt: "A classroom with a blackboard on the left wall, desks, a window" } }],
      lines: [{ say: "لنعد إلى اللوحة الأولى", shots: [{ type: "scene", src: "draw:classroom-return", lesson: true }], board: [{ text: "حرب واحدة", kind: "title" }] }],
    });
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    expect((plan.shots[0].draw as { kind: string }).kind).toBe("classroom");
  });
});
describe("the investigation board", () => {
  it("pins photos one by one, ties them with string, adds pins from later lines and holds until the last is seen", () => {
    const s = cinemaScriptSchema.parse({
      title: "e", format: "16:9", lang: "ar", look: "illustrated",
      backdrops: [{ id: "city", draw: { kind: "city" } }],
      lines: [
        { say: "في الثالث عشر من يونيو استشهد رئيس الأركان محمد باقري", shots: [{ type: "scene", evidence: { title: "شهداء 13 يونيو", pins: [{ caption: "13 يونيو 2025" }, { wiki: "Mohammad Bagheri (commander)", caption: "محمد باقري", note: "رئيس الأركان", at: "محمد" }] } }] },
        { say: "وحسين سلامي قائد الحرس وأمير علي حاجي زاده", pins: [{ wiki: "Hossein Salami", caption: "حسين سلامي", at: "وحسين" }, { wiki: "Amir Ali Hajizadeh", caption: "حاجي زاده", at: "وأمير" }] },
        { say: "ثم نعود إلى المدينة", shots: [{ type: "scene", src: "draw:city" }] },
      ],
    });
    expect(scriptProblems(s, 10, "story").filter(p => /src|pin/.test(p))).toEqual([]);
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    const ev = plan.shots.find(x => x.evidence) as { pins: { caption: string; at: number }[]; links: number[][]; photos: { pin: number }[]; end: number; draw?: unknown };
    expect(ev.pins.map(p => p.caption)).toEqual(["13 يونيو 2025", "محمد باقري", "حسين سلامي", "حاجي زاده"]);
    expect(ev.links).toEqual([[0, 1], [0, 2], [0, 3]]);
    expect(ev.photos.map(p => p.pin)).toEqual([1, 2, 3]);
    expect(ev.draw).toBeUndefined();
    expect(ev.end).toBeGreaterThan(ev.pins[3].at + 2);
    const need = plan.needs.find(n => (n as { photos?: unknown[] }).photos?.length === 3);
    expect(need).toBeTruthy();
  });
});

describe("the two boards", () => {
  const duoScript = () => cinemaScriptSchema.parse({
    title: "d", format: "16:9", lang: "ar", look: "illustrated",
    backdrops: [{ id: "city", draw: { kind: "city" } }],
    lines: [
      { say: "من هو يحيى السنوار؟ لنضع ما نعرفه على السبورتين", shots: [{ type: "scene", lesson: true, evidence: { title: "ملف السنوار", pins: [{ caption: "يحيى السنوار", wiki: "Yahya Sinwar", at: "يحيى" }] } }], board: [{ text: "يحيى السنوار", kind: "title", at: "هو" }] },
      { say: "ولد في خان يونس عام اثنين وستين، في مخيم للاجئين", board: [{ text: "1962 خان يونس", kind: "num", at: "ولد" }] },
      { say: "ومن حوله رجال: محمد الضيف قائد القسام، وإسماعيل هنية", pins: [{ caption: "محمد الضيف", note: "قائد القسام", at: "محمد" }, { caption: "إسماعيل هنية", at: "وإسماعيل" }] },
      { say: "وبعد أن ذكرنا الرجال نعود إلى السبورة: سجن أكثر من عشرين سنة", board: [{ text: "22 سنة في السجن", kind: "num", at: "سجن" }] },
      { say: "ثم خرج في صفقة وفاء الأحرار، وصار قائدا في غزة", pins: [{ caption: "وفاء الأحرار 2011", at: "صفقة" }] },
      { say: "وهنا تبدأ قصة أخرى في المدينة", shots: [{ type: "scene", src: "draw:city" }] },
    ],
  });

  it("puts the slate and the wall on one shot, the host walking between them on time", () => {
    const s = duoScript();
    expect(scriptProblems(s, 10, "story").filter(p => /two boards|need a lesson|pins" need|src/.test(p))).toEqual([]);
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    const duo = plan.shots.find(x => x.duo) as { lesson: boolean; evidence: boolean; start: number; end: number; board: { text: string; at: number; dur: number }[]; pins: { caption: string; at: number }[]; host: DuoHostSpot[]; draw: { kind: string } };
    expect(duo.lesson && duo.evidence).toBe(true);
    expect(duo.draw.kind).toBe("classroom");
    expect(duo.board.map(b => b.text)).toEqual(["يحيى السنوار", "1962 خان يونس", "22 سنة في السجن"]);
    expect(duo.pins.map(p => p.caption)).toEqual(["يحيى السنوار", "محمد الضيف", "إسماعيل هنية", "وفاء الأحرار 2011"]);
    // Places in time order, never overlapping; each chalk line is written while he is at the slate.
    const host = duo.host;
    for (let k = 1; k < host.length; k++) expect(host[k].from).toBeGreaterThanOrEqual(host[k - 1].to - 1e-6);
    for (const [i, b] of duo.board.entries()) {
      const spot = host.find(h => h.at === "chalk" && h.item === i)!;
      expect(spot.from).toBeCloseTo(b.at, 3);
      expect(spot.to).toBeCloseTo(b.at + b.dur, 3);
    }
    // Every new pin is pointed at, at the wall, once it is up.
    for (let n = 1; n < duo.pins.length; n++) {
      const spot = host.find(h => h.at === "pins" && h.pin === n)!;
      expect(spot).toBeTruthy();
      expect(spot.to).toBeGreaterThan(Math.max(spot.from, duo.pins[n].at - 1e-6));
    }
    // Crossing from the wall to the slate leaves him time to walk.
    for (let k = 1; k < host.length; k++) if (host[k].at === "chalk" && host[k - 1].at === "pins") expect(host[k].from - host[k - 1].to).toBeGreaterThanOrEqual(DUO_WALK - 1e-6);
    // The board waits for its last line or pin to be read.
    const lastEnd = Math.max(...duo.board.map(b => b.at + b.dur), ...duo.pins.map(p => p.at + 0.9));
    expect(duo.end).toBeGreaterThan(lastEnd + 1.5);
    // The chalk and the pins have their sounds, also when a finished plan's cues are rebuilt.
    const chalk = plan.cues.filter(c => c.name === "chalk").length, hits = plan.cues.filter(c => c.name === "hit").length;
    expect(chalk).toBeGreaterThanOrEqual(3);
    expect(hits).toBeGreaterThanOrEqual(4);
    const again = cuesOfPlan(plan);
    expect(again.filter(c => c.name === "chalk").length).toBe(chalk);
  });

  it("leaves lessons and investigation boards of older scripts as they were", () => {
    const s = cinemaScriptSchema.parse({
      title: "o", format: "16:9", lang: "ar", look: "illustrated",
      backdrops: [{ id: "board", draw: { kind: "classroom" } }],
      lines: [
        { say: "ما معنى التخصيب؟ لنشرحه على السبورة.", shots: [{ type: "scene", src: "draw:board", lesson: true }], board: [{ text: "تخصيب اليورانيوم", kind: "title", at: "التخصيب؟" }] },
        { say: "ثم ننظر إلى الأسماء", shots: [{ type: "scene", evidence: { pins: [{ caption: "نطنز" }, { caption: "فوردو", at: "الأسماء" }] } }] },
      ],
    });
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    expect(plan.shots.some(x => x.duo || x.host || x.dir)).toBe(false);
  });

  it("tells pins without a wall", () => {
    const s = cinemaScriptSchema.parse({
      title: "p", format: "16:9", lang: "ar", look: "illustrated",
      backdrops: [{ id: "city", draw: { kind: "city" } }],
      lines: [{ say: "في المدينة رجل اسمه محمد", shots: [{ type: "scene", src: "draw:city" }], pins: [{ caption: "محمد", at: "محمد" }] }],
    });
    expect(scriptProblems(s, 10, "story").some(p => p.includes('"pins" need the investigation board'))).toBe(true);
  });
});

describe("boards in Latin letters read left to right", () => {
  it("detects the direction of a board from its words", () => {
    expect(boardDirection(["Who was Pablo Escobar?", "Born 1949, Rionegro"])).toBe("ltr");
    expect(boardDirection(["يحيى السنوار", "1962"])).toBe("rtl");
    expect(boardDirection(["Case 1987", "ملف"])).toBe("rtl");
    expect(boardDirection(["1962", ""])).toBe("rtl");
    expect(boardDirection(["Économie", "€"])).toBe("ltr");
  });

  it("an English card pins the photo on the left of the slate; an Arabic one stays on the right", () => {
    const card = (lang: "en" | "ar", name: string, line: string) => cinemaScriptSchema.parse({
      title: "c", format: "16:9", lang, look: "illustrated",
      backdrops: [{ id: "board", draw: { kind: "classroom" } }],
      lines: [{ say: `${name} ${line}`, shots: [{ type: "scene", src: "draw:board", lesson: true, photos: [{ wiki: "Some Person", caption: name, at: name.split(" ")[0] }] }], board: [{ text: name, kind: "title" }, { text: line, kind: "line", at: line.split(" ")[0] }] }],
    });
    const en = compileCinema(card("en", "Jane Doe", "born in 1950 in Leeds"), [estimateTiming("Jane Doe born in 1950 in Leeds")]);
    const ar = compileCinema(card("ar", "يحيى السنوار", "ولد عام 1962 في خان يونس"), [estimateTiming("يحيى السنوار ولد عام 1962 في خان يونس")]);
    const e = en.shots.find(x => x.lesson) as { dir?: string; photos: { x: number }[] };
    const a = ar.shots.find(x => x.lesson) as { dir?: string; photos: { x: number }[] };
    expect(e.dir).toBe("ltr");
    expect(e.photos[0].x).toBeCloseTo(0.23, 3);
    expect(a.dir).toBeUndefined();
    expect(a.photos[0].x).toBeCloseTo(0.77, 3);
  });
});
