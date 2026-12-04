import { describe, expect, it } from "vitest";
import { cinemaScriptSchema, compileCinema, estimateTiming } from "../../shared/cinema";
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
