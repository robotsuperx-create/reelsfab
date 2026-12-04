/**
 * Series formats for horizontal YouTube / Facebook videos (2–6 min, English first): each one is a fixed structure the
 * director follows, so every episode of a channel feels like the same show and the director only brings the content.
 */
export const CINEMA_SERIES = ["quiz", "whatif", "company"] as const;
export type CinemaSeries = (typeof CINEMA_SERIES)[number];

export const CINEMA_SERIES_INFO: Record<CinemaSeries, { label: string; hint: string; music: string; seconds: number; voice: string }> = {
  quiz: { label: "مسابقة", hint: "10–12 سؤالاً بعدّاد وكشف الجواب", music: "upbeat", seconds: 180, voice: "kokoro:am_michael" },
  whatif: { label: "ماذا لو؟", hint: "سيناريو علمي خطوة بخطوة بالأرقام", music: "tense", seconds: 180, voice: "kokoro:am_michael" },
  company: { label: "قصة شركة / تاريخ", hint: "صعود وسقوط بالخرائط والخط الزمني", music: "calm", seconds: 180, voice: "kokoro:am_michael" },
};

/** Rules every long video follows: the viewer decides in 3 seconds and leaves at the first flat stretch. */
export const RETENTION_RULES = `RETENTION (non-negotiable)
- The first line is the hook and must land in the first 3 seconds: a paradox, a stake, a striking true number, or a direct challenge to the viewer. No greeting, no "in this video", no channel name.
- Within the first 15 seconds promise the payoff ("by the end you'll know …") and keep that promise at the end.
- Every 20–30 seconds a re-hook: a turn, a surprise, a question the next part answers, or a stakes reminder. Never two calm minutes in a row.
- Never invent statistics about the viewer ("only 2% of people get this right") or anything else: a claim you cannot source is not written.
- End on the payoff, then one short line that sends the viewer to the next episode (no "like and subscribe").

LOOK (this channel is bright and clean, not a dark political documentary)
- Never use the "dark" shot. Every beat gets a picture, a chart, a timeline, a globe or a card.
- No "tint" on photos except real archive photos (then "bw" or "sepia"); colour photos stay natural.
- A globe gets a "country" only when the story is about that country; for space, climate or the whole planet leave "country" out (no highlighted country).
- Photos: concrete, bright, sharp subjects ("query": "full moon over ocean", "astronaut on the moon", "nokia 3310 phone"), never vague moods.`;

export const SERIES_RULES: Record<CinemaSeries, string> = {
  quiz: `SERIES: QUIZ SHOW (general knowledge, for a Western audience 25–65)
Structure:
1. Hook line with a striking real photo that matches the quiz theme (a challenge: "Ten questions. Most people miss number seven."  — only if you are not inventing a statistic; a plain challenge is fine), with a photo or globe shot.
2. 10–12 questions, easy → hard, mixed topics (geography, history, science, nature, famous firsts, language). Each question is TWO lines:
   a) the QUESTION line: say the question and read the options ("Which planet has the most moons? Is it Jupiter, Saturn, Uranus, or Neptune?"). This line carries ONE shot: {"type":"quiz","question":"<question, ≤ 120 chars>","options":["Jupiter","Saturn","Uranus","Neptune"],"answer":1,"countdown":5,"revealAt":"<the word of the NEXT line that names the answer>","query":"<2–5 English words for a real PHOTO of the question's topic that does NOT give the answer away, e.g. \"night sky planets\", \"sydney harbour aerial\" — a photograph, never a map, flag, diagram or chart>"} — options ≤ 4, short (≤ 4 words each), "answer" is the index of the right one; "wiki" only for a famous artwork or monument that IS the topic (never the answer). No texts on this line.
   b) the ANSWER line, right after the countdown: name the answer first ("Saturn — with 146 confirmed moons…") then ONE surprising, true, checkable fact. NO shot on this line (the card stays and lights the answer). No texts.
3. After questions 4 and 8 a short re-hook line ("Halfway. The next four are harder.") with a bright photo shot and one slam text (no globe in a quiz).
4. Final line: "How many did you get? The next quiz is harder." with a bright photo shot.
Facts: every answer must be verifiable on Wikipedia; numbers that change (moons, records, populations) say "as of <year>". Avoid trick questions and anything disputed.`,
  whatif: `SERIES: WHAT IF? (science scenarios, for a Western audience)
Structure: hook (the scenario in one line + the stake: "If the Moon vanished tonight, the first thing you'd notice isn't the dark.") → the first minute (what happens immediately, with real numbers) → escalation in 3–5 stages with time stamps ("After 1 day… After 1 year… After 1,000 years…", put each stage on a "kicker" text and a timeline shot when it walks through times) → the twist (what most people get wrong) → the verdict (could it happen? what science actually says) → next-episode line.
Shots: globe (Earth, orbits, satellites), launch (rockets, space), photo ("query" for concrete images: "ocean tide waves", "volcanic eruption"), bars (sizes, distances, energies compared), line (something rising/falling over time), timeline (the stages). Real figures only (NASA, USGS, NOAA, Wikipedia), each chart with a "note" source. Mark speculation clearly as speculation in the narration ("scientists estimate…").`,
  company: `SERIES: COMPANY & HISTORY STORIES (rise and fall, told with maps)
Structure: cold open on the most dramatic moment (the peak or the crash, with its date) → rewind to the beginning (founder, place, year — globe dive to the country, photo with "wiki" of the founder or building) → the rise in 2–3 turning points (newspaper for headlines, timeline for years, bars/line for revenue, users, market share — real figures with a source note) → the conflict or mistake (document shot for decisions, deals, lawsuits) → the outcome today → the lesson in one sentence → next-episode line.
Use "wiki" with exact English Wikipedia titles for people, companies, products and events. Every number comes from the company's reports or Wikipedia and carries "as of <year>" when it changes.`,
};
