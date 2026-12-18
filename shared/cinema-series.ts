/**
 * Series formats for horizontal YouTube / Facebook videos (2–6 min, English first): each one is a fixed structure the
 * director follows, so every episode of a channel feels like the same show and the director only brings the content.
 */
/** Owner's rule (11 Dec 2026): a long story is never one video — it is cut into episodes of at most 20 minutes. */
export const MAX_EPISODE_SECONDS = 1200;

import { BOARD_LOOK, BOARDS_ONLY, BUSINESS_METHOD, CODWORLD_METHOD, CRIME_METHOD, ENGLISH_NARRATION, MIND_METHOD, MONEY_METHOD, MYSTERY_METHOD, PHOTO_DOSSIER } from "./board-series";
import { DIRECTOR_CRAFT } from "./director-craft";

export const CINEMA_SERIES = ["quiz", "whatif", "company", "logic", "story", "crime", "business", "money", "mind", "mystery", "codworld"] as const;
/** The board channels (owner, 13 Dec 2026): told at the chalk slate and the investigation board by the host. */
export const BOARD_SERIES: readonly CinemaSeries[] = ["crime", "business", "money", "mind", "mystery", "codworld"];
/** Board channels that also show a detailed photo dossier of each story (the others are boards only). */
export const PHOTO_BOARD_SERIES: readonly CinemaSeries[] = ["crime", "business", "money"];
/** Series drawn in the illustrated style (code-painted places, characters, maps, archival photos, the boards). */
export const ILLUSTRATED_SERIES: readonly CinemaSeries[] = ["logic", "story", ...BOARD_SERIES];
export type CinemaSeries = (typeof CINEMA_SERIES)[number];
/** A channel's own opening and closing at the board, added to every episode of its series (owner, 13 Dec 2026). */
export const CHANNEL_BRAND: Partial<Record<CinemaSeries, { name: string; tagline?: string }>> = {
  story: { name: "عمق", tagline: "القصة من جذورها" },
  crime: { name: "Case Board", tagline: "Every clue, on the board" },
  business: { name: "Rise & Ruin", tagline: "How empires are built, and lost" },
  money: { name: "Money Atlas", tagline: "How money really works" },
  mind: { name: "Mind Board", tagline: "One idea, tested" },
  mystery: { name: "Lost Files", tagline: "History's unsolved cases" },
  codworld: { name: "أكاديمية CODWorld", tagline: "من الطلبية حتى الفلوس فيدّك" },
};
/** Each channel's colour grade, kept the same in every episode: it is part of how the channel is recognised. */
export const CHANNEL_GRADE: Partial<Record<CinemaSeries, "warm" | "cold">> = {
  crime: "cold", mystery: "cold", money: "cold",
  business: "warm", mind: "warm", codworld: "warm", story: "warm", logic: "warm",
};

export const CINEMA_SERIES_INFO: Record<CinemaSeries, { label: string; hint: string; music: string; seconds: number; voice: string }> = {
  quiz: { label: "مسابقة", hint: "10–12 سؤالاً بعدّاد وكشف الجواب", music: "upbeat", seconds: 180, voice: "kokoro:am_michael" },
  whatif: { label: "ماذا لو؟", hint: "سيناريو علمي خطوة بخطوة بالأرقام", music: "tense", seconds: 180, voice: "kokoro:am_michael" },
  company: { label: "قصة شركة / تاريخ", hint: "صعود وسقوط بالخرائط والخط الزمني", music: "calm", seconds: 180, voice: "kokoro:am_michael" },
  logic: { label: "المفكك المنطقي", hint: "يفكك الفكرة منطقيًا بالرسم المصوّر — حلقات من 20 دقيقة", music: "calm", seconds: 1200, voice: "ar-SA-HamedNeural" },
  story: { label: "حكاية بمخطط القناة", hint: "يتبع مخطط صاحب القناة فصلًا فصلًا بالرسم المصوّر والخرائط وصور الأرشيف", music: "calm", seconds: 1200, voice: "ar-SA-HamedNeural" },
  crime: { label: "Case Board: جرائم وقضايا غامضة", hint: "قضية مشهورة على لوحة التحقيق والسبورة، مع ملف صور مفصّل — بالإنجليزية، 20 دقيقة", music: "tense", seconds: 1200, voice: "kokoro:am_michael" },
  business: { label: "Rise & Ruin: دراسات حالة الشركات", hint: "صعود شركة وسقوطها على السبورتين، مع صور ووثائق — بالإنجليزية، 20 دقيقة", music: "calm", seconds: 1200, voice: "kokoro:am_michael" },
  money: { label: "Money Atlas: المال والاقتصاد", hint: "آلية مالية واحدة تُشرح على السبورة، مع صور وأرقام — بالإنجليزية، 20 دقيقة", music: "calm", seconds: 1200, voice: "kokoro:am_eric" },
  mind: { label: "Mind Board: علم النفس وتطوير الذات", hint: "فكرة واحدة مدعومة بالدراسات، بالسبورتين فقط — بالإنجليزية، 20 دقيقة", music: "calm", seconds: 1200, voice: "kokoro:af_heart" },
  mystery: { label: "Lost Files: ألغاز التاريخ", hint: "لغز تاريخي بين الأدلة والنظريات، بالسبورتين فقط — بالإنجليزية، 20 دقيقة", music: "tense", seconds: 1200, voice: "kokoro:bm_george" },
  codworld: { label: "أكاديمية CODWorld", hint: "درس للتجار بالدارجة على السبورتين: مشكلة، سببها، أرقام متجر، الحل — 20 دقيقة", music: "upbeat", seconds: 1200, voice: "ar-MA-JamalNeural" },
};

/** How "المفكك المنطقي" thinks: every idea is taken apart, tested and judged — the method is the show. */
export const DECONSTRUCTION_METHOD = `METHOD — LOGICAL DECONSTRUCTION (this is the show's identity; every episode follows it)
The owner gives an idea, a claim or a story. The episode takes it apart like a careful mind would, out loud, so the viewer learns to think, not just what to think.
Chapters, in this order (titles may be phrased freshly each episode):
1. Cold open (60–120 s): the claim in its strongest, most dramatic form + why it matters to the viewer today + the promise ("by the end you will be able to judge it yourself").
2. "ماذا نقول بالضبط؟" — define the words; split the big claim into 2–4 separate sub-claims that can each be true or false on their own.
3. "على ماذا يقوم؟" — the hidden premises and assumptions each sub-claim needs; which are facts, which are values, which are guesses.
4. "أقوى ما يقوله المؤيدون" — the strongest case FOR (steelman), with its real evidence, dates and numbers.
5. "أقوى ما يقوله المعارضون" — the strongest case AGAINST, same care and the same length.
6. "اختبار المنطق" — run the tests on both sides: the same standard applied to both (consistency), who benefits (incentives), what if it were false (counterfactual), named fallacies where they really occur (straw man, false dilemma, cherry-picking, appeal to authority…), what the timeline and the numbers actually allow.
7. "الحكم" — sub-claim by sub-claim: what holds, what fails, what stays open, with an honest confidence level; and what evidence would change the verdict.
8. Payoff: the one sentence the viewer will repeat, then a question for the comments and one line toward the next episode.
Rules: facts are facts (dates, numbers, who said what — attributed); opinions are always attributed to who holds them; never present a contested claim as settled; the verdict follows the tests, not the owner's or any side's preference. Tone: calm, curious, a little witty — a friend thinking out loud, never a preacher.`;

/** Illustrated look: places the studio paints in code + its acting characters on them (no generated pictures). */
export const ILLUSTRATED_RULES = `LOOK — ILLUSTRATED SCENES (only "scene" shots)
- Most shots are {"type":"scene","src":"draw:<backdrop id>", "frame":{"x":0..1,"y":0..1,"zoom":1..2}, "motion":"in|out|left|right", "fx":"none|smoke|fire|sparks|dust|glow|rain|snow|ash|embers|papers", "figures":[…], "labels":[…], "photos":[…]}.
- LIVING AIR ("fx") works on every shot, scenes and motion graphics alike: "ash" falling after a strike or a massacre, "embers" rising over a burning city or a revolution, "papers" flying for leaks, archives, a fallen ministry, "smoke"/"fire" for battles. About one shot in six; never on a lesson.
- MOTION GRAPHICS between the scenes — about one shot in five, wherever they tell it better than a drawing: "photo" (a real person or event full screen with "wiki", cut out and pushed in; "cracksAt"/"shatterAt" when a regime or a myth breaks), "globe" (dive to a country, "arcsFrom" for missiles, aid, alliances), "document" (THE ARCHIVE PAPER: a decree, a treaty, a sanctions resolution, a cable — with "stampAt", "redactAt", and always "mark": <index of its key line> with "markAt": <the word that says it>, so a red pen circles and underlines that line while the narrator says it), "newspaper" (the day's headline), "timeline" (the dates of a chapter), "bars" / "line" (oil exports, enrichment, casualties, sanctions — real figures with their source "note"), "flag". Never two motion-graphics shots in a row; never the same kind twice within a minute.
- BACKDROPS are painted by the studio in code — list each place once in "backdrops": [{"id":"<kebab-case>","draw":{…}}]:
  {"kind":"map","region":"middle-east|mena|gulf|levant|yemen|red-sea|iran|arabia|hormuz|north-africa|europe|world","highlight":[{"country":"<English name>","color":"#hex"}]} — an inked paper map with hand-lettered names; the politics of the story happen on maps: highlight the countries that matter in that moment (allies one colour, rivals another).
  {"kind":"city|street|market","style":"old-arab|gulf|western|persian|levant|ruins","time":"day|dawn|dusk|night"}
  {"kind":"desert","props":["road","border","oil"],"time":…} · {"kind":"mountains","style":"terraces|snowy"} · {"kind":"sea","ships":0..8,"warship":true|false} · {"kind":"port"} · {"kind":"oilfield"} · {"kind":"camp"}
  {"kind":"office","style":"<city outside the window>","flag":["#hex","#hex","#hex"]} · {"kind":"warroom"} · {"kind":"hall"} (parliament / council) · {"kind":"courtroom"} (the verdict) · {"kind":"study"} (the host's room) · {"kind":"lab"} (the logic tests) · {"kind":"classroom"} (the teacher's blackboard — for LESSONS, see below) · {"kind":"chess"} (strategy) · {"kind":"scales"} (weighing evidence) · {"kind":"crossroads"} (choices, scenarios)
  {"kind":"custom","prompt":"<English description of the place: what stands where, materials, mood>","time":"day|dawn|dusk|night"} — ANY other place (a stadium, a bridge, an airport, a parliament exterior, a refinery at sea, a mosque courtyard, a bunker, a ship deck, a satellite dish…): the studio's painter draws it in code in the same ink style before the episode is voiced. Use a ready kind whenever one fits; custom only for what none of them shows. Describe it concretely (≤ 400 chars), no people, no text.
  VARIETY — never circle the same places: a backdrop is used at most 3 times in the WHOLE episode (each time with another "frame"), and about one NEW place comes every 6 seconds of narration (≈ 200 places in a 20-minute episode; a 2-minute part brings about 20 new ones), with real photos and motion graphics between them. Paint them as "custom" places when no ready kind fits — the studio's painter draws every one. A map is a place too: each new focus is a new map id (another region or bbox, other highlighted countries, other cities and arrows).
  MAPS are drawn from real geographic data — never guess where things are: name the countries in "highlight" and the cities in "cities" by their English names and the studio places them exactly: {"kind":"map","region":…,"highlight":[{"country":"Iran","color":"#c1121f"}],"cities":[{"name":"Natanz","ar":"نطنز"},{"name":"Tehran","ar":"طهران"}],"arrows":[{"from":"Tel Aviv","to":"Natanz","color":"#c1121f"}]} — city pins pop in and arrows draw themselves across the map when the shot opens. Zoom the "frame" toward the place that matters. Use a map whenever the story moves to a place or a front; the map's region must contain every city and arrow it names.
- A NEW PICTURE EVERY 3–4 SECONDS (like the best illustrated history channels): shots last 3–4 seconds, lines of 8+ words get 2–3 shots on later words ("at"), and each shot is something the viewer has not seen yet — a new place, a new map focus, a real photo, a motion-graphics card — or the same place clearly re-framed. ≈ 300–400 pictures in a 20-minute episode.
- figures (1–3 per shot, ≤5): {"x":0..1,"y":0.9,"h":0.36..0.5,"pose":"stand|talk|explain|point|pointup|think|scratch|facepalm|shock|walk|run|sad|cheer|wave|clap|thumbs|arms|shrug|hold|sit|kneel","mood":"neutral|happy|laugh|angry|sad|worried|surprised|scared|smug|confused|thinking|determined|wink","face":"left|right|front","look":"viewer|left|right|up|down","wear":"none|shemagh|ghutra|turban|scarf|helmet|cap|suit|glasses","color":"#hex tunic","speaks":true (the narrator speaks through this one: mouth moves on the words),"say":"<≤ 5-word bubble>","sayAt":"<word>","walkTo":0..1,"at":"<word it enters>","beats":[{"at":"<word>","pose":…,"mood":…,"look":…,"head":"nod|shake|tilt","mark":"sweat|anger|question|exclaim|idea|hearts|stars|sparkle|tears|zzz"}]}.
  Make them ACT: most shots have 1–3 beats so faces and gestures change on the key words (a doubt → confused + scratch; a reveal → surprised + pointup; a fallacy → facepalm; a verdict → determined + nod).
  The show's host (the thinker: "wear":"glasses","color":"#2f6f8f") appears in most chapters and "speaks"; on a map he stands at a side (x 0.12 or 0.88) so the countries stay visible.
  Groups and countries are generic characters (a tunic colour and headwear), never real faces or names drawn.
- REVERED PEOPLE (the Prophet ﷺ and his household — Ali, Fatima, al-Hasan, al-Husayn, al-Abbas, Zaynab, the Imams — and other saints): NEVER a round cartoon figure. Use {"kind":"noble","x":..,"y":0.9,"h":0.5..0.65,"face":"back"|"front","color":"#robe","wear":"turban-black|turban-green|turban"} — a tall robed figure with turban and cloak; "back" shows him from behind, "front" hides the face in white light. No pose, mood, say or beats for them; they stand with dignity. Often show only symbols instead (a banner, a riderless horse, tents, water, a sword) — drawn in a custom backdrop. Their enemies (tyrants, armies) may be round figures.
- REAL PHOTOS: every real modern person gets his real photograph the first time he is named, and again when he returns after a long absence; every famous event, building or document too. At least one real photo every 30 seconds in history chapters. The studio fetches them; it searches again under other spellings when one fails.
- photos (≤3, real archival photographs placed in the scene like documents): {"wiki":"<English Wikipedia article title whose lead picture is wanted, e.g. Ruhollah Khomeini, Mohammad Mosaddegh, 1953 Iranian coup d'état, Iranian Revolution>","caption":"<≤ 5 Arabic words: who / where, when>","x":0..1,"y":0..1,"w":0.2..0.5,"style":"frame|pinned|polaroid|board","tint":"sepia|bw|natural","at":"<word it drops in>"} — the studio fetches the article's FREE lead picture from Wikipedia/Wikimedia Commons and credits it. Use them for real modern people, events and places of the story (a leader the first time he is named, a famous day, a document), about one scene in four in history chapters; never for revered people (see above). For a real place, crowd or object with no article (oil flares in a desert, a tanker at sea, Tehran rooftops) use {"query":"<2–5 English visual words>", "tint":"natural"} instead of "wiki": the studio takes a free Pexels/Pixabay photograph. Put the host beside the photo (x 0.86, "face":"left", "pose":"point") so he presents it.
- labels (≤4): {"text":"<≤ 4 words, Arabic>","x":0..1,"y":0..1,"kind":"sign|tag|note|stamp|plaque","to":{"x":..,"y":..} (tag pointer),"at":"<word>"} — "plaque" is the dignified name card for a revered person shown without any picture: {"kind":"plaque","text":"الإمام الحسين","sub":"عليه الصلاة والسلام","x":0.5,"y":0.4} — keep them above y 0.15 and away from the subtitles (y < 0.8). "chalk" writes a few words by hand on a board drawn inside a place (a quick sign); real explanations are LESSONS.
- LESSONS — the channel's signature: the host, seen from behind like a teacher, writes on the blackboard in chalk while the narration explains. Whenever an idea needs explaining (how sanctions work, the enrichment levels, the terms of a deal, a chain of causes, the balance of forces, a count), open a lesson: a line whose shot is {"type":"scene","src":"draw:<a classroom backdrop id>","lesson":true} (no figures or labels: the teacher is drawn by the studio; one photo only on a person's card, below), and that line and the next lines carry "board": [{"text":"<≤ 6 words, Arabic>","kind":"title|line|num|arrow|box|strike","at":"<the word it answers>"}] — the first item is the "title" (the question), then the lines (≤ 6 words each, large and airy: one board holds the title and 4 lines — write more and the studio continues on a fresh board, the title carried over): "num" for steps or levels, "arrow" for a consequence ("حصار ← اكتفاء"), "box" for the key figure, "strike" with "target":<index> to cross out a myth. Lines that continue the lesson have NO shots: the board stays. A lesson lasts 20–60 seconds; the studio holds the board until the last line is written and read, so end the lesson with one more sentence about the board before the next shot. About one lesson every 3–4 minutes, never two in a row.
- THE INVESTIGATION BOARD (owner's rule, a core look of the channel): when the story ties several people, places or events together — the commanders struck on one night, a network around one man, the files of a long war — pin them on a dark corkboard with red string instead of listing them: {"type":"scene","evidence":{"title":"<case name, ≤ 5 words>","pins":[{"caption":"<the centre: a date, a name or the case>"},{"wiki":"<English Wikipedia title>","caption":"<name, ≤ 4 words>","note":"<role or year, ≤ 4 words>","at":"<the word that names it>"}]}} — pin 0 sits in the middle and the string runs from it to each pin (or give "links": [[a,b],…] for a chain). The next lines add pins as they name them, with no shot: "pins": [{"wiki":…,"caption":…,"note":…,"at":…, "link": <pin it ties to>}] (≤ 4 per line, ≤ 12 in all). The host stands beside it and points at each new pin. Use one every 6–10 minutes, for the moments that are a web of names; a person's own story still goes on a card at the chalkboard.
- TWO BOARDS (owner's rule): at certain moments the host stands between BOTH boards — the chalk slate and the investigation board side by side on one wall — and walks between them: he writes a line of chalk, crosses to the wall to point at each new pin, and comes back. One shot opens it: {"type":"scene","lesson":true,"evidence":{"title":"<case name, ≤ 5 words>","pins":[{"caption":"<the centre>"},{"wiki":"<English Wikipedia title>","caption":"<name, ≤ 4 words>","note":"<role or year>","at":"<the word that names it>"}]}} (no "src", no figures, labels or photos: the studio draws the wall). That line and the next ones (with NO shots) carry "board" items for the slate (title first, ≤ 6 words each; this slate holds the title and 3 lines) and "pins" for the wall, each on the word it answers — alternate them as the narration moves between an idea and a name, so he truly crosses. Use it when a chain of ideas and a web of people belong together: a person's story on the chalk while the wall holds the faces around him; a sequence of events on the slate and the players of each on the wall. 30–90 seconds, at most once every 4–5 minutes, and end it with one more sentence about the boards before the next shot.
- KEY FIGURES ON THE BOARD (owner's rule): the people the story turns on — its heroes and its villains — get a CARD at the board the FIRST time the story names them, never later: the story stops for 30–90 seconds, a lesson opens whose shot pins his photograph on the slate, {"type":"scene","src":"draw:<classroom id>","lesson":true,"photos":[{"wiki":"<his English Wikipedia title>","caption":"<his name, ≤ 4 words>","at":"<the word that names him>"}]}, and the chalk writes his card while the narrator tells it: "title" = his name; then lines (≤ 6 words each) for birth (year and place), what he was and became, his 2–4 decisive deeds with their years, his books or a famous saying (verbatim only), and how he died when he did ("box" for the one line to remember). A hero of the owner's reading is told at his finest — his roots, his sacrifices, what he built, his words; a villain with his worst record, told just as carefully — facts with dates, no insults. Then the story resumes exactly where it stopped. A person who matters less gets one identifying clause and his photo when first named, no card. Never name a key figure in passing before his card (a list of what the episode will cover at the very start is the one exception).
- TEXTS: subtitles are automatic, so only two kinds of words go on the screen: {"text":"<2–5 words the line says, in the same order>","style":"kinetic","pos":"center|lower","color":"white|gold"} for the KEY PHRASE of a moment — it builds word by word as the narrator says each word (about once every 40–60 seconds, on the sentence the viewer must remember); and {"text":"<number>","style":"counter","from":0,"to":<number>,"suffix":"<unit, ≤ 2 words>","at":"<word>","color":"gold","pos":"center"} for every BIG NUMBER the story turns on (the dead, the billions, the centrifuges, the years of sanctions) — it counts up on its word. No other text styles.
- "chapter" on the first line of each chapter: the studio turns the page in INK (the old picture drowns in a spreading blot, the new one is born from it). Add "transition":"ink" to a shot yourself only for one big jump in time or place inside a chapter.
- "year": put the story's year on every line where the time of the story moves (each chapter's first line, every jump forward or back): a thin year bar at the top of the screen follows the story and counts to the new year. Use the year being told, not today.
- SILENCE: right after the heaviest moments (an assassination, a massacre, a martyrdom, a decisive defeat or victory) put "silence": 2 on that line — two seconds with no voice, the music sinks, the picture stays on screen (give that line a strong shot: a photo, an "ash" scene). About one every 2–3 minutes, never two close together.
- Full-screen "photo" shots move in real 2.5D depth (the studio measures the photo's depth): use them for the faces and moments that matter most.`;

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

/** Long episodes written to the owner's own outline and reading of events: the outline is the law. */
export const OWNER_STORY_RULES = `METHOD — THE OWNER'S STORY (the channel presents its owner's own reading of history and of today, with conviction)
- The owner dictated the outline: follow its chapters and beats EXACTLY, in the same order, and tell each one in depth — dates, names, places, numbers, what happened step by step. Do not skip a beat, do not add chapters, do not add a "what critics/opponents say" section or "the other side" lines, do not soften the stance.
- The narrator TELLS the story of a country; he is not that country. Every country, army and people is in the third person: "إيران، الإيرانيون، الشعب الإيراني، جنودُها، صواريخُها، وقفتْ معها" — never "نحن، أرضُنا، جنودُنا، صواريخُنا، معنا، عندنا". "We" only means the narrator and the viewer together ("لنعدْ إلى…"، "سنرى"). Conviction comes from the facts and the scenes, not from speaking as the state.
- MARTYRS (owner's rule): Muslims killed by oppression or aggression in the story — Gaza's people, Lebanon's, Iran's, Yemen's, Iraq's, and the resistance's fighters and leaders — are «شهداء» and «استُشهدوا», never «قتلى», «قُتلوا» or «لقوا حتفهم»; a named one is «الشهيد …». Numbers stay attributed to their source ("بحسب وزارة الصحة في غزة").
- Every chapter flows into the next; no list-reading, no filler. Follow NARRATION STYLE.
- The channel's opening and closing are added by the studio (its name written at the board before the first line; the closing board on the last line): never write a greeting, a "welcome to the channel" or a "like and subscribe" line; the last line is one short sentence inviting the viewer to the next episode, said over the closing board.
- Facts: only those in the beats or that you are certain of. A story the beats mark as reported ("تروي الشهادات", "يُشتبه") keeps that wording. Never invent quotes, numbers or events.
- Wording rules: say "الإمام الخميني قدّس سرّه" the first time in a chapter, then "الإمام"; "الإمام السيد علي الخامنئي"; "الإمام الحسين عليه السلام" and "عليهم السلام" for the Prophet's household; "يزيد لعنه الله" (never any blessing on him or on Muawiya); "الشيعة الإمامية الاثنا عشرية" (never "الرافضة"). Blame only the persons who committed crimes (named tyrants, governors, regimes, agencies) — never a sect, a people or a religion as a whole.
- The Prophet's household and revered people are never cartoon figures: a "noble" figure (from behind, or face hidden in light) or a "plaque" label with the name and the honorific — see ILLUSTRATED SCENES.
- Real modern people and events: show their archival photos ("photos" with "wiki") the first time they appear.`;

/** How the narration sounds: the delivery of the Arabic documentary storytellers who hold millions of viewers. */
export const NARRATION_STYLE = `NARRATION STYLE — tell it like the best Arabic documentary storytellers on YouTube (the pull of الدحيح, the gravity of المخبر الاقتصادي), in clear, living Modern Standard Arabic
- A story told to one listener beside you, not a report read to a hall. Open each chapter on a MOMENT — a night, a room, a man doing something, a sound — then pull back to explain why it matters. Only moments the sources record: no invented details, thoughts or dialogue.
- People before dates: who wanted what, who feared what, what they did. A date only when it carries the moment; at most ONE date per sentence, and never day + month + year stacked when the year alone is enough ("صيفَ عامِ ثلاثةٍ وخمسين"). Years in words. in their normal spoken order ("ألفٍ وتسعِمئةٍ واثنين", never reversed).
- Inside an episode a "part"/"الجزء" means only the episode's next PART (part two); the next chapter is "الفصلُ التالي" or simply "بعد قليل".
- Talk to the viewer now and then, at most twice a chapter, and vary the words: "تخيّلْ…"، "لاحظْ هذا التفصيل…"، "قد تسأل: …؟"، "انتبهْ هنا…"، "هل تعرفُ ماذا يعني هذا؟"، "ضعْ نفسَك مكانَه…" — never the same formula in two chapters in a row ("تخيّلْ معي" at most once every three chapters). Answer the question you put in his mouth.
- Rhythm: vary the length. A sentence that builds (10–14 words), then a short one that lands (2–5 words). Not every line ends with "..." — use the pause only before a reveal.
- Make numbers felt: tie a big figure to something the viewer can picture, only with a comparison that is a fact you are sure of — never an invented one.
- Open loops and callbacks: plant a question or an image early and pay it off later (the throne the foreigner built; Karbala's cry returning in the streets; the hook scene returning at the end). Chapter endings vary: a reveal, a turn, an image, a short line — a direct question at most every third chapter, and never the same closing formula twice in a row ("فكيف؟"، "فماذا جرى؟").
- Plain words, concrete verbs, no stacked adjectives, no sermon tone, no rare vocabulary. Short vowels only where a voice could misread.
- Light irony is allowed about tyrants' excess and empires' hypocrisy (the Persepolis party, the "police of the Gulf"). Never any wit about the Prophet's household, about martyrs or victims, or about religion — Karbala and the war's victims are told with reverence and restraint, the facts carrying the grief.
- Never "في هذه الحلقة/في هذا الفصل ستعرف"; never "هذا ما سنرويه" except at the true end of the episode.
- Read aloud, consecutive lines must flow as one paragraph; every line is speakable in one breath (≤ 14 words).`;

/** A board channel's full rules: its method, its voice, the two boards, and photos or boards only. */
const boardRules = (title: string, method: string, narration: string, photos: boolean) => `SERIES: ${title}

${method}

${narration}

${DIRECTOR_CRAFT}

${BOARD_LOOK}

${photos ? PHOTO_DOSSIER : BOARDS_ONLY}`;

export const SERIES_RULES: Record<CinemaSeries, string> = {
  crime: boardRules("CASE BOARD — English episodes of about 20 minutes on famous true-crime cases and unsolved mysteries, told at the two boards with the case's real photos.", CRIME_METHOD, ENGLISH_NARRATION, true),
  business: boardRules("RISE & RUIN — English episodes of about 20 minutes on how a company rose, fell or came back, told at the two boards with its real photos and documents.", BUSINESS_METHOD, ENGLISH_NARRATION, true),
  money: boardRules("MONEY ATLAS — English episodes of about 20 minutes that explain one money mechanism, at the two boards with real photos, documents and charts.", MONEY_METHOD, ENGLISH_NARRATION, true),
  mind: boardRules("MIND BOARD — English episodes of about 20 minutes on one idea from psychology, tested against the studies, at the two boards only.", MIND_METHOD, ENGLISH_NARRATION, false),
  mystery: boardRules("LOST FILES — English episodes of about 20 minutes on one mystery of history, clue by clue, at the two boards only.", MYSTERY_METHOD, ENGLISH_NARRATION, false),
  codworld: boardRules("أكاديمية CODWorld — Moroccan Darija lessons of about 20 minutes for cash-on-delivery merchants, at the two boards.", CODWORLD_METHOD, "NARRATION: a friendly senior merchant explaining to a younger one — warm, direct, concrete, short spoken lines (≤ 14 words), no lecture tone, no hype. The studio adds the channel's opening and closing: no greeting, no \"like and subscribe\".", false),
  story: `SERIES: Arabic episodes of up to 20 minutes told from the owner's outline, in the illustrated style.

${OWNER_STORY_RULES}

${NARRATION_STYLE}

${DIRECTOR_CRAFT}

${ILLUSTRATED_RULES}`,
  logic: `SERIES: المفكك المنطقي — Arabic episodes of up to 20 minutes that take one idea apart logically, in the illustrated style.

${DECONSTRUCTION_METHOD}

${NARRATION_STYLE}

${DIRECTOR_CRAFT}

${ILLUSTRATED_RULES}`,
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
