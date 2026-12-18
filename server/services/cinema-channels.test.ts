import { describe, expect, it } from "vitest";
import { CINEMA_CHANNELS, channelBySlug, channelOfSeries, nextShortSlots, shortDescription } from "../../shared/cinema-channels";
import { BOARD_SERIES, CHANNEL_BRAND, CHANNEL_GRADE, CINEMA_SERIES, CINEMA_SERIES_INFO, ILLUSTRATED_SERIES, PHOTO_BOARD_SERIES, SERIES_RULES } from "../../shared/cinema-series";
import { scriptProblems } from "./cinema/director";
import { DIRECTOR_SFX, cinemaScriptSchema, compileCinema, cuesOfPlan, estimateTiming } from "../../shared/cinema";
import { SFX_NAMES } from "../worker/sound/sfx";

describe("story channels", () => {
  it("every series with a board brand has one channel, and «عمق» is live with its YouTube channel", () => {
    for (const s of CINEMA_SERIES) if (CHANNEL_BRAND[s]) expect(channelOfSeries(s)?.series).toBe(s);
    const omq = channelBySlug("omq")!;
    expect(omq.status).toBe("live");
    expect(omq.platforms.youtube?.handle).toBe("@omqarabic");
    expect(omq.platforms.youtube?.channelId).toBe("UCwujWXpIetZ076vx1ZmeJRA");
    expect(new Set(CINEMA_CHANNELS.map(c => c.slug)).size).toBe(CINEMA_CHANNELS.length);
  });

  it("the board channels are illustrated, three carry the photo dossier and two are boards only", () => {
    for (const s of BOARD_SERIES) {
      expect(ILLUSTRATED_SERIES).toContain(s);
      expect(SERIES_RULES[s]).toContain("THE TWO BOARDS");
      expect(CINEMA_SERIES_INFO[s].seconds).toBe(1200);
    }
    for (const s of PHOTO_BOARD_SERIES) expect(SERIES_RULES[s]).toContain("PHOTO DOSSIER");
    for (const s of ["mind", "mystery", "codworld"] as const) expect(SERIES_RULES[s]).toContain("BOARDS ONLY");
    expect(channelOfSeries("crime")?.language).toBe("en");
    expect(channelOfSeries("codworld")?.language).toBe("ar");
  });

  it("spreads a batch of shorts over the day's slots, after now, skipping taken ones", () => {
    const omq = channelBySlug("omq")!;
    // 14:30 in Casablanca (UTC+0 in December): the next slots are 16:00 and 19:00, then tomorrow 13:00.
    const slots = nextShortSlots(omq, 4, new Date("2026-12-13T14:30:00Z"), ["2026-12-13T19:00"]);
    expect(slots).toEqual(["2026-12-13T16:00", "2026-12-14T13:00", "2026-12-14T16:00", "2026-12-14T19:00"]);
  });

  it("builds a short's description from its text and the channel's tail", () => {
    const d = shortDescription(channelBySlug("omq")!, "نص الشورت.", { title: "هيهات منّا الذلّة", url: "https://youtu.be/x" });
    expect(d).toBe("نص الشورت. القصة الكاملة في حلقة «هيهات منّا الذلّة»: https://youtu.be/x #إيران #عمق #تاريخ #shorts");
  });
});

describe("board shows in the director's checks", () => {
  const base = { title: "Case", format: "16:9", lang: "en", look: "illustrated", backdrops: [{ id: "classroom", draw: { kind: "classroom", time: "night" } }] };
  it("accepts lines told at the boards without asking for 2–3 scene shots", () => {
    const script = cinemaScriptSchema.parse({
      ...base,
      lines: [
        { say: "On a cold night in 1971, a man in a dark suit bought a ticket to Seattle.", shots: [{ type: "scene", evidence: { title: "D. B. Cooper", pins: [{ caption: "Flight 305" }, { caption: "The ticket", note: "Nov 24, 1971", at: "ticket" }] } }] },
        { say: "He paid in cash, ordered a bourbon and lit a cigarette in seat eighteen C.", pins: [{ caption: "Seat 18C", at: "seat" }] },
        { say: "Then he handed a note to the flight attendant, and everything changed for the crew.", shots: [{ type: "scene", src: "draw:classroom", lesson: true }], board: [{ text: "What the note said", kind: "title", at: "note" }] },
      ],
    });
    const problems = scriptProblems(script, 20, "crime");
    expect(problems.filter(p => /scene shots|pictures for about|places and/.test(p))).toEqual([]);
  });

  it("flags a long stretch with nothing new on screen", () => {
    const say = "This sentence keeps the same picture on the screen for a long while without change.";
    const script = cinemaScriptSchema.parse({
      ...base,
      lines: [
        { say, shots: [{ type: "scene", src: "draw:classroom", lesson: true }], board: [{ text: "Title", kind: "title", at: "sentence" }] },
        { say }, { say }, { say },
      ],
    });
    expect(scriptProblems(script, 30, "crime").some(p => /nothing new on screen/.test(p))).toBe(true);
  });
});

describe("the director's craft", () => {
  const base = { title: "Case", format: "16:9", lang: "en", look: "illustrated", backdrops: [{ id: "classroom", draw: { kind: "classroom", time: "night" } }] };
  const script = () => cinemaScriptSchema.parse({
    ...base,
    lines: [
      { say: "He walked down the aisle to the back of the plane.", shots: [{ type: "scene", evidence: { title: "Flight 305", pins: [{ caption: "Flight 305" }] } }], sfx: [{ name: "footsteps", at: "walked", dur: 2.5 }] },
      { say: "The note in her hand read: I have a bomb.", pins: [{ caption: "The note", at: "note" }], sfx: [{ name: "paper", at: "note" }] },
      { say: "And the name on his ticket was Dan Cooper.", pause: 1, reveal: true },
    ],
  });

  it("is part of every long series' rules", () => {
    for (const s of [...BOARD_SERIES, "story", "logic"] as const) expect(SERIES_RULES[s]).toContain("DIRECTOR'S CRAFT");
    expect(CHANNEL_GRADE.crime).toBe("cold");
  });

  it("times the director's sounds on their words, sinks the music under a reveal, and keeps both in a finished plan", () => {
    const s = script();
    const timings = s.lines.map(l => estimateTiming(l.say));
    const plan = compileCinema(s, timings);
    const steps = plan.cues.find(c => c.name === "footsteps")!;
    expect(steps.t).toBeCloseTo(plan.lineStarts[0] + timings[0].words[1].s, 2);
    expect(steps.dur).toBe(2.5);
    const paper = plan.cues.find(c => c.name === "paper")!;
    expect(paper.t).toBeCloseTo(plan.lineStarts[1] + timings[1].words[1].s, 2);
    const hush = plan.cues.find(c => c.name === "hush")!;
    expect(hush.t).toBeCloseTo(plan.lineStarts[2], 2);
    expect(hush.dur!).toBeGreaterThan(1);
    // A plan whose voice timings were not kept rebuilds the same sounds.
    const again = cuesOfPlan(plan);
    for (const name of ["footsteps", "paper", "hush"]) expect(again.filter(c => c.name === name).length).toBe(plan.cues.filter(c => c.name === name).length);
    // Every sound the director may place is one the soundtrack can make.
    for (const n of DIRECTOR_SFX) expect(SFX_NAMES).toContain(n);
  });

  it("flags a sound on a word the line does not say, a sound on a reveal, and too many reveals", () => {
    const s = script();
    s.lines[1].sfx = [{ name: "paper", at: "letter" }];
    s.lines[2].sfx = [{ name: "impact", at: "Cooper." }];
    const problems = scriptProblems(s, 20, "crime");
    expect(problems.some(p => /sfx at "letter"/.test(p))).toBe(true);
    expect(problems.some(p => /reveal line has no "sfx"/.test(p))).toBe(true);
    s.lines.forEach(l => { l.reveal = true; l.sfx = undefined; });
    expect(scriptProblems(s, 20, "crime").some(p => /reveals/.test(p))).toBe(true);
  });
});

describe("the crime set", () => {
  it("lays the desk's papers down with a paper sound, and gives the wall the larger part of the two boards", () => {
    const s = cinemaScriptSchema.parse({
      title: "Case", format: "16:9", lang: "en", look: "illustrated", wall: "evidence",
      backdrops: [{ id: "classroom", draw: { kind: "classroom", time: "night" } }],
      lines: [
        { say: "The police report ran to four pages, typed that same night.", shots: [{ type: "scene", desk: true, evidence: { title: "Police report", pins: [{ caption: "Report" }, { caption: "Page two", at: "four" }] } }] },
        { say: "And the last page named a witness.", pins: [{ caption: "Witness", at: "witness." }] },
        { say: "Here is how the theories stand.", shots: [{ type: "scene", lesson: true, evidence: { title: "Theories", pins: [{ caption: "Case" }] } }], board: [{ text: "Theories", kind: "title", at: "theories" }] },
      ],
    });
    const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
    const desk = plan.shots.find(x => x.desk)!;
    expect(desk.evidence).toBe(true);
    expect((desk.pins as unknown[]).length).toBe(3);
    expect(plan.cues.filter(c => c.name === "paper").length).toBe(3);
    expect(cuesOfPlan(plan).filter(c => c.name === "paper").length).toBe(3);
    expect(plan.shots.find(x => x.duo)!.wide).toBe(true);
  });
});

describe("the narrator a film was really spoken in", () => {
  it("Kokoro gets time for a 20-minute episode, and a film that fell back to Edge is corrected in Edge", async () => {
    const { kokoroTimeoutMs, voiceOfJob, edgeVoiceFor } = await import("./cinema");
    // 255 lines at ~20 s each with two films voicing at once is about 85 minutes: the old flat hour was too short.
    expect(kokoroTimeoutMs(255)).toBeGreaterThan(255 * 20 * 1000 * 1.5);
    expect(edgeVoiceFor("en")).toBe("en-US-AndrewNeural");
    expect(edgeVoiceFor("ar")).toBe("ar-SA-HamedNeural");
    const fellBack = { script: { voice: "kokoro:am_michael", lang: "en" }, log: ["04:37:16 ✓ الصوت جاهز (kokoro:am_michael) — Kokoro لم يعمل (kokoro_tts.py: timeout) فاستُعمل صوت Edge"] };
    expect(voiceOfJob(fellBack)).toBe("en-US-AndrewNeural");
    expect(voiceOfJob({ script: { voice: "kokoro:am_michael", lang: "en" }, log: ["✓ الصوت جاهز محليًا (Kokoro am_michael)"] })).toBe("kokoro:am_michael");
    expect(voiceOfJob({ script: { voice: "ar-SA-HamedNeural", lang: "ar" }, log: [] })).toBe("ar-SA-HamedNeural");
  });
});

describe("corrections wait their turn on a small disk", () => {
  it("one heavy correction at a time; a lock left by a dead process is taken over", async () => {
    const { heavyTurn, freeBytes, waitForDisk } = await import("./cinema/disk-gate");
    const { outputDir } = await import("../output");
    const { mkdir, writeFile, readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    await mkdir(join(outputDir(), "cinema"), { recursive: true });
    expect(await freeBytes(outputDir())).toBeGreaterThan(0);
    await expect(waitForDisk(outputDir(), 0.001, "test")).resolves.toBeGreaterThan(0);
    // A lock from a process that no longer exists does not block.
    await writeFile(join(outputDir(), "cinema", ".heavy.lock"), JSON.stringify({ what: "old", pid: 999999, at: Date.now() }));
    const release = await heavyTurn("test");
    expect(JSON.parse(await readFile(join(outputDir(), "cinema", ".heavy.lock"), "utf8")).pid).toBe(process.pid);
    await release();
  });
});

describe('"until":"end" in a long film', () => {
  it("ends with its line in an episode, and still holds to the end in a reel", () => {
    const line = (say: string, texts: unknown[] = []) => ({ say, shots: [{ type: "photo", query: "old harbour" }], texts });
    const stuck = [{ text: "Tamám Shud", style: "kinetic", at: "Tamám", until: "end", pos: "lower", size: "l" }];
    const long = cinemaScriptSchema.parse({ title: "Long", format: "16:9", lang: "en", lines: Array.from({ length: 50 }, (_, i) => line(i === 10 ? "The words on it: Tamám Shud, it is ended." : `Line number ${i} of a long episode with several words in it.`, i === 10 ? stuck : [])) });
    const lp = compileCinema(long, long.lines.map(l => estimateTiming(l.say)));
    expect(lp.duration).toBeGreaterThan(120);
    const t = lp.texts.find(x => x.text === "Tamám Shud")!;
    expect(t.until).toBeCloseTo(lp.lineStarts[11] - 0.15, 2);
    const reel = cinemaScriptSchema.parse({ title: "Reel", format: "9:16", lang: "en", lines: [line("The words on it: Tamám Shud.", stuck), line("Nobody knows who he was."), line("The full case is on Case Board.")] });
    const rp = compileCinema(reel, reel.lines.map(l => estimateTiming(l.say)));
    expect(rp.texts.find(x => x.text === "Tamám Shud")!.until).toBeCloseTo(rp.duration - 0.25, 2);
  });
});

describe("subtitles of a narration spoken by Edge", () => {
  it("show the written words, with their punctuation, when the spoken words line up", async () => {
    const { sayWordsOnto } = await import("./cinema");
    const spoken = ["Oslo", "and", "Tronhame", "were", "on", "her", "route", "too"].map((w, k) => ({ w, s: k / 2, d: 0.4 }));
    expect(sayWordsOnto("Oslo and Trondheim were on her route, too.", spoken).map(x => x.w).join(" ")).toBe("Oslo and Trondheim were on her route, too.");
    // A dash standing alone rides with the word before it.
    const two = ["A", "name", "then", "nothing"].map((w, k) => ({ w, s: k, d: 0.5 }));
    expect(sayWordsOnto("A name — then nothing.", two).map(x => x.w)).toEqual(["A", "name —", "then", "nothing."]);
    // Counts that do not line up keep what was spoken.
    expect(sayWordsOnto("Nineteen sixty-nine", [{ w: "1969", s: 0, d: 1 }]).map(x => x.w)).toEqual(["1969"]);
  });
});
