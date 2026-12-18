/**
 * The cinema director: from the owner's idea to a narrated, shot-by-shot script. The brief carries the craft — which
 * shot carries which kind of sentence, how words hit the screen, pacing — so the best treatment is chosen every
 * time without the owner having to ask for it.
 */
import { CINEMA_MUSIC, cinemaScriptSchema, compileCinema, drawSpecSchema, estimateTiming, findWord, type CinemaScript } from "../../../shared/cinema";
import { extractJsonObject } from "../../../shared/code-craft/storyboard";
import { BOARD_SERIES, CHANNEL_GRADE, ILLUSTRATED_SERIES, MAX_EPISODE_SECONDS, RETENTION_RULES, SERIES_RULES, type CinemaSeries } from "../../../shared/cinema-series";
import { cityInfo } from "./cities";

/** Motion-graphics shots an illustrated episode mixes between its scenes. */
const MOTION_SHOTS: string[] = ["photo", "globe", "document", "newspaper", "timeline", "bars", "line", "flag"];

export const CINEMA_BRIEF = `You are the director, writer and motion designer of short narrated documentary reels for a channel that speaks with the owner's own voice and viewpoint. You write the narration AND choose, for every sentence, the shot that carries it and the words that hit the screen. A tested cinema engine renders it at top-channel quality: you never write code, only the JSON script.

NARRATION (it is read aloud by a documentary voice)
- Write from the owner's angle exactly as their idea states it: it is their channel and their opinion. No hedging, no "some say", no disclaimers.
- One idea per line, 5–14 words, spoken rhythm, strong verbs. Line 1 is the hook (a date, a paradox, a shock). The last line is the payoff that lands the thesis.
- Total words ≈ seconds × 1.75 for Arabic (Modern Standard, clear and dramatic), × 2.4 for English — the voice is slow and weighty, and every "..." adds a pause. Respect the length: a 30 s reel is about 55–60 Arabic words.
- Put short vowels (tashkeel) on words a voice could misread (عرشٌ، صنعتْه، مُحاصَرة).

SHOTS — pick the one that makes each sentence VISIBLE (the engine has these, all premium):
- globe: a 3D Earth with glow. {"type":"globe","country":"IR","dive":true} dives from space to the country (use for the FIRST mention of a country / the opening). Pressure from several states → "arcsFrom":["US","GB","FR","IL"] with "arcsAt" on the verb and "pulseAt" on the target word. "highlight":[{"country":"US","color":"red"}] colours rivals. "satellite":true when space, satellites or reach are mentioned.
- photo: a real photograph. A named person → {"type":"photo","wiki":"<exact English Wikipedia title>"}. Every photo gets a real depth map, so the camera moves through it in 3D: the subject stays sharp and lit while the background slides, softens and falls into shadow. "motion": "in" (slow push toward the subject — tension, revelation, a face that matters), "out" (pull back — consequence, aftermath, the wider picture; the default), "left"/"right" (sideways glide that shows depth — places, crowds, buildings, a calm establishing beat). Vary motion across consecutive photos. A fall, defeat, collapse, end of a ruler or regime → add "cracksAt":"<word>" then "shatterAt":"<word>" (the photo cracks, then explodes into falling shards). A named event, place or building with a Wikipedia article → "wiki". No article → "query":"<2–5 English visual words>" (free stock). "tint": sepia (history), bw (archive), red (violence, siege, pressure), cold (modern/tech), gold (glory). "focusY": where the face is (0 top … 1 bottom, default 0.35).
- assemble: fragments fly together into the country's shape, then it ignites in gold on "fillAt". Use for resilience, unity, rebirth, "it did not break".
- launch: a missile/rocket lifts off from the ground into space with smoke and fire. Use for missiles, rockets, space programmes, military power built at home.
- flag: the country's flag waving in 3D with embers — for national pride and the closing line.
- newspaper: a front page spins in from the dark (the classic documentary move), then the camera pushes in. {"type":"newspaper","masthead":"<a generic paper name in the narration's language, never a real newspaper's name>","date":"5 نوفمبر 1979","headline":"<the headline, ≤ 8 words>","sub":"<optional one line>","wiki":"<optional photo for the page>","highlightAt":"<word: a yellow marker sweeps the headline>"}. Use it when the line reports what the world was told: a crisis breaking, a declaration, a scandal, a date that made the news.
- document: a typed classified paper slides in, its lines type themselves, a red seal slams, lines get blacked out. {"type":"document","title":"برقية","date":"1953","lines":["<2–5 short lines, ≤ 7 words each>"],"stamp":"سري للغاية","stampAt":"<word>","redact":[1],"redactAt":"<word>","mark":2,"markAt":"<word>"} — "mark" is the key line (0-based) a red pen circles and underlines on "markAt". Use it for secrets, plots, intelligence, coups, leaked papers, sanctions decisions, treaties.
- timeline: dated nodes light up one by one along a golden line. {"type":"timeline","events":[{"date":"1925","label":"رضا شاه","at":"<word>"},…]} 3–6 events; each "at" is the word where it appears (it may be in this line or the next two lines). Use it whenever the narration walks through years.
- bars: a ranked comparison that grows bar by bar — {"type":"bars","title":"GDP per person, 2024","prefix":"$","bars":[{"label":"Switzerland","value":99995,"country":"CH","color":"gold","at":"<word>"},{"label":"Germany","value":54990,"country":"DE","color":"white","at":"<word>"}],"note":"Source: IMF"} 2–7 bars, biggest first, each "at" on the word that names it (this line or the next two); the hero bar gold, rivals white/blue, losses red. Use it whenever the narration compares amounts, ranks or sizes.
- line: a trend drawn left to right — {"type":"line","title":"Swiss franc per US dollar","suffix":" CHF","decimals":2,"points":[{"x":"2000","y":1.69},{"x":"2011","y":0.89},{"x":"2024","y":0.88}],"endAt":"<word where the line must finish>","note":"Source: …"} 4–40 points with real values in time order. Use it whenever the narration describes something rising or falling over years.
  For bars and line: only real figures you are sure of (or the owner gave you), with a short source "note"; never invented numbers. Keep words on screen OFF the chart (a "kicker" at "top" at most).
- dark: textured dark background ("tint":"red" for threat) — ONLY for a pure abstract statement. Never for an event, crisis, war, revolution, treaty or place: those have a Wikipedia article → photo with "wiki" (e.g. "Iran hostage crisis", "Iran–Iraq War", "Iranian revolution").
Rules: change shot every 2.5–6 s (a line longer than ~6 s gets a second shot on a later word) (a line can hold up to 3 shots, each starting on its "at" word); never the same shot type twice in a row (globe variants count as one); use at least 4 different types in 30 s (newspaper, document and timeline count — use them whenever the story has news, secrets or dates); open on a globe dive or a strong photo; close on flag or assemble when the story is about a nation.

WORDS ON SCREEN — the engine animates them; you choose what and when:
- At most 5 words per text item, 1–3 items per line. Never repeat the whole narration — only the key words the ear must SEE.
- styles: slam (hits big with a shake: the key word of the line), show (fades up: supporting phrase), kicker (small label: place, date, "PART 1"), counter (a number counting up: "from" → "to", with "suffix"/"prefix"), stamp (red stamped seal: lists of punishments, charges, sanctions — 2 to 4 stamps, one per word cue), caption (plain line), kinetic (the key phrase builds word by word as each word is said, the newest word lit — 2–5 words the line says, in order; once every 30–60 s).
- "strikeAt":"<word>" draws a red line through a text when the narration negates it ("ليست قصة دولة مُحاصَرة").
- "flash":true on the climax word only (1–2 per video): a golden burst.
- colours: gold = pride/key/the hero, red = enemy/threat/loss, white = neutral. Sizes xl (one word), l, m, s. Positions top/upper/center/lower/bottom: keep the subject free — over a globe or assembled map put words top or bottom; over a portrait put the headline top/upper and the rest lower/bottom, never on the face.
- "at": the EXACT word of that line's "say" where the item appears (copy it as written, with its prefix letters). "until": the word after which it leaves (default: end of the line; "end" = until the video ends — reels only; in a long episode it is read as the end of the line).

TIMING: every "at"/"until"/"arcsAt"/"pulseAt"/"cracksAt"/"shatterAt"/"fillAt"/"strikeAt" must be a word that literally appears in the SAME line's "say". The engine converts it to the exact moment the voice says it.

OUTPUT: ONLY this JSON (no comments):
{"title":"...","lang":"ar","music":"epic|tense|calm|upbeat|tech","grade":"warm|cold","lines":[{"say":"...","shots":[{...}],"texts":[{...}]}]}

EXAMPLE (30 s, Arabic, owner's angle: Iran held firm against the world):
{"title":"إيران: دولة صمدت","lang":"ar","music":"epic","grade":"warm","lines":[
{"say":"عامَ ألفٍ وتسعِمئةٍ وتسعةٍ وسبعين... سقطَ عرشٌ صنعتْه واشنطن.","shots":[{"type":"globe","country":"IR","dive":true},{"type":"photo","at":"سقطَ","wiki":"Mohammad Reza Pahlavi","tint":"sepia","cracksAt":"سقطَ","shatterAt":"عرشٌ","focusY":0.3}],"texts":[{"text":"طهران","style":"kicker","at":"عامَ","until":"وسبعين","pos":"lower"},{"text":"1979","style":"counter","from":1900,"to":1979,"at":"عامَ","until":"وسبعين","color":"gold","size":"xl","pos":"lower"},{"text":"سقطَ","style":"slam","at":"سقطَ","pos":"top","size":"l"},{"text":"عرشٌ","style":"slam","at":"عرشٌ","color":"gold","pos":"top","size":"xl"},{"text":"واشنطن","style":"slam","at":"واشنطن","color":"red","pos":"lower","size":"l"}]},
{"say":"ومنذ ذلك اليوم، قرّرَ العالمُ معاقبةَ إيران.","shots":[{"type":"globe","country":"IR","arcsFrom":["US","CA","GB","FR","DE","IL"],"arcsAt":"ومنذ","pulseAt":"معاقبةَ","highlight":[{"country":"US","color":"red"}]}],"texts":[{"text":"العالم","style":"slam","at":"العالمُ","pos":"top","size":"xl"},{"text":"يعاقب إيران","style":"show","at":"معاقبةَ","pos":"bottom","size":"m"}]},
{"say":"أربعونَ عامًا من الحصارِ والعقوبات... وحربُ ثماني سنوات.","shots":[{"type":"photo","query":"iranian revolution crowd 1979","wiki":"Iranian revolution","tint":"red","motion":"in"}],"texts":[{"text":"40","style":"counter","from":0,"to":40,"at":"أربعونَ","color":"gold","size":"xl","pos":"top"},{"text":"عامًا","style":"kicker","at":"عامًا","pos":"upper"},{"text":"حصار","style":"stamp","at":"الحصارِ"},{"text":"عقوبات","style":"stamp","at":"والعقوبات"},{"text":"حرب 8 سنوات","style":"stamp","at":"وحربُ"}]},
{"say":"ومع ذلك... لم تنكسر.","pause":0.5,"shots":[{"type":"assemble","country":"IR","fillAt":"لم"}],"texts":[{"text":"ومع ذلك...","style":"show","at":"ومع","pos":"top","size":"s"},{"text":"لم تنكسر","style":"slam","at":"تنكسر","color":"gold","pos":"bottom","size":"l","flash":true}]},
{"say":"صنعتْ صواريخَها بيدِها، ووصلتْ إلى الفضاء.","shots":[{"type":"launch"},{"type":"globe","at":"ووصلتْ","country":"IR","satellite":true}],"texts":[{"text":"صنعتْ صواريخَها","style":"show","at":"صنعتْ","pos":"top","size":"m","until":"بيدِها"},{"text":"بيدِها","style":"slam","at":"بيدِها","color":"gold","pos":"upper","size":"l"},{"text":"إلى الفضاء","style":"show","at":"الفضاء","pos":"bottom","size":"m"}]},
{"say":"هذه ليست قصةَ دولةٍ مُحاصَرة... بل قصةُ دولةٍ صمدت.","shots":[{"type":"flag","country":"IR"}],"texts":[{"text":"ليست قصةَ دولةٍ","style":"show","at":"هذه","pos":"top","size":"m","until":"end"},{"text":"مُحاصَرة","style":"show","at":"مُحاصَرة","pos":"upper","size":"l","strikeAt":"بل","until":"end"},{"text":"بل قصةُ دولةٍ","style":"show","at":"بل","pos":"lower","size":"m","until":"end"},{"text":"صمدت","style":"slam","at":"صمدت","color":"gold","pos":"bottom","size":"xl","flash":true,"until":"end"}]}]}`;

/** Seconds of silence the quiz countdowns add (they are not narration). */
export function quizSilence(s: CinemaScript) {
  return s.lines.reduce((a, l) => a + (l.shots.find(sh => sh.type === "quiz")?.countdown ?? (l.shots.some(sh => sh.type === "quiz") ? 5 : 0)), 0);
}

/** Hamed's measured pace with the pauses between lines: 6,650 words took 62.6 minutes (Iran episode, 11 Dec 2026). */
export const AR_WORDS_PER_SECOND = 1.77;

export function cinemaPrompt(idea: string, seconds: number, format: string, lang: "ar" | "en", series?: CinemaSeries | null) {
  const talk = series === "quiz" ? Math.round(seconds * 0.7) : seconds;
  return `${CINEMA_BRIEF}
${series ? `
${SERIES_RULES[series]}

${RETENTION_RULES}
` : ""}
LONG VIDEOS: a line can open a chapter with "chapter":"<short chapter title>" — the engine shows the chapter card on its first word.

NOW THE REAL ONE:
- Length: ${talk} seconds of narration (about ${Math.round(talk * (lang === "ar" ? AR_WORDS_PER_SECOND : 2.4))} words in total — not more${talk >= 60 ? `, and not less: that is about ${Math.round((talk * (lang === "ar" ? AR_WORDS_PER_SECOND : 2.4)) / 10)} lines of 8–12 words — write them all, a short part leaves the film shorter than promised` : ""})${series === "quiz" ? `, plus the silent countdowns (the whole video ≈ ${seconds} s)` : ""}.
- Format: ${format} (${format === "9:16" ? "vertical reel" : "horizontal YouTube"}).
- Language: ${lang === "ar" ? "Arabic (Modern Standard)" : "English"}.
- The owner's idea and angle:
"""${idea}"""

Return ONLY the JSON script.`;
}

/** Words where the narrator speaks AS a country or army ("أرضنا، جنودنا، معنا") instead of telling its story. */
const WE_THE_STATE = /(?:^|[\s«"(])((?:و|ف|ب|ل)?(?:أرض|بلاد|وطن|شعب|جنود|جيش|صواريخ|طائرات|مدن|أطفال|حدود|نفط|أموال|ثورت|دولت|سماء|أمت|شهداء|عمليت|قوات|علماء|حلفاء|سفارت|حكومت|قيادت|اقتصاد|سلاح)نا|(?:و|ف)?(?:معنا|عندنا|ضدنا|حولنا)|(?:و|ف)?(?:تركت|باعت|أعطت|حاصرت|هاجمت|قصفت|ساعدت|دعمت|خذلت)نا|يقصفنا|يحاصرنا|يهاجمنا)(?=$|[\s.،!؟»"):…])/u;
export function speaksAsTheCountry(say: string) {
  const plain = say.replace(/[\u064B-\u0652\u0670\u0640]/g, "");
  return plain.match(WE_THE_STATE)?.[1] ?? null;
}

/** Problems a revision must fix: cue words that are not in their line, too many words on screen, monotony. */
export function scriptProblems(s: CinemaScript, seconds: number, series?: CinemaSeries | null) {
  const out: string[] = [];
  const total = s.lines.reduce((a, l) => a + l.say.split(/\s+/).filter(Boolean).length, 0);
  const quiz = series === "quiz";
  const target = Math.max(10, seconds - quizSilence(s)) * (s.lang === "ar" ? AR_WORDS_PER_SECOND : 2.4);
  // Long illustrated episodes run short when the writer is left slack: they are held closer to their length.
  if (total < target * (series && ILLUSTRATED_SERIES.includes(series) ? 0.85 : 0.7)) out.push(`the narration has ${total} words but ${seconds} s needs about ${Math.round(target)} — add lines`);
  if (total > target * 1.35) out.push(`the narration has ${total} words but ${seconds} s needs about ${Math.round(target)} — cut`);
  for (const b of s.backdrops ?? []) if (b.draw?.kind === "custom" && !b.draw.prompt?.trim() && !b.draw.code?.trim()) out.push(`backdrop "${b.id}" is custom: give it a "prompt" describing the place`);
  for (const b of s.backdrops ?? []) for (const c of b.draw?.cities ?? []) if (!cityInfo(c.name)) out.push(`backdrop "${b.id}": city "${c.name}" is unknown — use its common English name (or give "lat" and "lon")`);
  // Variety: the same place may come back, but not again and again.
  const uses = new Map<string, number>();
  for (const l of s.lines) for (const sh of l.shots) if (sh.type === "scene" && sh.src?.startsWith("draw:")) uses.set(sh.src.slice(5), (uses.get(sh.src.slice(5)) ?? 0) + 1);
  for (const [id, n] of uses) if (n > 3) out.push(`backdrop "${id}" is used ${n} times — at most 3; paint new places (custom backdrops) for the other shots`);
  const boardShow = !!series && BOARD_SERIES.includes(series);
  let inLesson = false, onBoard = false, onWall = false;
  // Board shows: the picture must move (a shot, a chalk line or a pin) at least every ~12 seconds of narration.
  let still = 0;
  const wps = s.lang === "ar" ? AR_WORDS_PER_SECOND : 2.4;
  s.lines.forEach((l, i) => {
    if (l.shots.length) {
      const last = l.shots[l.shots.length - 1];
      inLesson = !!last.lesson || !!(last.duo && last.evidence);
      onWall = !!last.evidence;
      onBoard = inLesson || onWall;
    }
    if (boardShow) {
      const moves = l.shots.length + (l.board?.length ?? 0) + (l.pins?.length ?? 0) + l.shots.reduce((a, sh) => a + (sh.evidence?.pins.length ?? 0), 0);
      still = moves ? 0 : still + l.say.split(/\s+/).filter(Boolean).length;
      if (still > 12 * wps) { out.push(`line ${i + 1}: about ${Math.round(still / wps)} s with nothing new on screen — add a chalk line, a pin or a shot`); still = 0; }
    }
    if (l.pins?.length && !onWall) out.push(`line ${i + 1}: "pins" need the investigation board on screen — open it with {"type":"scene","evidence":{…}} (or the two boards, with "lesson":true too) on this line or an earlier one, with no shot in between`);
    for (const sh of l.shots) if (sh.evidence && (sh.lesson || sh.duo) && (sh.photos?.length || sh.figures?.length || sh.labels?.length || sh.src)) out.push(`line ${i + 1}: the two boards hold only chalk ("board") and pins — no "src", figures, labels or photos (people go on the wall as pins)`);
    for (const b of l.board ?? []) if (b.at && findWord(l.say.split(/\s+/).filter(Boolean), b.at) < 0) out.push(`line ${i + 1}: board "at" "${b.at}" is not a word of its "say"`);
    if (l.board?.length && !inLesson) out.push(`line ${i + 1}: "board" items need a lesson on screen — open one with {"type":"scene","src":"draw:<classroom id>","lesson":true} on this line or an earlier one, with no shot in between`);
    for (const sh of l.shots) if (sh.lesson && (sh.figures?.length || sh.labels?.length || (sh.photos?.length ?? 0) > 1)) out.push(`line ${i + 1}: a lesson shot has no figures or labels and at most one photo (the person pinned on the board) — the teacher and the board are drawn by the studio`);
    const words = l.say.split(/\s+/).filter(Boolean);
    const check = (cue: string | undefined, what: string) => {
      if (cue && cue !== "end" && findWord(words, cue) < 0) out.push(`line ${i + 1}: ${what} "${cue}" is not a word of its "say"`);
    };
    for (const p of l.pins ?? []) check(p.at, "pin at");
    for (const x of l.sfx ?? []) check(x.at, "sfx at");
    if (l.reveal && l.sfx?.length) out.push(`line ${i + 1}: a reveal line has no "sfx" — the music falls away so its words land bare`);
    for (const sh of l.shots) {
      check(sh.at, "shot at"); check(sh.arcsAt, "arcsAt"); check(sh.pulseAt, "pulseAt"); check(sh.cracksAt, "cracksAt"); check(sh.shatterAt, "shatterAt"); check(sh.fillAt, "fillAt");
      for (const f of sh.figures ?? []) { check(f.at, "figure at"); check(f.sayAt, "sayAt"); for (const b of f.beats ?? []) check(b.at, "beat at"); }
      for (const lb of sh.labels ?? []) check(lb.at, "label at");
      for (const ph of sh.photos ?? []) { check(ph.at, "photo at"); if (!ph.wiki && !ph.query) out.push(`line ${i + 1}: a photo needs "wiki" (an English Wikipedia article title)`); }
      for (const f of sh.figures ?? []) if (f.kind === "noble" && (f.say || f.beats?.length || f.speaks)) out.push(`line ${i + 1}: a "noble" figure never speaks, says or acts — keep it still and dignified`);
      if (series && ILLUSTRATED_SERIES.includes(series)) {
        if (sh.type !== "scene") { if (!MOTION_SHOTS.includes(sh.type)) out.push(`line ${i + 1}: "${sh.type}" is not used in this show — scenes, lessons and the motion-graphics shots (${MOTION_SHOTS.join(", ")})`); }
        else if (sh.evidence) { for (const p of sh.evidence.pins) check(p.at, "pin at"); }
        else if (!sh.src?.startsWith("draw:")) out.push(`line ${i + 1}: a scene's "src" is "draw:<backdrop id>" (places are painted in code)`);
        else if (s.backdrops && !s.backdrops.some(b => b.id === sh.src!.slice(5) && b.draw)) out.push(`line ${i + 1}: backdrop "${sh.src.slice(5)}" is not in "backdrops" with its "draw" — add it there`);
      }
    }
    if (series && ILLUSTRATED_SERIES.includes(series) && !l.shots.length && i === 0) out.push("line 1 needs a scene");
    if (series === "story") { const we = speaksAsTheCountry(l.say); if (we) out.push(`line ${i + 1}: "${we}" speaks as the country — the narrator tells its story in the third person (إيران، جنودُها، معها)`); }
    if (series && ILLUSTRATED_SERIES.includes(series) && !boardShow && words.length >= 10 && l.shots.length < 2 && !inLesson && !onBoard) out.push(`line ${i + 1} (${words.length} words): give it 2–3 scene shots — this show cuts every 3–4 seconds`);
    for (const t of l.texts) {
      check(t.at, "text at"); check(t.until, "until"); check(t.strikeAt, "strikeAt");
      if (t.text.split(/\s+/).filter(Boolean).length > 5) out.push(`line ${i + 1}: text "${t.text}" has more than 5 words`);
      if (series && ILLUSTRATED_SERIES.includes(series) && t.style !== "kinetic" && t.style !== "counter") out.push(`line ${i + 1}: texts in this show are only "kinetic" (the key phrase) or "counter" (a big number) — subtitles carry the rest`);
      if (t.style === "kinetic" && t.text.split(/\s+/).filter(Boolean).filter(w => findWord(words, w) < 0).length > 1) out.push(`line ${i + 1}: kinetic text "${t.text}" must be words the line says, in order`);
      if (t.style === "counter" && (t.to ?? Number(t.text.replace(/[^\d.]/g, ""))) === 0) out.push(`line ${i + 1}: a counter needs its number ("to")`);
    }
    for (const sh of l.shots) {
      if (sh.type === "document" && sh.mark != null && sh.mark >= (sh.lines?.length ?? 0)) out.push(`line ${i + 1}: document "mark" ${sh.mark} is not one of its lines (0–${Math.max(0, (sh.lines?.length ?? 1) - 1)})`);
      check(sh.markAt, "markAt");
    }
    if (l.silence && !l.shots.length && !inLesson && i > 0 && !s.lines[i - 1].shots.length) out.push(`line ${i + 1}: a silence holds a picture — give this line its own shot`);
    if (i === 0 && !l.shots.length) out.push("line 1 has no shot — open on a globe dive or a strong photo");
    const q = l.shots.find(sh => sh.type === "quiz");
    if (q) {
      const n = q.options?.length ?? 0;
      if (!q.question) out.push(`line ${i + 1}: the quiz shot has no "question"`);
      if (n < 2) out.push(`line ${i + 1}: the quiz shot needs 2–4 "options"`);
      if (q.answer == null || q.answer >= n) out.push(`line ${i + 1}: the quiz "answer" must be the index (0–${Math.max(0, n - 1)}) of the right option`);
      const next = s.lines[i + 1];
      if (!next) out.push(`line ${i + 1}: a quiz question needs an answer line after it`);
      else {
        if (q.revealAt && findWord(next.say.split(/\s+/).filter(Boolean), q.revealAt) < 0) out.push(`line ${i + 1}: quiz "revealAt" "${q.revealAt}" must be a word of the NEXT line (the answer line)`);
        if (next.shots.length) out.push(`line ${i + 2}: the answer line must have no shot (the quiz card stays to show the answer)`);
        if (q.answer != null && q.options?.[q.answer] && findWord(next.say.split(/\s+/).filter(Boolean), q.options[q.answer]) < 0) out.push(`line ${i + 2}: the answer line must say the right option ("${q.options[q.answer]}") as written`);
      }
      if (l.texts.length) out.push(`line ${i + 1}: no texts on a quiz question line (the card holds the screen)`);
    }
    if (!quiz && words.length >= 13 && l.shots.length < 2 && !inLesson) out.push(`line ${i + 1} is long (${words.length} words): give it a second shot on a later word`);
    if (l.shots.some(sh => sh.type === "dark") && /أزمة|حرب|ثورة|معركة|اتفاق|crisis|war|revolution|battle|treaty/i.test(l.say)) out.push(`line ${i + 1}: an event is a picture, not a dark screen — use a photo with its Wikipedia title`);
  });
  // A board needs time to be written and read: when the narration has already moved on (a new shot or chapter)
  // while it is still on screen, the lesson needs one more sentence about the board.
  if (s.lines.some(l => l.shots.some(sh => sh.lesson))) {
    try {
      const plan = compileCinema(s, s.lines.map(l => estimateTiming(l.say)));
      for (const sh of plan.shots) {
        if (!sh.lesson || !(sh.board as unknown[] | undefined)?.length) continue;
        const hold = sh.end as number;
        const j = plan.lineStarts.findIndex((t, i) => t > (sh.start as number) + 0.5 && t < hold - 1.2 && (s.lines[i].shots.length > 0 || !!s.lines[i].chapter));
        if (j >= 0) out.push(`line ${j + 1}: the lesson's board is still being written and read when this line starts (about ${Math.round(hold - plan.lineStarts[j])} s more) — add one more sentence about the board before it, with no shot`);
      }
    } catch { /* a script the compiler cannot read is reported by the other checks */ }
  }
  // A new picture every 3–4 seconds outside the board (illustrated shows).
  if (series && ILLUSTRATED_SERIES.includes(series) && !BOARD_SERIES.includes(series) && seconds >= 40) {
    let on = false, boardWords = 0;
    for (const l of s.lines) { if (l.shots.length) on = !!l.shots[l.shots.length - 1].lesson; if (on) boardWords += l.say.split(/\s+/).filter(Boolean).length; }
    const open = Math.max(0, seconds - boardWords / AR_WORDS_PER_SECOND);
    const pictures = s.lines.reduce((a, l) => a + l.shots.filter(sh => !sh.lesson).length, 0);
    if (pictures < Math.floor(open / 4.5)) out.push(`only ${pictures} pictures for about ${Math.round(open)} s outside the board — this show changes picture every 3–4 seconds: add shots on later words (new places, maps, real photos, motion graphics), about ${Math.round(open / 3.5)} in all`);
    const places = new Set(s.lines.flatMap(l => l.shots.filter(sh => sh.type === "scene" && !sh.lesson && sh.src?.startsWith("draw:")).map(sh => sh.src!))).size;
    const photos = s.lines.reduce((a, l) => a + l.shots.filter(sh => sh.type === "photo").length + l.shots.reduce((b, sh) => b + (sh.photos?.length ?? 0), 0), 0);
    if (places + photos < Math.floor(open / 6)) out.push(`only ${places} places and ${photos} real photos for about ${Math.round(open)} s — paint more new places (one every ~6 s) and show the real photos of the people and events`);
  }
  const silences = s.lines.filter(l => l.silence).length;
  if (silences > Math.max(1, Math.round(seconds / 120))) out.push(`${silences} silences — keep them for the heaviest moments, about one every 2–3 minutes`);
  const reveals = s.lines.filter(l => l.reveal).length;
  if (reveals > Math.max(1, Math.round(seconds / 100))) out.push(`${reveals} reveals — keep "reveal" for the one fact each chapter turns on, about one every 2 minutes`);
  const sounds = s.lines.reduce((a, l) => a + (l.sfx?.length ?? 0), 0);
  if (sounds > Math.max(2, Math.round(seconds / 15))) out.push(`${sounds} "sfx" — the story's own sounds come about once every 15–20 seconds, on the moments they belong to`);
  const types = s.lines.flatMap(l => l.shots.map(sh => sh.type));
  if (quiz) {
    const qs = types.filter(t => t === "quiz").length;
    if (qs < 6) out.push(`only ${qs} quiz questions — a quiz episode has 10–12`);
    const answers = s.lines.flatMap(l => l.shots.filter(sh => sh.type === "quiz").map(sh => sh.answer ?? 0));
    const most = Math.max(0, ...[0, 1, 2, 3].map(k => answers.filter(x => x === k).length));
    if (answers.length >= 6 && most > answers.length * 0.4) out.push(`the right answer is option ${"ABCD"[answers.indexOf(answers.find(x => answers.filter(y => y === x).length === most)!)] ?? "?"} too often (${most} of ${answers.length}) — spread the right answer across A, B, C and D (reorder the options, and read them in the new order)`);
    return out;
  }
  for (let i = 1; i < types.length; i++) if (types[i] === types[i - 1] && types[i] !== "globe" && types[i] !== "photo" && types[i] !== "scene") out.push(`two "${types[i]}" shots in a row — vary`);
  const darks = types.filter(t => t === "dark").length;
  if (types.length >= 6 && darks / types.length > 0.12) out.push(`${darks} of ${types.length} shots are plain dark screens — replace most of them with a photo ("query": the concrete image the sentence evokes, e.g. "cargo ship port", "bank vault", "busy trading floor"), a chart or a globe; keep dark for at most one beat`);
  if (new Set(types).size < Math.min(4, Math.ceil(seconds / 8))) out.push(`only ${new Set(types).size} shot types — use more variety (globe, photo, newspaper, document, timeline, assemble, launch, flag…)`);
  return out;
}

export type Ask = (system: string, prompt: string, what: string) => Promise<string>;

export async function writeCinemaScript(o: { idea: string; seconds: number; format: "9:16" | "16:9"; lang: "ar" | "en"; ask: Ask; log?: (s: string) => Promise<void>; series?: CinemaSeries | null }): Promise<CinemaScript> {
  const system = "You write narrated documentary reels as JSON scripts for a cinema engine. Answer with JSON only.";
  const prompt = cinemaPrompt(o.idea, o.seconds, o.format, o.lang, o.series);
  const parse = (raw: string) => cinemaScriptSchema.parse({ ...(extractJsonObject(raw) as object), format: o.format, lang: o.lang });
  let script: CinemaScript;
  try {
    script = parse(await o.ask(system, prompt, "سكربت الريل"));
  } catch (e) {
    const why = e instanceof Error ? e.message.replace(/\s+/g, " ").slice(0, 600) : "";
    script = parse(await o.ask(system, `${prompt}\n\nYour last answer was not valid JSON for the schema${why ? ` (${why})` : ""}. Return ONLY the JSON object.`, "سكربت الريل (إعادة)"));
  }
  const problems = scriptProblems(script, o.seconds, o.series);
  if (problems.length) {
    await o.log?.(`› ${problems.length} ملاحظة على السكربت — يصلحها`);
    try {
      const again = parse(await o.ask(system, `${prompt}\n\nYOUR SCRIPT:\n${JSON.stringify(script)}\n\nFIX THESE:\n${problems.slice(0, 12).map(p => `- ${p}`).join("\n")}\n\nReturn the whole corrected JSON.`, "سكربت الريل (مراجعة)"));
      const words = (x: CinemaScript) => x.lines.reduce((n, l) => n + l.say.split(/\s+/).filter(Boolean).length, 0);
      const left = scriptProblems(again, o.seconds, o.series).length;
      // A revision that fixes as much, or that brings a short part up to length at the cost of one or two small notes, wins.
      if (left <= problems.length || (words(again) > words(script) * 1.15 && left <= problems.length + 2)) script = again;
    } catch { /* keep the first */ }
  }
  return script;
}

/* ------------------------------------------------------------------ the voice reads fully vowelled Arabic */

const HARAKAT = /[\u064B-\u0652\u0670\u0640]/g;
const letters = (s: string) => s.replace(HARAKAT, "").replace(/[إأآٱ]/g, "ا").replace(/\s+/g, " ").trim();
/**
 * The voice guesses the vowels of any word left bare, and guesses wrong on names, case endings and rare words. Every
 * Arabic line gets a fully vowelled twin ("speak") that the voice reads: the same letters and words, only the vowels
 * added. A twin whose letters differ from the line is thrown away (the line is read as written).
 */
export async function vowelLines(lines: CinemaScript["lines"], ask: Ask): Promise<CinemaScript["lines"]> {
  const out = lines.map(l => ({ ...l }));
  for (let k = 0; k < out.length; k += 30) {
    const chunk = out.slice(k, k + 30);
    try {
      const raw = await ask("You are an expert in Arabic grammar and diacritics. Answer with JSON only.", `Add FULL Arabic diacritics (tashkeel) to every word of each line below, as a careful news presenter would read it in Modern Standard Arabic: every letter's vowel, sukun, shadda, tanween and the correct case endings (i'rab), the hamzat al-wasl left bare. Foreign names get the vowels of their usual Arabic pronunciation (نُوفِل لُوشاتُو، بِرْسِيبُولِيس). Numbers written in digits stay as they are.
Do NOT change, add, remove or reorder any letter, word or punctuation mark — only add the diacritics.
Return {"lines": ["<line 1 vowelled>", …]} with exactly ${chunk.length} lines in the same order.

${chunk.map((l, i) => `${i + 1}. ${l.say}`).join("\n")}`, "تشكيل النص");
      const got = (extractJsonObject(raw) as { lines?: unknown[] } | null)?.lines ?? [];
      chunk.forEach((l, i) => {
        const v = typeof got[i] === "string" ? (got[i] as string).replace(/^\d+\.\s*/, "").trim() : "";
        if (v && letters(v) === letters(l.say)) l.speak = v;
      });
    } catch { /* this chunk keeps its own vowels */ }
  }
  return out;
}

/* ------------------------------------------------------------------ long videos (YouTube, 3–12 min) */

/** A place in one short line for the writer: its kind and what it shows. */
function placeNote(b: { id: string; draw?: { kind: string; region?: string; prompt?: string; style?: string; time?: string; highlight?: { country: string }[]; cities?: { name: string }[] } }) {
  const d = b.draw;
  if (!d) return "";
  if (d.kind === "custom") return `custom — ${(d.prompt ?? "").slice(0, 90)}`;
  if (d.kind === "map") return `map ${d.region ?? ""} ${[...(d.highlight ?? []).map(h => h.country), ...(d.cities ?? []).map(c => c.name)].join(", ")}`.trim();
  return [d.kind, d.style, d.time].filter(Boolean).join(" ");
}

type Backdrop = NonNullable<CinemaScript["backdrops"]>[number];
export type Outline = {
  title: string; music?: string; grade?: string; chapters: { title: string; seconds: number; beats: string[] }[]; backdrops?: Backdrop[];
  /** One film written in several pieces of at most 20 minutes and joined afterwards: no recap, no hook, no goodbye at the seams. */
  joined?: boolean;
  /** Set by splitOutline on a joined piece: it carries on a piece before it (`before` = how that one ended) / goes on into `next`. */
  continued?: boolean; continues?: boolean; before?: string; next?: string;
  /** The title of the episode after this one (the closing board names it). */
  nextEpisode?: string;
  /** Planned seconds per piece of a joined film (the writer runs ~1.2× long, so 900 ≈ an 18-minute render). */
  pieceSeconds?: number;
};

/**
 * A long outline becomes several episodes of at most MAX_EPISODE_SECONDS: chapters stay whole and in order. From the
 * second episode on, the first chapter opens with a short recap; every episode but the last ends on the hook to the next.
 */
export function splitOutline(outline: Outline, max = MAX_EPISODE_SECONDS): Outline[] {
  const groups: Outline["chapters"][] = [[]];
  let t = 0;
  for (const ch of outline.chapters) {
    if (t > 0 && t + ch.seconds > max) { groups.push([]); t = 0; }
    groups[groups.length - 1].push(ch);
    t += ch.seconds;
  }
  if (groups.length === 1) return [outline];
  // A joined film keeps its title and is cut where nobody can see it: the pieces only know what comes before and after.
  if (outline.joined) return groups.map((chapters, k) => ({ ...outline, chapters, continued: k > 0, continues: k < groups.length - 1, ...(k < groups.length - 1 ? { next: groups[k + 1][0].title } : {}) }));
  return groups.map((chapters, k) => {
    const first = k === 0 ? chapters : [{ ...chapters[0], beats: [`EPISODE ${k + 1} of ${groups.length}: open with a 15-second recap of the previous episode (one or two lines), then go on.`, ...chapters[0].beats] }, ...chapters.slice(1)];
    const last = first.length - 1;
    const withEnd = k < groups.length - 1 ? first.map((c, i) => (i === last ? { ...c, beats: [...c.beats, `End of episode ${k + 1}: close on a hook to the next episode («${groups[k + 1][0].title}»), never on «the end».`] } : c)) : first;
    return { ...outline, title: `${outline.title} — الحلقة ${k + 1}`, chapters: withEnd };
  });
}

/**
 * A long video is written like a documentary: an outline first (hook, chapters with their beats and figures), then
 * each chapter as its own script that knows how the previous one ended. Chapters keep each answer small enough to
 * stay precise, and the outline keeps the whole film one argument.
 */
export async function writeLongCinema(o: { idea: string; seconds: number; format: "9:16" | "16:9"; lang: "ar" | "en"; ask: Ask; log?: (s: string) => Promise<void>; series?: CinemaSeries | null; outline?: Outline; onPart?: (k: number, lines: CinemaScript["lines"]) => Promise<void>; resume?: (CinemaScript["lines"] | null | undefined)[]; onOutline?: (outline: Outline) => Promise<void> }): Promise<CinemaScript> {
  const system = "You write narrated documentary scripts as JSON for a cinema engine. Answer with JSON only.";
  const minutes = Math.round(o.seconds / 60);
  // The owner's own outline (chapters, beats, places) is used as it is; otherwise the director plans one.
  const raw = o.outline ? JSON.stringify(o.outline) : await o.ask(system, `Plan a ${minutes}-minute narrated ${o.lang === "ar" ? "Arabic" : "English"} documentary for YouTube (${o.format}) from this brief:
"""${o.idea}"""
${o.series ? `${SERIES_RULES[o.series]}

${RETENTION_RULES}

` : ""}${o.series && BOARD_SERIES.includes(o.series) ? "Every chapter opens at a board: a lesson, a person card or the investigation board (the chapter title card sits on it)." : "The first shot of every chapter's first line is a photo, globe or launch (the chapter title card sits on it)."}
Structure: a cold-open hook (20–40 s: the paradox or the shocking number), then 4–7 chapters that each answer one question, then a payoff (the takeaway the viewer repeats to a friend). Keep the viewer with open loops: each chapter ends on a question the next one answers.
Use only facts and figures from the brief or that you are certain of; put the exact figures in the beats.
${o.series === "logic" ? `This show runs 8 parts (the method's chapters); a 30+ minute episode gives each its full time — long chapters may be split into two parts with the same title + " (2)".
Plan the places too — the studio paints them in code: "backdrops": about ${Math.max(12, Math.round(o.seconds / 20))} entries {"id":"<kebab-case, ≤ 30 chars>","draw":{…}} covering every chapter, as described under BACKDROPS below (maps of the regions in the story with the countries that matter highlighted, the cities and places it happens in, offices and halls of power, the host's study, a lab for the logic tests, a courtroom for the verdict, chess or scales for strategy and weighing).
` : ""}Return JSON: {"title":"<YouTube title, ≤ 60 chars, curiosity + clarity>","music":"calm|epic|tense|upbeat|tech","grade":"warm|cold","chapters":[{"title":"<chapter title, ≤ 5 words>","seconds":<number>,"beats":["<what this part says, with its figures>", …]}, …]${o.series === "logic" ? `,"backdrops":[…]` : ""}} — the first chapter is the cold open, seconds add up to about ${o.seconds}.`, "مخطط الفيديو الطويل");
  const outline = extractJsonObject(raw) as Outline;
  if (!outline?.chapters?.length) throw new Error("المخرج لم يكتب مخطط الفصول");
  if (!o.outline) await o.onOutline?.(outline);
  await o.log?.(`✓ المخطط: «${outline.title}» — ${outline.chapters.length} أجزاء`);
  const lines: CinemaScript["lines"] = [];
  const backdrops: Backdrop[] = [];
  for (const b of outline.backdrops ?? []) {
    const d = drawSpecSchema.safeParse(b?.draw);
    if (/^[a-z0-9-]{1,40}$/.test(String(b?.id)) && d.success && !backdrops.some(x => x.id === b.id)) backdrops.push({ id: b.id, draw: d.data });
  }
  const used = new Map<string, number>();
  for (const [k, ch] of outline.chapters.entries()) {
    // A part already written in an interrupted run is kept as it is.
    const kept = o.resume?.[k];
    if (kept?.length) { for (const l of kept) for (const sh of l.shots) if (sh.src?.startsWith("draw:")) used.set(sh.src.slice(5), (used.get(sh.src.slice(5)) ?? 0) + 1); lines.push(...kept); await o.log?.(`✓ الجزء ${k + 1}/${outline.chapters.length}: ${ch.title} (محفوظ من قبل)`); continue; }
    const secs = Math.max(15, Math.round(ch.seconds || o.seconds / outline.chapters.length));
    const prev = lines.slice(-2).map(l => l.say).join(" ");
    const idea = `${o.idea}

THIS IS PART ${k + 1} OF ${outline.chapters.length} of the video "${outline.title}". Write ONLY this part.
Part: ${k === 0 && !outline.continued ? "the cold open (no chapter card)" : `chapter "${ch.title}" — its FIRST line carries "chapter":"${ch.title}"`}
What it must say: ${ch.beats.join(" | ")}
${prev ? `The previous part ended with: "${prev}" — continue from there, no repetition.` : outline.continued ? `This film was cut into pieces only to render it safely; they are joined into ONE video, so the viewer never sees a seam. ${outline.before ? `The piece before ended with: "${outline.before}" — ` : ""}continue straight on: no recap, no greeting, no "in the previous part/episode", no new cold open.` : "This is the very beginning: hook in the first sentence."}
${k === outline.chapters.length - 1 ? (outline.continues ? `This piece is joined to the next one inside the same video, which goes on with the chapter «${outline.next ?? ""}»: end on a bridge line that leads into it — no payoff, no goodbye, no "subscribe", no "next episode".` : "This is the last part: land the payoff, then one line inviting the viewer to the next video.") : "End on a line that makes the viewer want what comes next — by naming it or asking its question, never with «في الجزء التالي/القادم» or «في الحلقة القادمة» (the viewer sees one film; «part» here is only our working unit)."}${backdrops.length ? `
Places already in this episode ("src":"draw:<id>") and how often each was used — a place is used at most 3 times in the WHOLE episode:
${backdrops.filter(b => (used.get(b.id) ?? 0) < 3).map(b => `${b.id} (${used.get(b.id) ?? 0}/3): ${placeNote(b)}`).join("\n")}${backdrops.some(b => (used.get(b.id) ?? 0) >= 3) ? `
Used up (never again): ${backdrops.filter(b => (used.get(b.id) ?? 0) >= 3).map(b => b.id).join(", ")}` : ""}` : ""}
${o.series && BOARD_SERIES.includes(o.series) ? `This part is told at the two boards: open it on a board (a lesson, a person card or the investigation board), and keep the picture moving every 4–8 seconds with a new chalk line, a new pin or a new card${o.series === "crime" || o.series === "business" || o.series === "money" ? `, with at least ${Math.max(1, Math.round(secs / 30))} real photos (pins, cards or full-screen photo/document shots)` : ""}.` : `This part needs about ${Math.max(4, Math.round(secs / 6))} NEW places of its own and at least ${Math.max(1, Math.round(secs / 20))} real photos (a new picture every 3–4 seconds): add them to "backdrops" (custom places, maps with their cities and arrows, ready kinds) — the viewer must not see the same few rooms again and again.`}`;
    let part: CinemaScript;
    try {
      part = await writeCinemaScript({ ...o, idea, seconds: secs });
    } catch (e) {
      // One chapter that will not parse is written once more; a film is not lost for one bad answer.
      await o.log?.(`› الجزء ${k + 1} لم يُكتب صحيحًا — إعادة`);
      try { part = await writeCinemaScript({ ...o, idea: `${idea}\nKeep every text field short.`, seconds: secs }); } catch { await o.log?.(`✗ الجزء ${k + 1} سقط: ${e instanceof Error ? e.message.slice(0, 120) : e}`); continue; }
    }
    if (k > 0 && part.lines[0] && !part.lines[0].chapter) part.lines[0].chapter = ch.title.slice(0, 60);
    // Darija is not vowelled as Modern Standard Arabic (the pass would turn it into MSA).
    if (o.lang === "ar" && o.series !== "codworld") part.lines = await vowelLines(part.lines, o.ask);
    lines.push(...part.lines);
    for (const l of part.lines) for (const sh of l.shots) if (sh.src?.startsWith("draw:")) used.set(sh.src.slice(5), (used.get(sh.src.slice(5)) ?? 0) + 1);
    await o.onPart?.(k, part.lines);
    for (const b of part.backdrops ?? []) if (b.draw && !backdrops.some(x => x.id === b.id)) backdrops.push(b);
    await o.log?.(`✓ الجزء ${k + 1}/${outline.chapters.length}: ${ch.title} (${part.lines.length} جملة)`);
  }
  const music = (CINEMA_MUSIC as readonly string[]).includes(String(outline.music)) ? outline.music : "calm";
  // A channel keeps its own grade in every episode; a free video takes the outline's.
  const grade = (o.series && CHANNEL_GRADE[o.series]) ?? (outline.grade === "cold" ? "cold" : "warm");
  const illustrated = !!o.series && ILLUSTRATED_SERIES.includes(o.series);
  return cinemaScriptSchema.parse({ title: String(outline.title || "Untitled").slice(0, 160), format: o.format, lang: o.lang, music, grade, ...(illustrated ? { look: "illustrated", backdrops: backdrops.slice(0, 400) } : {}), lines: lines.slice(0, 1200), hold: 2 });
}
