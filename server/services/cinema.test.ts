import { describe, expect, it } from "vitest";
import { cinemaScriptSchema, compileCinema, estimateTiming, findWord, wordKey } from "../../shared/cinema";
import { CINEMA_BRIEF, scriptProblems } from "./cinema/director";

const example = () => {
  const raw = CINEMA_BRIEF.slice(CINEMA_BRIEF.indexOf("EXAMPLE"));
  return cinemaScriptSchema.parse(JSON.parse(raw.slice(raw.indexOf("{"))));
};

describe("cinema scripts", () => {
  it("finds cue words with or without diacritics and prefixes", () => {
    const words = "ومنذ ذلك اليوم، قرّرَ العالمُ معاقبةَ إيران.".split(" ");
    expect(findWord(words, "العالم")).toBe(4);
    expect(findWord(words, "معاقبةَ")).toBe(5);
    expect(findWord(words, "إيران")).toBe(6);
    expect(findWord(words, "واشنطن")).toBe(-1);
    expect(wordKey("مُحاصَرة.")).toBe("محاصره");
  });

  it("the brief's own example is a valid script with every cue in its line", () => {
    const s = example();
    expect(s.lines).toHaveLength(6);
    expect(scriptProblems(s, 30).filter(p => /not a word/.test(p))).toEqual([]);
  });

  it("times shots back to back and texts on the words, from the voice", () => {
    const s = example();
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    expect(plan.w).toBe(1080);
    expect(plan.shots[0].start).toBe(0);
    for (let i = 1; i < plan.shots.length; i++) expect(plan.shots[i].start).toBe(plan.shots[i - 1].end);
    expect(plan.shots.at(-1)!.end).toBe(plan.duration);
    // The portrait starts on "سقطَ", after the globe dive, and shatters later on "عرشٌ".
    const photo = plan.shots.find(x => x.type === "photo" && x.shatterAt != null)!;
    expect(photo.start as number).toBeGreaterThan(1);
    expect(photo.shatterAt as number).toBeGreaterThan(photo.start as number);
    // Pictures and countries are left for the server to resolve.
    expect(plan.needs.some(n => n.wiki === "Mohammad Reza Pahlavi" && n.cutout)).toBe(true);
    expect(plan.needs.some(n => n.country === "IR")).toBe(true);
    // Stamps land on their words in order; the counter counts to 40.
    const stamps = plan.texts.filter(x => x.style === "stamp").map(x => x.at as number);
    expect([...stamps].sort((a, b) => a - b)).toEqual(stamps);
    expect(plan.texts.find(x => x.style === "counter" && x.to === 40)).toBeTruthy();
    expect(plan.cues.some(c => c.name === "impact")).toBe(true);
  });

  it("flags scripts that are too short or monotonous", () => {
    const s = cinemaScriptSchema.parse({ title: "x", lines: [{ say: "جملة قصيرة جدا", shots: [{ type: "dark" }], texts: [{ text: "قصيرة", at: "غير موجودة" }] }] });
    const p = scriptProblems(s, 30);
    expect(p.some(x => /needs about/.test(x))).toBe(true);
    expect(p.some(x => /not a word/.test(x))).toBe(true);
  });

  it("bars grow on the words that name them, lines finish on their word, chapters over a chart get no card", () => {
    const script = cinemaScriptSchema.parse({ title: "Money", lang: "en", format: "16:9", lines: [
      { say: "Switzerland earns more per person than almost anyone.", shots: [{ type: "globe", country: "CH", dive: true }] },
      { say: "Switzerland leads, America follows, Germany trails far behind.", chapter: "The numbers", shots: [{ type: "bars", title: "GDP per person", prefix: "$", bars: [{ label: "Switzerland", value: 99995, at: "Switzerland", country: "CH" }, { label: "United States", value: 85373, at: "America" }, { label: "Germany", value: 54990, at: "Germany" }] }] },
      { say: "And the franc kept rising for twenty years.", shots: [{ type: "line", points: [{ x: "2000", y: 1.69 }, { x: "2024", y: 0.88 }], endAt: "years" }] },
    ] });
    const timings = script.lines.map(l => estimateTiming(l.say));
    const plan = compileCinema(script, timings);
    const bars = plan.shots.find(s => s.type === "bars")!.bars as { at: number }[];
    expect(bars[0].at).toBeCloseTo(plan.lineStarts[1] + timings[1].words[0].s, 3);
    expect(bars[1].at).toBeGreaterThan(bars[0].at);
    expect(bars[2].at).toBeGreaterThan(bars[1].at);
    const line = plan.shots.find(s => s.type === "line")!;
    expect(line.endAt as number).toBeCloseTo(plan.lineStarts[2] + timings[2].words[7].s, 3);
    // the chapter opens on a chart, so no card over it (it would collide with the chart title)
    expect(plan.texts.some(t => String(t.text).includes("The numbers") && t.style === "kicker")).toBe(false);
    expect(plan.needs.some(n => n.barCountries?.[0] === "CH")).toBe(true);
  });

  it("bars cued at the very end of a shot are pulled earlier so they can be read", () => {
    const script = cinemaScriptSchema.parse({ title: "t", lang: "en", format: "9:16", lines: [
      { say: "Fourteen million watches, still six times smaller than pharma.", shots: [{ type: "bars", bars: [{ label: "Pharma", value: 152, at: "pharma" }, { label: "Watches", value: 25.6, at: "watches" }] }] },
      { say: "Next line with a flag.", shots: [{ type: "flag", country: "CH" }] },
    ] });
    const plan = compileCinema(script, script.lines.map(l => estimateTiming(l.say)));
    const bars = plan.shots.find(s => s.type === "bars")!;
    const at = (bars.bars as { at: number }[]).map(b => b.at);
    expect(at[0]).toBeLessThan((bars.end as number) - 1.3);
    expect(at[1]).toBeGreaterThan(at[0]);
    expect(at[1]).toBeLessThanOrEqual((bars.end as number) - 1.3 + 1e-6);
  });
});


describe("compiling leaves the script as written", () => {
  it("does not add a later line's pin strings to the script's own investigation board", async () => {
    const { cinemaScriptSchema: schema, compileCinema: compile, estimateTiming: est } = await import("../../shared/cinema");
    const script = schema.parse({
      title: "t", lang: "ar", format: "16:9", look: "illustrated",
      lines: [
        { say: "لوحة التحقيق الأولى هنا", shots: [{ type: "scene", src: "board", evidence: { title: "الشبكة", pins: [{ caption: "أ" }, { caption: "ب" }], links: [[0, 1]] } }] },
        { say: "ثم يظهر اسم جديد على اللوحة", shots: [], pins: [{ caption: "ج" }] },
      ],
    });
    const before = JSON.stringify(script);
    const plan = compile(script, script.lines.map(l => est(l.say)));
    expect(JSON.stringify(script)).toBe(before);
    const board = plan.shots.find(s => s.evidence) as { links: number[][] } | undefined;
    expect(board?.links.length).toBe(2);
  });
});

describe("scripts saved before the compile stopped mutating them", () => {
  it("still read: strings that point past the board's own pins are dropped", async () => {
    const { cinemaScriptSchema: schema } = await import("../../shared/cinema");
    const links = [[0, 1], ...Array.from({ length: 20 }, (_, n) => [0, n + 2])];
    const s = schema.parse({ title: "t", lang: "ar", format: "16:9", lines: [{ say: "لوحة", shots: [{ type: "scene", src: "board", evidence: { pins: [{ caption: "أ" }, { caption: "ب" }], links } }] }] });
    expect(s.lines[0].shots[0].evidence?.links).toEqual([[0, 1]]);
  });
});
