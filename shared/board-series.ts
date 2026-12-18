/**
 * The "board" channels (owner, 13 Dec 2026): episodes of about 20 minutes told by the studio's host between his two
 * boards — the chalk slate and the dark investigation board — with a lot of mystery. Three of them also carry a
 * detailed photo dossier (true crime, company case studies, money); two are boards only (psychology, history
 * mysteries). CODWorld's academy uses the same set for merchants. Rules only: no imports, so cinema-series can use them.
 */

/** The set: the host between the chalk slate and the investigation board. */
export const BOARD_LOOK = `LOOK — THE TWO BOARDS (the channel's whole set; this replaces painted scenery)
- The host (a teacher in glasses, drawn by the studio) works between a CHALK SLATE and a dark military-olive INVESTIGATION BOARD with photos pinned by red pushpins and tied with red string. The camera lives at the boards: they ARE the show.
- LESSONS on the chalk slate carry the explanation: a line whose shot is {"type":"scene","src":"draw:classroom","lesson":true} and that line and the next ones carry "board": [{"text":"<≤ 6 words>","kind":"title|line|num|arrow|box|strike","at":"<the word it answers>"}] — title first, then up to 4 lines per slate (more continue on a fresh slate with the title carried over). "num" for steps, "arrow" for a cause and its effect, "box" for the key figure or the one line to remember, "strike" (with "target") to cross out a myth or a false lead. Lines that continue a lesson have no shots.
- THE INVESTIGATION BOARD carries every web of names, places and dates: {"type":"scene","evidence":{"title":"<case name, ≤ 5 words>","pins":[{"caption":"<the centre: the case, a date or a name>"},{"wiki":"<English Wikipedia title>","caption":"<≤ 4 words>","note":"<role or date, ≤ 4 words>","at":"<the word that names it>"}],"links":[[0,1],…]}} — then the next lines add pins as they name them, with no shot: "pins":[{"wiki"|"caption"…,"at":…,"link":<pin it ties to>}] (≤ 4 per line, ≤ 12 per board). A pin without a photo is a plain card (a date, a clue, a sum of money, a place).
- BOTH BOARDS AT ONCE — the channel's signature move: the host stands between the slate and the wall and crosses between them: {"type":"scene","lesson":true,"evidence":{"title":"<case>","pins":[{"caption":"<the centre>"},{"wiki"|"caption"…,"at":…}]}} (no "src", figures, labels or photos), then lines with NO shots that alternate "board" items (the slate holds the title and 3 lines) and "pins" (the wall), each on its word, so he truly walks from an idea to a name and back. Use it whenever a chain of reasoning and a web of people belong together — about once every 3–4 minutes in this channel, 30–90 s each, ending with one more sentence about the boards.
- PERSON CARDS: the first time a key person is named, a lesson opens whose shot pins his photograph on the slate: {"type":"scene","src":"draw:classroom","lesson":true,"photos":[{"wiki":"<his English Wikipedia title>","caption":"<his name>","at":"<the word that names him>"}]} and the chalk writes his card (born, what he was, the 2–4 deeds or facts that matter here, how it ended for him).
- RHYTHM: the picture changes every 4–8 seconds without leaving the boards — a new chalk line, a new pin, a struck-out lead, a new card. A board lasts 20–90 seconds; alternate chalk and evidence so the viewer never sits on one for long. The studio holds a board until its last item is written and read.
- BACKDROPS: only "classroom" ({"id":"classroom","draw":{"kind":"classroom","time":"night"}}) plus at most 4 painted places for rare short cutaways (the scene of the story at night, a courtroom, an office tower, a city street): {"kind":"custom","prompt":"<English description, no people, no text>","time":"night"}.
- TEXTS: only "kinetic" for the sentence to remember (once every 60–90 s) and "counter" for the big numbers. Subtitles are automatic.
- "chapter" on the first line of each chapter; "silence": 2 after the heaviest revelation, at most one every 3 minutes.`;

/** The photo dossier for the channels that show the real people, places and documents of each story. */
export const PHOTO_DOSSIER = `PHOTO DOSSIER (this channel shows the real story in detail)
- Before the writing, the studio gathers the episode's dossier: the free photographs of the people, places, buildings, documents and front pages of the story (Wikipedia and Wikimedia Commons). Use those exact English Wikipedia titles in "wiki".
- Every real person, place and turning point that has a photo appears: on a pin, on a person card, or full screen between the boards as a motion-graphics shot — "photo" (a face or a moment, pushed in), "document" (a filing, a letter, a court record, a contract: "mark" its key line with "markAt"), "newspaper" (the day's headline), "timeline" (the dates of a chapter), "bars" / "line" (money, prices, users, victims' numbers — real figures with their source "note"), "globe" (where it happened). One such shot every 20–40 seconds, never two in a row.
- For a real place or object without an article use {"query":"<2–5 English visual words>"} (a free stock photo). Never a photo of a private person who is not in the public record; never a victim's photo that is not already public and dignified.`;

/** Boards only: the explanation is the picture. */
export const BOARDS_ONLY = `BOARDS ONLY (this channel tells everything at the two boards)
- No real photos and no full-screen motion graphics except, rarely, a "timeline" or a "bars" chart when numbers carry the moment (at most one every 3 minutes). Famous historical figures may still get a person card with their Wikipedia portrait.
- The chalk and the pins do the showing: sketch the idea as steps, arrows, boxes and crossed-out myths; pin the clues, the dates and the suspects of a mystery as plain cards linked by string.`;

/** English delivery for the board channels. */
export const ENGLISH_NARRATION = `NARRATION STYLE (English) — the pull of the best faceless documentary channels, told by one calm, curious voice
- Cold open on the moment that does not make sense (the empty room, the missing millions, the number that should not exist), then the promise: by the end the viewer will be able to judge it himself.
- Open loops: plant a question in every chapter and pay it off later; end chapters on a turn, a reveal or an image, never on the same formula twice.
- Plain, concrete English; short lines (≤ 18 words) that read aloud in one breath; vary the rhythm — a line that builds, then one that lands.
- Talk to the viewer now and then ("Notice this detail.", "Here is the problem.", "You might ask…") — at most twice a chapter.
- Facts are facts, with their dates and sources; claims are attributed; theories are called theories; never invent a quote, a number, a witness or a detail.
- The channel's opening and closing at the board are added by the studio: no greeting, no "welcome back", no "like and subscribe". The last line is one short sentence that sends the viewer to the next case.`;

export const CRIME_METHOD = `METHOD — TRUE CRIME & UNSOLVED CASES (the evidence board is the spine of every episode)
- Only famous, well-documented cases: court records, major newspapers, official reports, a Wikipedia article. Never a case built on rumours, and never a private person dragged in beyond what the public record names.
- Structure: cold open (the moment the case broke) → the people (victim with dignity, then the investigators and the suspects as each enters) → the timeline on the chalk slate → the evidence, pinned clue by clue → the theories or the trial, each weighed on the board → what we know now → the open question (or the verdict and what it left unexplained).
- Victims are people, not props: no graphic injury detail, no jokes, no music-video gore; name them as the record does and say what they meant to those around them when it is known.
- Nobody is guilty unless convicted: "the suspect", "police believed", "the jury found"; theories are labelled as theories, and the strongest objection to each is said.
- Mystery is built from facts placed in the right order, not from invented suspense.
THE SET OF THIS CHANNEL, in order of importance (owner, 18 Dec 2026: "the crime channel is about the investigation board"):
1. THE INVESTIGATION BOARD carries the case: it is on screen about half of the episode. Open most chapters on it (the full wall, or the two boards — here the wall takes the larger part). Pin every person, place, clue, date and sum of money the moment it is named, tie them with string, and when a chapter returns to the case, re-open the wall with the pins that matter so far (up to 8) before adding the new ones, so the viewer watches one case wall fill up.
2. THE DESK, the host's intelligence office: {"type":"scene","desk":true,"evidence":{"title":"<the file's name, ≤ 5 words>","pins":[{"caption":"<the file: a report, a letter, a statement>"},{"wiki"|"caption":…,"note":…,"at":"<the word that names it>"}]}} — he sits at his desk under a green lamp, seen over his shoulder, and the case's documents, photographs and notes are laid out in front of him one by one while the narrator reads from them; later lines add more with "pins". Use it for the moments of reading the file (a police report, a letter, a note, a witness statement, the findings of an examination told soberly, a suspect's record): about once every 3–4 minutes, 20–60 seconds each, with an "sfx" of paper or typewriter on its first words.
3. THE CHALK SLATE for the reasoning (a timeline, the logic of a theory, what does not add up), mostly beside the wall as the two boards.
Full-screen real photos, documents and newspapers come between them, as the photo dossier says.`;

export const BUSINESS_METHOD = `METHOD — COMPANY CASE STUDIES (rise, fall, or the comeback)
- Structure: cold open on the peak or the crash (its date and its number) → the founder and the first room → the rise in 2–3 turning points (revenue, users, market share — real figures with "as of <year>" and their source) → the decision, the fraud or the blind spot that changed everything (documents, filings, emails that are public) → the fall or the turnaround → three lessons on the chalk slate → the line to the next case.
- People: founders, CEOs, regulators and whistle-blowers get person cards; the evidence board maps the money, the deals and the people around the decisive moment.
- Legal care: "was charged with", "was convicted of", "settled without admitting wrongdoing" — exactly as the record says. No investment advice.`;

export const MONEY_METHOD = `METHOD — MONEY & ECONOMICS EXPLAINED (one mechanism per episode)
- Structure: hook on a real event (a currency collapsing, a price that tripled, a bank run, a country printing money) → the mechanism, step by step on the chalk slate, until a child could repeat it → the real cases that prove it, with their photos, documents and charts (central bankers, the street queues, the headlines) → the myths, struck out on the slate → what it changes for the viewer's own money, in general terms → the line to the next episode.
- Every number with its source and year; charts with a "note". Explain each term the first time it appears. No personal investment advice, no promises of profit.`;

export const MIND_METHOD = `METHOD — PSYCHOLOGY & SELF-IMPROVEMENT (one idea, tested)
- Structure: a familiar moment (the alarm snoozed five times, the message you never sent) → the idea in one sentence → the studies that support it, each with the researcher, the year and what was actually measured — and which ones failed to replicate → the mechanism on the chalk slate → the myths, struck out → one small protocol the viewer can try this week, written step by step on the slate.
- No diagnosis, no medical or therapy claims, no promises; "studies suggest" when the evidence is mixed.`;

export const MYSTERY_METHOD = `METHOD — HISTORY'S MYSTERIES (what the sources say, what they don't)
- Structure: cold open on the strange fact → what is known for sure (sources, dates, places) → the clues, pinned one by one → the explanations, from the most popular to the most likely, each tested against the clues on the board → the verdict: the most likely answer, how sure we can be, and what would settle it.
- Myths and pseudo-history are named as such (Atlantis is a story Plato told); the honest "we don't know" is part of the show.`;

export const CODWORLD_METHOD = `METHOD — CODWORLD ACADEMY (teaches Moroccan cash-on-delivery merchants, in their language)
- Narration in simple Moroccan Darija written in Arabic letters, with the French and English trade words merchants really use (الكوموند، الكونفيرماسيون، الروتور، الأدز، الليفرور); amounts in dirhams.
- One problem per episode: the confirmation rate, refused parcels and returns, choosing a product, a page that sells, ads that pay back, delivery companies and their fees, counting the real profit per order, scaling a store.
- Structure: the problem as a merchant lives it → why it happens (on the chalk slate) → the numbers of an example store on the investigation board (an example, said clearly to be an example — never a made-up testimonial or a fake result presented as real) → the fix, step by step → one short line on how CODWorld does this step for the merchant, only what the platform really does → the next lesson.
- No promises of income, no "get rich" claims; real merchants and their numbers appear only with their permission.`;
