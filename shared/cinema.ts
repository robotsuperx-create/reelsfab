/**
 * Cinema reels: a narrated script (one voice line per sentence) where every line says which SHOT carries it (a 3D
 * globe that dives to a country, a real photo of the person that cracks and shatters, a map assembled from gold
 * fragments, a launch, a waving flag…) and which WORDS hit the screen, each tied to the word of the narration it
 * lands on. The compiler turns word cues into exact times from the voice's word timings.
 */
import { z } from "zod";

export const CINEMA_FORMATS = ["9:16", "16:9"] as const;
export type CinemaFormat = (typeof CINEMA_FORMATS)[number];
export const CINEMA_SIZE: Record<CinemaFormat, { w: number; h: number }> = { "9:16": { w: 1080, h: 1920 }, "16:9": { w: 1920, h: 1080 } };
export const CINEMA_SHOTS = ["globe", "photo", "assemble", "launch", "flag", "dark", "newspaper", "document", "timeline", "bars", "line", "quiz", "scene"] as const;
/** Places the studio paints in code (tools/cinema/runtime/backdrops.js). */
/** How long chalk takes to write a label on the board (the runtime reveals it at the same pace). */
export const chalkSeconds = (text: string) => Math.min(2.6, 0.35 + [...text].length * 0.075);
/** The teacher's lesson on the board: what he can write, how long a line takes to write, and to read. */
export const BOARD_ITEMS = ["title", "line", "num", "arrow", "box", "strike"] as const;
/** Lines one slate holds (the title included) so the chalk stays large and airy; more continue on a fresh board. */
export const BOARD_PER_SLATE = 5;
export const boardWriteSeconds = (text: string) => Math.min(4.2, 0.5 + [...text].length * 0.09);
/** Reading time after a line is written: about 2.5 words a second, never under two seconds. */
export const boardReadSeconds = (text: string) => Math.max(2, text.trim().split(/\s+/).length * 0.4 + 1);
/** The two boards side by side: the slate is narrower there, so it holds fewer lines before a fresh one. */
export const DUO_PER_SLATE = 4;
/** Seconds the host takes to cross from one board to the other. */
export const DUO_WALK = 1.0;
/**
 * Which way a board reads: right to left as soon as it has Arabic letters, left to right when its words are Latin only
 * (the English channels). Everything on the board follows it: the chalk's direction, the side of a pinned photo, the
 * side the host stands on, the case title of the investigation board.
 */
export function boardDirection(texts: (string | undefined)[]): "rtl" | "ltr" {
  const all = texts.filter(Boolean).join(" ");
  if (/[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(all)) return "rtl";
  return /[A-Za-zÀ-ɏ]/.test(all) ? "ltr" : "rtl";
}
/** The channel's opening at the board, before the narration starts. */
export const INTRO_SECONDS = 7.5;
const OUTRO_BOARD_ID = "channel-board";
/** The closing board's chalk: the channel's name, the next episode, the call to subscribe. */
/** The closing board, in the episode's language (an English channel's board is written in English). */
function outroItems(o: { name: string; next?: string }, lang = "ar") {
  const en = lang === "en";
  return [
    { text: o.name, kind: "title" as const },
    ...(o.next ? [{ text: en ? "Next episode" : "الحلقة القادمة", kind: "line" as const }, { text: o.next, kind: "box" as const }] : []),
    { text: en ? "Subscribe for the next one" : "اشترك ليصلك الجديد", kind: "line" as const },
  ];
}
export const BACKDROP_KINDS = ["city", "street", "desert", "mountains", "sea", "port", "oilfield", "camp", "market", "office", "warroom", "hall", "courtroom", "study", "lab", "classroom", "chess", "scales", "crossroads", "map", "custom"] as const;
export const MAP_REGIONS = ["middle-east", "mena", "gulf", "levant", "yemen", "red-sea", "iran", "arabia", "north-africa", "europe", "world", "hormuz"] as const;
export const drawSpecSchema = z.object({
  kind: z.enum(BACKDROP_KINDS),
  time: z.enum(["day", "dawn", "dusk", "night"]).default("day"),
  /** city/street/market: old-arab | gulf | western | persian | levant | ruins; mountains: terraces | snowy. */
  style: z.string().trim().max(20).optional(),
  /** desert: road, border, oil. */
  props: z.array(z.string().trim().max(12)).max(4).optional(),
  ships: z.number().int().min(0).max(8).optional(),
  warship: z.boolean().optional(),
  /** office: the colours of the flag on its stand (generic stripes). */
  flag: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(4).optional(),
  /** map: a region, or a [west, south, east, north] box in degrees. */
  region: z.enum(MAP_REGIONS).optional(),
  bbox: z.array(z.number()).length(4).optional(),
  highlight: z.array(z.object({ country: z.string().trim().max(60), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional() })).max(12).optional(),
  /** map: cities and sites by their English names (the studio places them from its gazetteer), lettered in Arabic. */
  cities: z.array(z.object({ name: z.string().trim().max(60), ar: z.string().trim().max(30).optional(), lat: z.number().min(-90).max(90).optional(), lon: z.number().min(-180).max(180).optional() })).max(8).optional(),
  /** map: movements drawn across it when the shot opens (a strike, a march, a supply line), city or country to city or country. */
  arrows: z.array(z.object({ from: z.string().trim().max(60), to: z.string().trim().max(60), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional() })).max(6).optional(),
  labels: z.boolean().optional(),
  seed: z.number().int().optional(),
  /** custom: what the place looks like (English), for the studio's painter, which writes the drawing code. */
  prompt: z.string().trim().max(600).optional(),
  /** custom: the drawing code (a JS function body that receives the pen `k`). Written by the painter, editable. */
  code: z.string().max(30000).optional(),
});
export type DrawSpec = z.infer<typeof drawSpecSchema>;
/** The house style every backdrop is painted in (prefix to each backdrop prompt). */
export const BACKDROP_STYLE = "Hand-drawn comic book illustration, bold black ink outlines, cross-hatched shadows, flat muted colors, warm sand and ochre palette with one glowing accent. Wide cinematic 16:9 shot with an empty foreground for characters. No people, no text, no letters, no logos, no flags. Scene:";
/** Backdrop ids a script uses that are not painted yet (in the folder given). */
export function sceneBackdropsUsed(script: { lines: { shots: { type: string; src?: string }[] }[] }) {
  const ids = new Set<string>();
  for (const l of script.lines) for (const s of l.shots) if (s.type === "scene" && s.src?.startsWith("gen:")) ids.add(s.src.slice(4));
  return [...ids];
}
/** Poses of the studio's own drawn characters (scene shots). */
export const FIGURE_POSES = ["stand", "talk", "explain", "point", "pointup", "think", "scratch", "facepalm", "shock", "walk", "run", "sad", "cheer", "wave", "clap", "thumbs", "arms", "shrug", "hold", "sit", "kneel"] as const;
/** Faces of the studio's characters: eyes (white, pupil, lids), brows and mouth act each one. */
export const FIGURE_MOODS = ["neutral", "happy", "laugh", "angry", "sad", "worried", "surprised", "scared", "smug", "confused", "thinking", "determined", "wink"] as const;
export const FIGURE_MARKS = ["sweat", "anger", "question", "exclaim", "idea", "hearts", "stars", "sparkle", "tears", "zzz"] as const;
export const FIGURE_LOOKS = ["viewer", "left", "right", "up", "down"] as const;
export const FIGURE_WEAR = ["none", "shemagh", "ghutra", "turban", "helmet", "cap", "suit", "glasses", "scarf", "turban-black", "turban-green"] as const;
/** Living air over any shot: the scene kinds, plus ash falling after a strike, embers rising, and papers flying. */
export const SCENE_FX = ["none", "smoke", "fire", "dust", "rain", "glow", "sparks", "snow", "ash", "embers", "papers"] as const;
/** kinetic: the phrase builds word by word as the narrator says each word, the newest word lit and larger. */
export const CINEMA_TEXT_STYLES = ["slam", "show", "kicker", "counter", "stamp", "caption", "kinetic"] as const;
export const CINEMA_MUSIC = ["epic", "tense", "calm", "upbeat", "tech", "playful"] as const;
/**
 * Sounds the director places himself on a word of the narration ("sfx" on a line): the story's own sounds (steps in a
 * corridor, a file opened, a ransom note typed, a heartbeat under fear, a photo taken, a clock running out) and a few
 * accents. The engine adds the whooshes, hits and chalk of its pictures by itself.
 */
export const DIRECTOR_SFX = ["footsteps", "paper", "typewriter", "heartbeat", "shutter", "clock", "riser", "impact", "tick", "glitch", "chime"] as const;
/** Free neural voices (Microsoft Edge) — documentary male first. */
export const CINEMA_VOICES = [
  { id: "ar-SA-HamedNeural", label: "حامد — فصحى، رجل، وثائقي" },
  { id: "ar-EG-ShakirNeural", label: "شاكر — رجل، دافئ" },
  { id: "ar-MA-JamalNeural", label: "جمال — مغربي، رجل" },
  { id: "ar-SA-ZariyahNeural", label: "زارية — فصحى، امرأة" },
  { id: "ar-AE-FatimaNeural", label: "فاطمة — امرأة" },
  { id: "en-US-AndrewNeural", label: "Andrew — English, male" },
  { id: "en-GB-RyanNeural", label: "Ryan — English (UK), male" },
  { id: "kokoro:am_michael", label: "Michael — English, male (محلي، آمن للربح)" },
  { id: "kokoro:am_adam", label: "Adam — English, male, deep (محلي)" },
  { id: "kokoro:bm_george", label: "George — English (UK), male (محلي)" },
  { id: "kokoro:am_eric", label: "Eric — English, male, clear (محلي)" },
  { id: "kokoro:af_heart", label: "Heart — English, female (محلي)" },
] as const;

const word = z.string().trim().max(60).optional();
const shotSchema = z.object({
  type: z.enum(CINEMA_SHOTS),
  at: word,
  /**
   * scene on a "classroom" backdrop: the teacher's lesson. A man seen from behind stands at the blackboard and writes
   * in chalk what the narration explains, line by line ("board" items on this line and the following lines); the
   * board stays until every line has been written and read.
   */
  lesson: z.boolean().optional(),
  /**
   * scene: the TWO BOARDS — the chalk slate and the investigation board side by side on one wall, the host walking
   * between them: he writes the lesson's lines ("board" items) on the slate, crosses to the wall to point at each new
   * pin, and back. Give the shot both "lesson": true and "evidence" (or "duo": true with "evidence").
   */
  duo: z.boolean().optional(),
  /**
   * scene: THE DESK (owner, 18 Dec 2026) — the host's intelligence office: he sits at his desk, seen over his shoulder
   * under a green lamp, and the case's photographs, files and notes are laid out in front of him one by one. Give the
   * shot "desk": true with "evidence" (its pins are laid on the desk instead of pinned; later lines' "pins" add more).
   */
  desk: z.boolean().optional(),
  /** ink: the old picture drowns in a spreading ink blot and the new one is born out of it (chapter turns, big jumps). */
  transition: z.enum(["flash", "fade", "cut", "dissolve", "ink"]).optional(),
  // globe
  country: z.string().trim().max(60).optional(),
  dive: z.boolean().optional(),
  arcsFrom: z.array(z.string().trim().max(60)).max(10).optional(),
  arcsAt: word,
  pulseAt: word,
  satellite: z.boolean().optional(),
  highlight: z.array(z.object({ country: z.string().trim().max(60), color: z.enum(["red", "gold", "blue", "green"]).default("red") })).max(6).optional(),
  // photo
  wiki: z.string().trim().max(120).optional(),
  query: z.string().trim().max(80).optional(),
  cutout: z.boolean().optional(),
  tint: z.enum(["sepia", "bw", "gold", "red", "cold", "none", "natural"]).optional(),
  motion: z.enum(["in", "out", "left", "right"]).optional(),
  cracksAt: word,
  shatterAt: word,
  focusY: z.number().min(0).max(1).optional(),
  // assemble
  fillAt: word,
  // newspaper / document
  masthead: z.string().trim().max(60).optional(),
  headline: z.string().trim().max(120).optional(),
  sub: z.string().trim().max(120).optional(),
  date: z.string().trim().max(40).optional(),
  highlightAt: word,
  title: z.string().trim().max(90).optional(),
  lines: z.array(z.string().trim().max(90)).max(8).optional(),
  stamp: z.string().trim().max(40).optional(),
  stampAt: word,
  redact: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  redactAt: word,
  /** document: the archive paper's key line (0-based) that a red pen circles and underlines, on `markAt`. */
  mark: z.number().int().min(0).max(7).optional(),
  markAt: word,
  // timeline
  events: z.array(z.object({ date: z.string().trim().max(30), label: z.string().trim().max(60), at: word })).max(6).optional(),
  // bars: a ranked comparison; each bar grows (and its value counts up) on its own cue word
  bars: z.array(z.object({ label: z.string().trim().max(48), value: z.number(), at: word, country: z.string().trim().max(60).optional(), color: z.enum(["gold", "red", "blue", "green", "white"]).optional() })).max(8).optional(),
  // line: a trend drawn left to right, finishing on `endAt`
  points: z.array(z.object({ x: z.string().trim().max(12), y: z.number() })).max(60).optional(),
  endAt: word,
  prefix: z.string().max(6).optional(),
  suffix: z.string().max(12).optional(),
  decimals: z.number().int().min(0).max(2).optional(),
  note: z.string().trim().max(120).optional(),
  // quiz: a question card with 2–4 options, a silent countdown after the line, then the right option lights up
  question: z.string().trim().max(160).optional(),
  options: z.array(z.string().trim().max(70)).min(2).max(4).optional(),
  answer: z.number().int().min(0).max(3).optional(),
  countdown: z.number().min(2).max(10).optional(),
  revealAt: word,
  // scene: an illustrated background (generated picture by URL) re-framed per shot, the studio's own drawn
  // characters acting on it, hand-lettered signs inside the picture, and living air (smoke, dust, fire…).
  src: z.string().trim().max(1200).optional(),
  frame: z.object({ x: z.number().min(0).max(1).default(0.5), y: z.number().min(0).max(1).default(0.5), zoom: z.number().min(1).max(3).default(1) }).optional(),
  figures: z.array(z.object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1).default(0.9),
    h: z.number().min(0.08).max(0.9).default(0.42),
    pose: z.enum(FIGURE_POSES).default("stand"),
    face: z.enum(["left", "right", "front", "back"]).default("front"),
    wear: z.enum(FIGURE_WEAR).default("none"),
    color: z.string().trim().max(9).optional(),
    say: z.string().trim().max(60).optional(),
    sayAt: word,
    walkTo: z.number().min(0).max(1).optional(),
    at: word,
    mood: z.enum(FIGURE_MOODS).optional(),
    look: z.enum(FIGURE_LOOKS).optional(),
    mark: z.enum(FIGURE_MARKS).optional(),
    /**
     * "noble": a revered person (the Prophet's household, saints): never a round cartoon — a tall robed figure with a
     * turban and cloak, seen from behind (face "back") or from the front with the face hidden in white light.
     */
    kind: z.enum(["round", "noble"]).default("round"),
    /** The narrator speaks through this character: its mouth moves on the line's words. */
    speaks: z.boolean().optional(),
    /** Acting on words: the character changes pose, face, gaze or nods/shakes its head when that word is said. */
    beats: z.array(z.object({
      at: z.string().trim().min(1).max(40),
      pose: z.enum(FIGURE_POSES).optional(),
      mood: z.enum(FIGURE_MOODS).optional(),
      look: z.enum(FIGURE_LOOKS).optional(),
      face: z.enum(["left", "right", "front"]).optional(),
      mark: z.enum(FIGURE_MARKS).optional(),
      head: z.enum(["nod", "shake", "tilt"]).optional(),
    })).max(5).optional(),
  })).max(5).optional(),
  labels: z.array(z.object({
    text: z.string().trim().max(40),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    kind: z.enum(["sign", "tag", "note", "stamp", "plaque", "chalk"]).default("tag"),
    /** plaque: the honorific under the name (e.g. "عليه الصلاة والسلام"). */
    sub: z.string().trim().max(40).optional(),
    to: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
    at: word,
  })).max(4).optional(),
  fx: z.enum(SCENE_FX).optional(),
  /**
   * Archival photographs placed inside the drawn scene like documents: a real photo from Wikipedia/Wikimedia Commons
   * (free licences only, credited) in a paper frame, pinned to a board or as a polaroid, dropping in on its word.
   */
  photos: z.array(z.object({
    /** English Wikipedia article whose lead picture is wanted (e.g. "Ruhollah Khomeini", "1953 Iranian coup d'état"). */
    wiki: z.string().trim().max(120).optional(),
    /** Free-photo search words when no article fits. */
    query: z.string().trim().max(80).optional(),
    /** Hand-written caption under the photo (Arabic), e.g. "طهران، 1 فبراير 1979". */
    caption: z.string().trim().max(60).optional(),
    x: z.number().min(0).max(1).default(0.5),
    y: z.number().min(0).max(1).default(0.4),
    /** Width as a share of the frame. */
    w: z.number().min(0.12).max(0.8).default(0.34),
    style: z.enum(["frame", "pinned", "polaroid", "board"]).default("frame"),
    tint: z.enum(["sepia", "bw", "natural"]).default("natural"),
    at: word,
  })).max(3).optional(),
  /**
   * scene: the investigation board (owner, 13 Dec 2026: a core look of the channel) — a dark corkboard under a lamp
   * where real photographs and notes are pinned one by one and tied with red string, like a detective's wall.
   * Pin 0 sits in the middle; strings run from it to the others unless "links" says which pins are tied.
   */
  evidence: z.preprocess(
    // Jobs saved before 13 Dec carry strings that later lines' pins added to the script (compile used to mutate it):
    // those point past the board's own pins and are dropped, so the saved script still reads.
    v => {
      const e = v as { pins?: unknown[]; links?: unknown[] } | undefined;
      if (!e || !Array.isArray(e.links) || !Array.isArray(e.pins)) return v;
      const n = e.pins.length;
      return { ...e, links: e.links.filter(l => Array.isArray(l) && l.every(x => typeof x !== "number" || x < n)) };
    },
    z.object({
      title: z.string().trim().max(40).optional(),
      pins: z.array(z.lazy(() => pinSchema)).min(1).max(8),
      links: z.array(z.tuple([z.number().int().min(0).max(11), z.number().int().min(0).max(11)])).max(16).optional(),
    }).optional(),
  ),
});
/** One item pinned on the investigation board: a real photo (or a plain card) with a marker caption. */
const pinSchema = z.object({
  wiki: z.string().trim().max(120).optional(),
  query: z.string().trim().max(80).optional(),
  caption: z.string().trim().min(1).max(30),
  /** A short note on a sticky paper beside it ("قائد الأركان"، "2004"). */
  note: z.string().trim().max(40).optional(),
  /** Pins added from a later line: the pin it is tied to (default the board's first pin). */
  link: z.number().int().min(0).max(11).optional(),
  at: word,
});
const textSchema = z.object({
  text: z.string().trim().max(100).default(""),
  style: z.enum(CINEMA_TEXT_STYLES).default("show"),
  at: word,
  until: word,
  color: z.enum(["white", "gold", "red"]).optional(),
  pos: z.enum(["top", "upper", "center", "lower", "bottom"]).optional(),
  size: z.enum(["xl", "l", "m", "s", "xs"]).optional(),
  from: z.number().optional(),
  to: z.number().optional(),
  prefix: z.string().max(6).optional(),
  suffix: z.string().max(12).optional(),
  strikeAt: word,
  flash: z.boolean().optional(),
});
export const cinemaScriptSchema = z.object({
  title: z.string().trim().min(1).max(160),
  format: z.enum(CINEMA_FORMATS).default("9:16"),
  lang: z.enum(["ar", "en"]).default("ar"),
  voice: z.string().max(60).optional(),
  music: z.enum(CINEMA_MUSIC).default("epic"),
  grade: z.enum(["warm", "cold"]).default("warm"),
  /** "documentary": dark, graded, grainy (political/history). "clean": bright natural photos, light grain (quiz, science, business). */
  look: z.enum(["documentary", "clean", "illustrated"]).default("documentary"),
  /** Illustrated episodes: the drawn places the scenes use ("src":"gen:<id>"), painted once each from these prompts. */
  backdrops: z.array(z.object({
    id: z.string().trim().regex(/^[a-z0-9-]{1,40}$/),
    /** A place painted in code by the studio ("src":"draw:<id>") — no generated picture. */
    draw: drawSpecSchema.optional(),
    /** Or a picture to paint elsewhere from this prompt ("src":"gen:<id>"). */
    prompt: z.string().trim().min(8).max(600).optional(),
  })).max(400).optional(),
  /** The two-boards wall: "evidence" gives the investigation board the larger part of it (the crime channel). */
  wall: z.enum(["even", "evidence"]).optional(),
  /** Small subtitles under the picture, phrase by phrase, timed to the voice (on by default for the illustrated look). */
  subtitles: z.boolean().optional(),
  lines: z.array(z.object({
    say: z.string().trim().min(1).max(400),
    /** The same words fully vowelled (every harakah, case endings included) for the voice; the screen shows "say". */
    speak: z.string().trim().max(900).optional(),
    /** Opens a new chapter of a long video: a chapter card shows this title on the line's first word. */
    chapter: z.string().trim().max(60).optional(),
    pause: z.number().min(0).max(2).optional(),
    /** A moment of silence after this line (seconds): no voice, the music sinks, the picture stays — after a heavy moment. */
    silence: z.number().min(1).max(3).optional(),
    /** The reveal: the music falls away just before this line and stays low under it, so its key words land bare. */
    reveal: z.boolean().optional(),
    /** The director's own sounds on words of this line (see DIRECTOR_SFX); "dur" = how long they go on (steps, a heartbeat…). */
    sfx: z.array(z.object({
      name: z.enum(DIRECTOR_SFX),
      at: word,
      gain: z.number().min(0.1).max(1.2).optional(),
      dur: z.number().min(0.3).max(8).optional(),
    })).max(2).optional(),
    /** The story's year from this line on (the thin year bar at the top of the screen follows it). */
    year: z.number().int().min(-3000).max(2100).optional(),
    shots: z.array(shotSchema).max(3).default([]),
    texts: z.array(textSchema).max(6).default([]),
    /** Lines the teacher writes on the board of the current lesson shot, each starting on its word. */
    /** More pins on the investigation board already on screen, each on its word. */
    pins: z.array(pinSchema).max(4).optional(),
    board: z.array(z.object({
      text: z.string().trim().min(1).max(60),
      kind: z.enum(BOARD_ITEMS).default("line"),
      /** strike: which earlier board line (0-based) gets crossed out. */
      target: z.number().int().min(0).max(9).optional(),
      at: word,
    })).max(4).optional(),
  })).min(1).max(1200),
  hold: z.number().min(0).max(4).default(1.3),
  /** The channel's opening before the first line: its host writes the channel's name at the board (no voice). */
  intro: z.object({ name: z.string().trim().min(1).max(20), tagline: z.string().trim().max(40).optional() }).optional(),
  /** The channel's closing on the last line: the board with the name, the next episode and the call to subscribe. */
  outro: z.object({ name: z.string().trim().min(1).max(20), next: z.string().trim().max(40).optional() }).optional(),
  /** First chapter number of this video (a piece of a joined film goes on counting from the piece before). */
  chapterFrom: z.number().int().min(1).max(99).optional(),
});
export type CinemaScript = z.infer<typeof cinemaScriptSchema>;
export type CinemaShot = z.infer<typeof shotSchema>;
export type CinemaText = z.infer<typeof textSchema>;

/** Word timings of one spoken line, relative to the line's own audio. */
export type LineTiming = { words: { w: string; s: number; d: number }[]; seconds: number };

/** Arabic/Latin word key: no diacritics, tatweel, punctuation; alef/ya/ta-marbuta forms folded. */
export function wordKey(v: string) {
  return v
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/** Index of the first word of `cue` in the line (whole or prefix match, optional leading "و/ف/ب/ل/ال"). */
export function findWord(words: string[], cue: string | undefined, from = 0) {
  if (!cue) return -1;
  const first = wordKey(cue.split(/\s+/)[0] ?? "");
  if (!first) return -1;
  const keys = words.map(wordKey);
  const strip = (k: string) => k.replace(/^(و|ف|ب|ل|ك)?(ال)?/, "");
  for (const pass of [(k: string) => k === first, (k: string) => strip(k) === strip(first), (k: string) => k.startsWith(first) || first.startsWith(k) && k.length >= 3])
    for (let i = from; i < keys.length; i++) if (keys[i] && pass(keys[i])) return i;
  return -1;
}

export type CompiledPlan = {
  w: number; h: number; duration: number; lang: string; grade: string; look: string;
  lineStarts: number[];
  shots: Record<string, unknown>[];
  texts: Record<string, unknown>[];
  cues: { t: number; name: string; gain?: number; dur?: number }[];
  subs?: { a: number; b: number; text: string }[];
  /** Short Arabic country names for maps painted in code. */
  countryNames?: Record<string, string>;
  /** The story's years over time: the thin year bar at the top follows them. */
  era?: { from: number; to: number; marks: { t: number; y: number }[] };
  /** Where the music sinks: moments of silence (no voice) and the reveal lines. */
  hush?: { t: number; dur: number }[];
  /** The director's own sounds, timed (kept apart so a finished plan's cues can be rebuilt). */
  sfx?: { t: number; name: string; gain?: number; dur?: number }[];
  /** Shots whose pictures/countries the server must resolve (index into shots). */
  needs: { shot: number; src?: string; photos?: { wiki?: string; query?: string }[]; wiki?: string; query?: string; cutout?: boolean; country?: string; arcsFrom?: string[]; highlight?: { country: string; color: string }[]; barCountries?: string[] }[];
};

/** Where the host of the two boards is: in the middle between them, writing at the slate, or pointing at a pin. */
export type DuoHostSpot = { at: "mid" | "chalk" | "pins"; from: number; to: number; item?: number; pin?: number };
/**
 * The host's way between the two boards. He writes each chalk line at the slate and points at each new pin on the
 * investigation board; crossing takes DUO_WALK seconds, so with `shift` a chalk line that comes too soon after a pin
 * waits for him (its chalk sound with it). A pin is never moved: it lands on its word and he points at it once he is
 * there. Long quiet moments send him back to the middle. Without `shift` the places are only read (a walk with too
 * little time is simply quicker). Returns the places in time order; between two of them he walks.
 */
function duoTrack(shot: Record<string, unknown>, cues: CompiledPlan["cues"], shift: boolean): DuoHostSpot[] {
  const start = shot.start as number;
  const end = typeof shot.end === "number" ? shot.end : Infinity;
  const board = (shot.board ?? []) as { at: number; dur: number; kind: string }[];
  const pins = (shot.pins ?? []) as { at: number }[];
  const r = (v: number) => +v.toFixed(3);
  // Items already up when the shot opens (a continued board's question, the pins it keeps) need no walk.
  const doneChalk = new Set<number>(), donePin = new Set<number>();
  board.forEach((b, i) => { if (b.at <= start + 0.05) doneChalk.add(i); });
  pins.forEach((p, i) => { if (p.at <= start + 0.05) donePin.add(i); });
  const moveChalk = (i: number, to: number) => {
    let t = to;
    for (let j = i; j < board.length; j++) {
      const b = board[j];
      if (j > i && b.at >= t) break;
      const old = b.at;
      b.at = r(t);
      const c = cues.find(x => x.name === "chalk" && Math.abs(x.t - old) < 1e-6);
      if (c) c.t = b.at;
      t = b.at + b.dur + 0.25;
    }
  };
  const spots: DuoHostSpot[] = [];
  let cur: DuoHostSpot | null = null;
  const push = (s: DuoHostSpot) => { s.from = r(s.from); s.to = r(Math.max(s.to, s.from)); spots.push(s); cur = s; return s; };
  const idle = 2 * DUO_WALK + 1.5;
  for (let guard = 0; guard < 400; guard++) {
    let ci = -1, pi = -1;
    for (let i = 0; i < board.length; i++) if (!doneChalk.has(i)) { ci = i; break; }
    for (let i = 0; i < pins.length; i++) if (!donePin.has(i) && (pi < 0 || pins[i].at < pins[pi].at)) pi = i;
    if (ci < 0 && pi < 0) break;
    const c = cur as DuoHostSpot | null;
    if (ci >= 0 && (pi < 0 || board[ci].at <= pins[pi].at)) {
      const b = board[ci];
      if (!c) {
        // He starts at the slate when it is written on at once, else in the middle.
        if (b.at - start > DUO_WALK + 1.5) push({ at: "mid", from: start, to: b.at - DUO_WALK });
      } else if (c.at === "chalk") {
        // Line after line at the slate (the runtime walks him along it); a long pause sends him to the middle.
        if (b.at - c.to > idle) push({ at: "mid", from: c.to + DUO_WALK, to: b.at - DUO_WALK });
      } else {
        // From the wall (or the middle) to the slate: he points a moment at least, then crosses.
        const leave = c.at === "pins" ? Math.max(c.from, pins[c.pin!].at) + 0.9 : c.from + 0.3;
        if (shift && b.at < leave + DUO_WALK) { moveChalk(ci, leave + DUO_WALK); continue; }
        const hold = c.at === "pins" ? pins[c.pin!].at + 1.8 : Infinity;
        c.to = r(Math.max(c.from, Math.min(Math.max(leave, Math.min(hold, b.at - DUO_WALK)), b.at - 0.3)));
      }
      push({ at: "chalk", from: b.at, to: b.at + b.dur, item: ci });
      doneChalk.add(ci);
      continue;
    }
    const p = pins[pi];
    if (c && c.at === "chalk" && p.at - c.to > idle) push({ at: "mid", from: c.to + DUO_WALK, to: p.at - 0.4 });
    const c2 = cur as DuoHostSpot | null;
    if (!c2) {
      if (p.at - start > DUO_WALK + 1.5) push({ at: "mid", from: start, to: p.at - 0.4 });
      push({ at: "pins", from: Math.max(start, p.at - (p.at - start > DUO_WALK + 1.5 ? 0 : 0.4)), to: p.at + 1.8, pin: pi });
    } else if (c2.at === "pins") {
      // Already at the wall: from one pin to the next, each pointed at for a moment.
      const from = Math.max(p.at, c2.from + 0.6);
      c2.to = r(from);
      push({ at: "pins", from, to: from + 1.8, pin: pi });
    } else if (c2.at === "chalk") {
      const arrive = c2.to + DUO_WALK;
      push({ at: "pins", from: arrive, to: Math.max(arrive + 0.9, p.at + 1.8), pin: pi });
    } else {
      c2.to = r(Math.max(c2.from, Math.min(c2.to, p.at - 0.4)));
      push({ at: "pins", from: Math.max(p.at, c2.to + 0.3), to: p.at + 1.8, pin: pi });
    }
    donePin.add(pi);
  }
  const last = cur as DuoHostSpot | null;
  if (!last) return [{ at: "mid", from: r(start), to: r(Number.isFinite(end) ? end : start + 1) }];
  // At the end he steps back to the middle so both boards can be read, if there is time to.
  if (Number.isFinite(end) && last.at !== "mid" && end - last.to > DUO_WALK + 1) push({ at: "mid", from: last.to + DUO_WALK, to: end });
  return spots;
}

/**
 * Times every shot and text from the voice: lines follow each other with a short pause; a cue word resolves to the
 * moment that word starts. Pictures and countries stay as references for the server to resolve.
 */
export function compileCinema(script: CinemaScript, timings: LineTiming[], opts?: { lead?: number; gap?: number }): CompiledPlan {
  const { w, h } = CINEMA_SIZE[script.format];
  // The channel's closing is the last line's picture: its board, written while the narrator says that line.
  if (script.outro && script.lines.length) {
    const lastLine = script.lines[script.lines.length - 1];
    script = {
      ...script,
      backdrops: [...(script.backdrops ?? []).filter(b => b.id !== OUTRO_BOARD_ID), { id: OUTRO_BOARD_ID, draw: { kind: "classroom", time: "night" } as DrawSpec }],
      lines: [...script.lines.slice(0, -1), { ...lastLine, shots: [{ type: "scene", src: `draw:${OUTRO_BOARD_ID}`, lesson: true, transition: "ink" } as CinemaShot], texts: [], board: outroItems(script.outro, script.lang) }],
    };
  }
  const intro = script.intro ? INTRO_SECONDS : 0;
  const lead = (opts?.lead ?? 0.35) + intro, gap = opts?.gap ?? 0.3;
  const lineStarts: number[] = [];
  const lineEnds: number[] = [];
  let t = lead;
  const quizGap = (i: number) => {
    const q = script.lines[i]?.shots.find(s => s.type === "quiz");
    return q ? q.countdown ?? 5 : 0;
  };
  script.lines.forEach((line, i) => {
    const hushed = i > 0 ? script.lines[i - 1].silence : undefined;
    if (i > 0) t += quizGap(i - 1) ? quizGap(i - 1) + 0.25 : hushed ? Math.max(hushed, line.pause ?? 0) : line.pause ?? gap;
    lineStarts.push(t);
    const tm = timings[i];
    const last = tm.words[tm.words.length - 1];
    const spoken = last ? last.s + last.d : tm.seconds;
    lineEnds.push(t + spoken);
    t += spoken;
  });
  let duration = +(t + script.hold).toFixed(2);
  if (script.outro && lineStarts.length) {
    // The closing board is written from the last line's start, item after item, then read.
    const items = outroItems(script.outro, script.lang);
    const written = items.reduce((a, b) => a + boardWriteSeconds(b.text) + 0.25, 0.2);
    duration = Math.max(duration, +(lineStarts[lineStarts.length - 1] + written + boardReadSeconds(items[items.length - 1].text) + 1.4).toFixed(2));
  }
  const at = (i: number, cue: string | undefined, fallback: number) => {
    const words = timings[i].words.map(x => x.w);
    const k = findWord(words, cue);
    return k >= 0 ? +(lineStarts[i] + timings[i].words[k].s).toFixed(3) : fallback;
  };
  // "until":"end" holds a text to the end of the video — right for a reel's few claims, wrong in a long film, where
  // one such text sat over the last 6–12 minutes of two Case Board episodes. Past two minutes of video it means the
  // end of the line, except on the last three lines.
  const longFilm = duration > 120;
  const endOf = (i: number, cue: string | undefined) => {
    if (cue === "end") return longFilm && i < script.lines.length - 3 ? null : duration - 0.25;
    const words = timings[i].words.map(x => x.w);
    const k = findWord(words, cue);
    return k >= 0 ? +(lineStarts[i] + timings[i].words[k].s + timings[i].words[k].d).toFixed(3) : null;
  };
  const shots: Record<string, unknown>[] = [];
  const texts: Record<string, unknown>[] = [];
  const cues: CompiledPlan["cues"] = [];
  const needs: CompiledPlan["needs"] = [];
  let chapterNo = script.chapterFrom ?? 1;
  let quizNo = 0;
  let lesson: Record<string, unknown> | null = null;
  const quizTotal = script.lines.filter(l => l.shots.some(s => s.type === "quiz")).length;
  const years: { t: number; y: number }[] = [];
  const hush: { t: number; dur: number }[] = [];
  const sfx: NonNullable<CompiledPlan["sfx"]> = [];
  script.lines.forEach((line, i) => {
    const ls = lineStarts[i];
    if (line.year != null && years[years.length - 1]?.y !== line.year) years.push({ t: +ls.toFixed(3), y: line.year });
    if (line.silence && i + 1 < script.lines.length) {
      const h = { t: +(lineEnds[i] + 0.05).toFixed(3), dur: line.silence };
      hush.push(h);
      cues.push({ t: h.t, name: "hush", dur: h.dur });
    }
    // A reveal: the music sinks from just before the line (the soundtrack starts the dip 0.6 s early) until it ends.
    if (line.reveal) {
      const h = { t: +ls.toFixed(3), dur: +Math.max(0.6, lineEnds[i] - ls).toFixed(3) };
      hush.push(h);
      cues.push({ t: h.t, name: "hush", dur: h.dur });
    }
    for (const x of line.sfx ?? []) {
      const c = { t: at(i, x.at, ls), name: x.name, gain: x.gain ?? 0.8, ...(x.dur ? { dur: x.dur } : {}) };
      sfx.push(c);
      cues.push(c);
    }
    line.shots.forEach((s, k) => {
      const start = k === 0 && !s.at ? (i === 0 ? 0 : ls - 0.15) : at(i, s.at, ls);
      const shot: Record<string, unknown> = { type: s.type, start, transition: s.transition ?? (s.type === "photo" || s.type === "flag" ? "flash" : "fade") };
      if (s.dive) shot.dive = true;
      if (s.satellite) shot.satellite = true;
      if (s.arcsAt || s.arcsFrom?.length) shot.arcsAt = at(i, s.arcsAt, ls + 0.3);
      if (s.pulseAt) shot.pulseAt = at(i, s.pulseAt, ls + 1);
      if (s.cracksAt) shot.cracksAt = at(i, s.cracksAt, ls + 0.5);
      if (s.shatterAt) shot.shatterAt = at(i, s.shatterAt, ls + 1);
      if (s.fillAt) shot.fillAt = at(i, s.fillAt, lineEnds[i] - 0.6);
      if (s.tint) shot.tint = s.tint;
      if (s.fx && s.fx !== "none") shot.fx = s.fx;
      for (const k of ["masthead", "headline", "sub", "date", "title", "lines", "stamp", "redact", "mark"] as const) if (s[k] !== undefined) shot[k] = s[k];
      if (s.type === "document" && s.mark != null) shot.markAt = at(i, s.markAt, start + 2);
      if (s.highlightAt) shot.highlightAt = at(i, s.highlightAt, start + 1.2);
      if (s.stampAt) shot.stampAt = at(i, s.stampAt, start + 1.5);
      if (s.redactAt) shot.redactAt = at(i, s.redactAt, start + 1.8);
      if (s.events?.length) {
        // Events may cue words of this line or of the next ones (a timeline often spans two lines).
        let t0 = start;
        shot.events = s.events.map((ev, n) => {
          let tt = -1;
          for (let j = i; j < Math.min(script.lines.length, i + 3) && tt < 0; j++) {
            const k = findWord(timings[j].words.map(x => x.w), ev.at);
            if (k >= 0) tt = lineStarts[j] + timings[j].words[k].s;
          }
          t0 = tt >= 0 ? Math.max(tt, t0) : t0 + (n === 0 ? 0.6 : 1.1);
          return { date: ev.date, label: ev.label, at: +t0.toFixed(3) };
        });
      }
      if (s.bars?.length) {
        let t0 = start;
        shot.bars = s.bars.map((b, n) => {
          let tt = -1;
          for (let j = i; j < Math.min(script.lines.length, i + 3) && tt < 0; j++) {
            const k = findWord(timings[j].words.map(x => x.w), b.at);
            if (k >= 0) tt = lineStarts[j] + timings[j].words[k].s;
          }
          t0 = tt >= 0 ? Math.max(tt, t0) : t0 + (n === 0 ? 0.5 : 0.45);
          return { label: b.label, value: b.value, color: b.color, country: b.country, at: +t0.toFixed(3) };
        });
      }
      if (s.type === "quiz") {
        quizNo++;
        const opts = (s.options ?? []).slice(0, 4);
        const count = s.countdown ?? 5;
        const countFrom = +(lineEnds[i] + 0.1).toFixed(3);
        let reveal = -1;
        for (let j = i + 1; j < Math.min(script.lines.length, i + 3) && reveal < 0 && s.revealAt; j++) {
          const k = findWord(timings[j].words.map(x => x.w), s.revealAt);
          if (k >= 0) reveal = lineStarts[j] + timings[j].words[k].s;
        }
        if (reveal < 0) reveal = countFrom + count + 0.15;
        Object.assign(shot, { question: s.question ?? "", options: opts, answer: Math.min(s.answer ?? 0, Math.max(0, opts.length - 1)), countFrom, countTo: +(countFrom + count).toFixed(3), revealAt: +reveal.toFixed(3), qno: quizNo, qtotal: quizTotal });
        shot.transition = "fade";
      }
      if (s.type === "scene") {
        shot.transition = s.transition ?? "dissolve";
        shot.frame = s.frame ?? { x: 0.5, y: 0.5, zoom: 1 };
        if (s.lesson || (s.duo && s.evidence)) { shot.lesson = true; shot.board = []; shot.frame = { x: 0.5, y: 0.5, zoom: 1 }; }
        // Characters and signs: each may enter on its own word; a speech bubble opens on its word.
        const end = i + 1 < lineStarts.length ? lineStarts[i + 1] + 1 : start + 60;
        const lineWords = timings[i].words.map(w => [+(lineStarts[i] + w.s).toFixed(3), +(lineStarts[i] + w.s + Math.max(0.12, w.d * 0.92)).toFixed(3)] as [number, number]).filter(([a, b]) => b > start && a < end);
        shot.figures = (s.figures ?? []).map(f => {
          const appear = f.at ? at(i, f.at, start) : start;
          return {
            ...f,
            at: appear,
            sayAt: f.say ? at(i, f.sayAt, start + 0.4) : undefined,
            sayFor: f.say ? Math.min(3.2, Math.max(1.1, f.say.length * 0.085)) : undefined,
            words: f.speaks ? lineWords.filter(([a]) => a >= appear) : undefined,
            beats: (f.beats ?? []).map(b => ({ ...b, at: at(i, b.at, appear) })).filter(b => b.at >= appear && b.at < end).sort((a, b) => a.at - b.at),
          };
        });
        shot.labels = (s.labels ?? []).map((l, n) => ({ ...l, at: l.at ? at(i, l.at, start + 0.5 + n * 0.35) : start + 0.5 + n * 0.35 }));
        if (s.photos?.length) shot.photos = s.photos.map((p, n) => ({ ...p, at: p.at ? at(i, p.at, start + 0.3 + n * 0.5) : start + 0.3 + n * 0.5 }));
        // A person's card at the board: his photograph pinned to the slate on the right, the chalk beside it.
        if (s.lesson && s.photos?.length && !s.evidence) {
          shot.photos = (shot.photos as Record<string, unknown>[]).slice(0, 1).map(p => ({ ...p, style: "pinned", x: 0.77, y: 0.39, w: 0.19, maxH: 0.44, tint: p.tint ?? "natural", pin: true }));
          cues.push({ t: +(((shot.photos as { at: number }[])[0].at) + 0.32).toFixed(3), name: "hit", gain: 0.55 });
        }
      }
      if (s.points?.length) { shot.points = s.points; shot.endAt = s.endAt ? at(i, s.endAt, lineEnds[i]) : lineEnds[i]; }
      for (const k of ["prefix", "suffix", "decimals", "note"] as const) if (s[k] !== undefined) shot[k] = s[k];
      if (s.motion) shot.motion = s.motion;
      if (s.focusY != null) shot.focusY = s.focusY;
      if (s.type === "photo" || s.type === "globe" || s.type === "assemble" || s.type === "flag" || ((s.type === "newspaper" || s.type === "quiz") && (s.wiki || s.query))) {
        shot.need = { wiki: s.wiki, query: s.query, cutout: s.type === "photo" ? s.cutout !== false : false, country: s.country, arcsFrom: s.arcsFrom, highlight: s.highlight };
      }
      if (s.type === "scene" && s.evidence) {
        // The investigation board: drawn by the studio itself (no place), its photographs fetched like scene photos.
        shot.evidence = true;
        shot.frame = { x: 0.5, y: 0.5, zoom: 1 };
        if (s.evidence.title) shot.evTitle = s.evidence.title;
        shot.pins = s.evidence.pins.map((p, n) => ({ caption: p.caption, ...(p.note ? { note: p.note } : {}), at: p.at ? at(i, p.at, start + 0.5 + n * 0.7) : +(start + 0.5 + n * 0.7).toFixed(3) }));
        // A copy: later lines add their pins' strings to it, and the script itself must stay as written (a second
        // compile of the same script, e.g. refill-photos, would otherwise find too many strings).
        shot.links = s.evidence.links ? s.evidence.links.map(l => [...l]) : s.evidence.pins.slice(1).map((_, n) => [0, n + 1]);
        shot.photos = s.evidence.pins.flatMap((p, n) => (p.wiki || p.query ? [{ pin: n, wiki: p.wiki, query: p.query, at: (shot.pins as { at: number }[])[n].at }] : []));
        shot.need = { photos: (shot.photos as { wiki?: string; query?: string }[]).map(p => ({ wiki: p.wiki, query: p.query })) };
        // The desk: the same pins, laid on the host's desk (a sheet of paper put down, not a pushpin).
        if (s.desk && !shot.lesson) shot.desk = true;
        for (const p of shot.pins as { at: number }[]) cues.push(shot.desk ? { t: +(p.at + 0.1).toFixed(3), name: "paper", gain: 0.45, dur: 0.5 } : { t: +(p.at + 0.28).toFixed(3), name: "hit", gain: 0.5 });
        if (shot.lesson) {
          // An evidence-first set (the crime channel): the investigation board takes the larger part of the wall.
          if (script.wall === "evidence") shot.wide = true;
          // The two boards on one wall (drawn by the studio); the classroom is kept for the vertical frame, where the
          // two boards take the screen in turn.
          shot.duo = true;
          shot.bgId = OUTRO_BOARD_ID;
          shot.draw = { kind: "classroom", time: "night" };
        }
      } else if (s.type === "scene" && s.src?.startsWith("draw:")) {
        const id = s.src.slice(5);
        const b = script.backdrops?.find(x => x.id === id);
        shot.bgId = id;
        // A copy: the server prepares each shot's map in place, and the script's own backdrops must stay as written.
        shot.draw = b?.draw ? structuredClone(b.draw) : { kind: "study", time: "day" };
        // The chalk is laid out on the studio's own classroom board: a lesson on any other place (a painted classroom
        // whose board sits elsewhere) would write across the walls and windows.
        if (s.lesson && (shot.draw as { kind?: string }).kind !== "classroom") shot.draw = { kind: "classroom", time: (shot.draw as { time?: string }).time === "night" ? "night" : "day" };
        if (s.photos?.length) shot.need = { photos: s.photos.map(p => ({ wiki: p.wiki, query: p.query })) };
      } else if (s.type === "scene") shot.need = { src: s.src, ...(s.photos?.length ? { photos: s.photos.map(p => ({ wiki: p.wiki, query: p.query })) } : {}) };
      if (s.type === "bars" && s.bars?.some(b => b.country)) shot.need = { barCountries: s.bars.map(b => b.country ?? "") };
      // A new chapter turns the page in ink unless the line asks for another transition.
      if (k === 0 && i > 0 && line.chapter && !s.transition && s.type !== "quiz") shot.transition = "ink";
      shots.push(shot);
      cues.push({ t: start, name: shot.transition === "flash" ? "whoosh" : "whoosh-soft", gain: 0.8 });
      if (shot.transition === "ink") cues.push({ t: Math.max(0, start - 0.4), name: "swell", gain: 0.5, dur: 0.7 });
      if (shot.markAt != null) cues.push({ t: shot.markAt as number, name: "chalk", gain: 0.4, dur: 0.9 });
      if (s.type === "globe" && s.dive) cues.push({ t: start, name: "swell", gain: 0.7, dur: 3.2 });
      if (shot.arcsAt != null) cues.push({ t: shot.arcsAt as number, name: "riser", gain: 0.55, dur: 2 });
      if (shot.pulseAt != null) cues.push({ t: shot.pulseAt as number, name: "impact", gain: 0.9 });
      if (shot.cracksAt != null) cues.push({ t: shot.cracksAt as number, name: "impact", gain: 0.8 });
      if (shot.shatterAt != null) cues.push({ t: shot.shatterAt as number, name: "glitch", gain: 0.8 }, { t: (shot.shatterAt as number) + 0.02, name: "impact", gain: 1.2 });
      if (shot.fillAt != null) cues.push({ t: (shot.fillAt as number) - 1.6, name: "swell", gain: 0.6, dur: 1.6 }, { t: shot.fillAt as number, name: "shimmer", gain: 0.8 });
      if (s.type === "launch") cues.push({ t: start + 0.2, name: "riser", gain: 0.8, dur: 2.2 });
      if (s.type === "newspaper") cues.push({ t: start + 0.85, name: "impact", gain: 0.9 });
      if (shot.highlightAt != null) cues.push({ t: shot.highlightAt as number, name: "whoosh-soft", gain: 0.5 });
      if (shot.stampAt != null) cues.push({ t: (shot.stampAt as number) + 0.12, name: "impact", gain: 1.2 });
      if (shot.redactAt != null) cues.push({ t: shot.redactAt as number, name: "glitch", gain: 0.5 });
      for (const ev of (shot.events as { at: number }[] | undefined) ?? []) cues.push({ t: ev.at, name: "pop", gain: 0.7 });
      for (const b of (shot.bars as { at: number }[] | undefined) ?? []) cues.push({ t: b.at, name: "whoosh-soft", gain: 0.45 });
      if (s.type === "quiz") {
        opt: for (let n = 0; n < ((shot.options as string[]) ?? []).length; n++) {
          const tt = start + 0.55 + n * 0.22;
          if (tt >= (shot.countFrom as number)) break opt;
          cues.push({ t: +tt.toFixed(3), name: "pop", gain: 0.5 });
        }
        const from = shot.countFrom as number, to = shot.countTo as number;
        for (let k = 0; from + k < to - 0.05; k++) cues.push({ t: +(from + k).toFixed(3), name: "tick", gain: k >= to - from - 3 ? 0.95 : 0.7 });
        cues.push({ t: shot.revealAt as number, name: "ding", gain: 1.1 }, { t: (shot.revealAt as number) + 0.02, name: "shimmer", gain: 0.7 });
      }
      if (s.type === "scene") {
        for (const p of ((shot.photos ?? []) as { at: number }[])) cues.push({ t: p.at, name: "whoosh-soft", gain: 0.5 });
        for (const l of (shot.labels as { at: number; kind: string; text: string }[])) cues.push(l.kind === "chalk" ? { t: l.at, name: "chalk", gain: 0.55, dur: chalkSeconds(l.text) } : { t: l.at, name: l.kind === "stamp" ? "impact" : "pop", gain: l.kind === "stamp" ? 0.9 : 0.45 });
        for (const f of (shot.figures as { at: number; pose: string; sayAt?: number }[])) {
          if (f.at > start + 0.05) cues.push({ t: f.at, name: "whoosh-soft", gain: 0.4 });
          if (f.pose === "shock") cues.push({ t: f.at + 0.15, name: "hit", gain: 0.6 });
          if (f.sayAt != null) cues.push({ t: f.sayAt, name: "pop", gain: 0.35 });
        }
      }
      if (s.type === "line") cues.push({ t: start + 0.3, name: "riser", gain: 0.45, dur: Math.max(1, ((shot.endAt as number) ?? start + 2) - start - 0.3) });
    });
    // The teacher's lesson: a lesson shot stays the board of the lines after it until another shot replaces it, and
    // each line's board items are written on the words they answer.
    if (line.shots.length) {
      const last = shots[shots.length - 1];
      lesson = last && last.lesson ? last : null;
    }
    if (lesson && line.board?.length) {
      let items = lesson.board as { text: string; kind: string; at: number; dur: number; target?: number }[];
      let t0 = Math.max(ls, lesson.start as number);
      for (const b of line.board) {
        // A full slate: the teacher goes on writing on a fresh board in the same classroom.
        if (b.kind !== "strike" && items.filter(x => x.kind !== "strike").length >= (lesson.duo ? DUO_PER_SLATE : BOARD_PER_SLATE)) {
          const cue = b.at ? at(i, b.at, t0 + 0.2) : t0 + 0.2;
          const start = +Math.max(t0, cue - 0.5).toFixed(3);
          // The lesson's question stays at the top of the new board (already written when it comes up).
          const title = items.find(x => x.kind === "title");
          const fresh: Record<string, unknown> = { ...lesson, board: title ? [{ text: title.text, kind: "title", at: start, dur: 0.01 }] : [], start, transition: "dissolve", continued: true, numFrom: ((lesson.numFrom as number) ?? 0) + items.filter(x => x.kind === "num").length };
          if (lesson.draw) fresh.draw = structuredClone(lesson.draw);
          delete fresh.end; delete fresh.need;
          if (lesson.duo) {
            // The two boards: the slate is wiped, the investigation board stays as it is (its own copy, its photos
            // fetched for it too).
            fresh.pins = structuredClone(lesson.pins);
            fresh.links = structuredClone(lesson.links);
            fresh.photos = structuredClone(lesson.photos);
            fresh.need = { photos: (fresh.photos as { wiki?: string; query?: string }[]).map(p => ({ wiki: p.wiki, query: p.query })) };
          }
          shots.push(fresh);
          lesson = fresh;
          items = fresh.board as typeof items;
        }
        if (items.length >= 8) break;
        const a = Math.max(b.at ? at(i, b.at, t0 + 0.2) : t0 + 0.2, items.length ? items[items.length - 1].at + items[items.length - 1].dur + 0.25 : 0);
        const dur = b.kind === "strike" ? 0.6 : +boardWriteSeconds(b.text).toFixed(2);
        items.push({ text: b.text, kind: b.kind, at: +a.toFixed(3), dur, ...(b.target != null ? { target: b.target } : {}) });
        cues.push({ t: +a.toFixed(3), name: "chalk", gain: 0.55, dur });
        t0 = a + dur;
      }
    }
    // More pins on the investigation board still on screen, each tied to the pin it names (the first by default).
    const board = shots[shots.length - 1];
    if (line.pins?.length && board?.evidence) {
      const pins = board.pins as { caption: string; note?: string; at: number }[];
      const photos = board.photos as { pin: number; wiki?: string; query?: string; at: number }[];
      const want = ((board.need as { photos?: { wiki?: string; query?: string }[] } | undefined)?.photos ?? []);
      let t0 = ls + 0.2;
      for (const p of line.pins) {
        if (pins.length >= 12) break;
        const a = +Math.max(p.at ? at(i, p.at, t0) : t0, pins.length ? pins[pins.length - 1].at + 0.45 : 0).toFixed(3);
        const n = pins.push({ caption: p.caption, ...(p.note ? { note: p.note } : {}), at: a }) - 1;
        (board.links as [number, number][]).push([Math.min(p.link ?? 0, n - 1), n]);
        if (p.wiki || p.query) { photos.push({ pin: n, wiki: p.wiki, query: p.query, at: a }); want.push({ wiki: p.wiki, query: p.query }); }
        cues.push(board.desk ? { t: +(a + 0.1).toFixed(3), name: "paper", gain: 0.45, dur: 0.5 } : { t: +(a + 0.28).toFixed(3), name: "hit", gain: 0.5 });
        t0 = a + 0.6;
      }
      board.need = { photos: want };
    }
    // A chapter card sits on a picture; over a document, newspaper, chart, timeline or quiz card it would collide
    // with the card's own heading, so there the chapter only marks the video's chapters list.
    const firstShot = line.shots[0]?.type;
    const cardFirst = firstShot && ["document", "newspaper", "timeline", "bars", "line", "quiz"].includes(firstShot);
    if (line.chapter && cardFirst) chapterNo++;
    if (line.chapter && !cardFirst) {
      const k = chapterNo++;
      texts.push({ text: `${String(k).padStart(2, "0")} — ${line.chapter}`, style: "kicker", at: +(ls + 0.05).toFixed(3), until: +Math.max(ls + 2.2, Math.min(lineEnds[i], ls + 3.2)).toFixed(3), pos: "top", size: "m" });
      cues.push({ t: ls, name: "whoosh", gain: 0.6 });
    }
    line.texts.forEach(x => {
      const start = at(i, x.at, ls + 0.05);
      const nextStart = i + 1 < lineStarts.length ? lineStarts[i + 1] - 0.15 : duration - 0.25;
      const until = x.until ? endOf(i, x.until) ?? nextStart : nextStart;
      const text: Record<string, unknown> = { text: x.text, style: x.style, at: start, until: Math.max(start + 0.6, until) };
      for (const k of ["color", "pos", "size", "from", "to", "prefix", "suffix", "flash"] as const) if (x[k] !== undefined) text[k] = x[k];
      if (x.style === "counter" && text.to === undefined) text.to = Number(x.text.replace(/[^\d.]/g, "")) || 0;
      if (x.style === "kinetic") {
        // Each word of the phrase lands when the narrator says it (in order); words the line does not say follow on.
        const said = timings[i].words.map(w => w.w);
        let from = 0, last = start - 0.3;
        text.words = x.text.split(/\s+/).filter(Boolean).map(w => {
          const k = findWord(said, w, from);
          const tt = k >= 0 ? Math.max(lineStarts[i] + timings[i].words[k].s, last + 0.12) : last + 0.3;
          if (k >= 0) from = k + 1;
          last = tt;
          return { w, at: +Math.max(start, tt).toFixed(3) };
        });
        for (const w of text.words as { at: number }[]) cues.push({ t: w.at, name: "pop", gain: 0.22 });
        text.until = Math.max(text.until as number, (text.words as { at: number }[]).at(-1)!.at + 1.4);
      }
      if (x.strikeAt) text.strikeAt = at(i, x.strikeAt, start + 1);
      texts.push(text);
      if (x.style === "slam") cues.push({ t: start, name: x.flash ? "impact" : "hit", gain: x.flash ? 1.3 : 0.9 });
      if (x.style === "stamp") cues.push({ t: start + 0.1, name: "impact", gain: 1.1 });
      if (x.style === "counter") cues.push({ t: start, name: "count", gain: 0.6, dur: 0.9 });
      if (x.strikeAt) cues.push({ t: text.strikeAt as number, name: "hit", gain: 0.7 });
      if (x.flash) cues.push({ t: start + 0.01, name: "shimmer", gain: 0.9 });
    });
  });
  // Shots run back to back: each until the next one starts.
  shots.sort((a, b) => (a.start as number) - (b.start as number));
  if (shots.length) shots[0].start = intro;
  if (script.intro) {
    // The channel's opening: the host writes the name big at the board, underlines it, the tagline under it; then
    // the episode is born out of an ink blot.
    const name = { text: script.intro.name, kind: "logo", at: 0.9, dur: +Math.max(1.2, boardWriteSeconds(script.intro.name)).toFixed(2) };
    const board: { text: string; kind: string; at: number; dur: number }[] = [name];
    if (script.intro.tagline) board.push({ text: script.intro.tagline, kind: "line", at: +(name.at + name.dur + 0.35).toFixed(2), dur: +boardWriteSeconds(script.intro.tagline).toFixed(2) });
    shots.unshift({ type: "scene", start: 0, transition: "fade", lesson: true, intro: true, frame: { x: 0.5, y: 0.5, zoom: 1 }, bgId: OUTRO_BOARD_ID, draw: { kind: "classroom", time: "night" }, figures: [], labels: [], board });
    if (shots[1]) { shots[1].transition = "ink"; cues.push({ t: Math.max(0, (shots[1].start as number) - 0.4), name: "swell", gain: 0.5, dur: 0.7 }); }
    cues.push({ t: 0, name: "swell", gain: 0.6, dur: 2.4 });
    for (const b of board) cues.push({ t: b.at, name: "chalk", gain: 0.6, dur: b.dur });
    cues.push({ t: +(name.at + name.dur).toFixed(2), name: "impact", gain: 0.7 });
  }
  // The two boards: the host needs time to cross from the wall to the slate, so a line of chalk waits for him.
  for (const s of shots) if (s.duo) duoTrack(s, cues, true);
  // A lesson stays on screen until its last line is written and read; the next shot waits for it, and one that would
  // only flash between the board and the shot after it is dropped.
  for (let k = 0; k < shots.length; k++) {
    // The investigation board, like a lesson, stays until its last pin is up and has been seen.
    const pinned = shots[k].evidence ? (shots[k].pins as { caption: string; at: number }[]).map(p => ({ text: p.caption, at: p.at, dur: 0.9 })) : undefined;
    const chalk = shots[k].board as { text: string; at: number; dur: number }[] | undefined;
    // Both boards: whichever finishes last (chalk or pin) is the one read before the cut.
    const items = shots[k].duo ? [...(chalk ?? []), ...(pinned ?? [])] : pinned ?? chalk;
    if ((!shots[k].lesson && !shots[k].evidence) || !items?.length) continue;
    const last = shots[k].duo ? items.reduce((a, b) => (b.at + b.dur >= a.at + a.dur ? b : a)) : items[items.length - 1];
    const hold = +Math.min(duration - 0.25, Math.max(...items.map(b => b.at + b.dur)) + boardReadSeconds(last.text) + 1).toFixed(3);
    const moveCut = (from: number, to: number | null) => {
      const c = cues.findIndex(x => x.t === from && (x.name === "whoosh" || x.name === "whoosh-soft"));
      if (c < 0) return;
      if (to == null) cues.splice(c, 1);
      else cues[c] = { ...cues[c], t: to };
    };
    while (k + 1 < shots.length && (shots[k + 1].start as number) < hold) {
      const after = shots[k + 2], from = shots[k + 1].start as number;
      if (after && (after.start as number) < hold + 1.5 && !shots[k + 1].lesson) {
        // A chapter's ink page turn survives the shot it was on.
        if (shots[k + 1].transition === "ink" && after.type !== "quiz") after.transition = "ink";
        shots.splice(k + 1, 1); moveCut(from, null);
      }
      else {
        shots[k + 1].start = hold; moveCut(from, hold);
        // The next board of the same lesson: its lines are written once it is up.
        const next = shots[k + 1].board as { at: number; dur: number }[] | undefined;
        if (shots[k + 1].lesson && next?.length) {
          let t1 = hold + 0.6;
          for (const it of next) {
            const old = it.at;
            it.at = +Math.max(it.at, t1).toFixed(3);
            const c = cues.find(x => x.name === "chalk" && x.t === old);
            if (c) c.t = it.at;
            t1 = it.at + it.dur + 0.25;
          }
        }
        // An investigation board that has to wait: its pins come up once it is on screen, one after another, rather
        // than all at once when it appears (a continued board keeps the pins it already had).
        const nextPins = shots[k + 1].evidence && !shots[k + 1].continued ? shots[k + 1].pins as { at: number }[] : undefined;
        if (nextPins?.length) {
          let t2 = hold + 0.5;
          const photos = (shots[k + 1].photos ?? []) as { pin: number; at: number }[];
          nextPins.forEach((p, n) => {
            const old = p.at;
            p.at = +Math.max(p.at, t2).toFixed(3);
            const c = cues.find(x => x.name === "hit" && Math.abs(x.t - (old + 0.28)) < 1e-3);
            if (c) c.t = +(p.at + 0.28).toFixed(3);
            for (const ph of photos) if (ph.pin === n) ph.at = p.at;
            t2 = p.at + 0.45;
          });
        }
        break;
      }
    }
  }
  shots.forEach((s, k) => { s.end = k + 1 < shots.length ? shots[k + 1].start : duration; });
  if (!shots.length) shots.push({ type: "dark", start: 0, end: duration });
  // The two boards: where the host is, moment by moment (the runtime walks him between these places).
  for (const s of shots) if (s.duo) s.host = duoTrack(s, cues, false);
  // Which way each board reads (English channels write left to right): a person's photo then goes on the left.
  for (const s of shots) {
    if (!s.lesson && !s.evidence) continue;
    const words = [...((s.board ?? []) as { text: string }[]).map(b => b.text), ...((s.pins ?? []) as { caption: string; note?: string }[]).flatMap(p => [p.caption, p.note]), s.evTitle as string | undefined];
    if (boardDirection(words) !== "ltr") continue;
    s.dir = "ltr";
    for (const p of (s.photos ?? []) as { style?: string; x?: number }[]) if (p.style === "pinned" && typeof p.x === "number") p.x = +(1 - p.x).toFixed(3);
  }
  // Items cued on words late in a line must still be readable before the shot cuts away: bars and timeline nodes
  // that would land in the last moments are pulled earlier, evenly, and a trend line finishes before the cut.
  for (const s of shots) {
    const start = s.start as number, end = s.end as number;
    // The red pen finishes with time to read before the paper leaves.
    if (typeof s.markAt === "number" && s.markAt > end - 1.5) s.markAt = +Math.max(start + 0.9, end - 1.5).toFixed(3);
    for (const key of ["bars", "events"] as const) {
      const list = s[key] as { at: number }[] | undefined;
      if (!list?.length) continue;
      const n = list.length, step = Math.min(0.5, Math.max(0.2, (end - start - 1.6) / Math.max(1, n)));
      list.forEach((b, k) => {
        const cap = end - 1.3 - (n - 1 - k) * step;
        if (b.at > cap) b.at = +Math.max(start + 0.25 + k * step, cap).toFixed(3);
      });
    }
    if (s.endAt != null) s.endAt = Math.min(s.endAt as number, end - 0.6);
  }
  // Subtitles: the narration in short phrases, each on screen while it is spoken.
  let subs: CompiledPlan["subs"];
  if (script.subtitles ?? script.look === "illustrated") {
    subs = [];
    script.lines.forEach((_, i) => {
      const ws = timings[i].words;
      let k = 0;
      while (k < ws.length) {
        let e = k;
        while (e + 1 < ws.length && e - k < 7 && !(e - k >= 3 && /[.،,؛:!?؟…]$/.test(ws[e].w))) e++;
        const a = lineStarts[i] + ws[k].s, b = lineStarts[i] + ws[e].s + ws[e].d + 0.12;
        subs!.push({ a: +a.toFixed(3), b: +b.toFixed(3), text: ws.slice(k, e + 1).map(x => x.w).join(" ").replace(/[\u064B-\u0650\u0652]/g, "") });
        k = e + 1;
      }
    });
    for (let k = 0; k + 1 < subs.length; k++) subs[k].b = Math.min(subs[k].b, subs[k + 1].a - 0.02);
  }
  shots.forEach((s, k) => {
    if (s.need) needs.push({ shot: k, ...(s.need as object) });
    delete s.need;
  });
  const era = new Set(years.map(y => y.y)).size >= 2 ? { from: Math.min(...years.map(y => y.y)), to: Math.max(...years.map(y => y.y)), marks: years } : undefined;
  return { w, h, duration, lang: script.lang, grade: script.grade, look: script.look, lineStarts, shots, texts, cues: cues.filter(c => c.t >= 0 && c.t < duration).sort((a, b) => a.t - b.t), needs, ...(subs ? { subs } : {}), ...(era ? { era } : {}), ...(hush.length ? { hush } : {}), ...(sfx.length ? { sfx } : {}) };
}

/**
 * Word timings for a voice that gives none (Kokoro): the script's words are aligned to what a speech recogniser heard
 * (word keys, edit distance), matched words take the heard times, the rest are spread between their neighbours.
 */
export function timingsFromHeard(say: string, heard: { word: string; start: number; end: number }[], seconds: number): LineTiming {
  const words = say.split(/\s+/).filter(Boolean);
  const a = words.map(wordKey), b = heard.map(h => wordKey(h.word));
  const n = a.length, m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] || (a[i - 1] && b[j - 1] && (a[i - 1].startsWith(b[j - 1]) || b[j - 1].startsWith(a[i - 1]))) ? 0 : 1));
  const at: (number | null)[] = Array(n).fill(null), to: (number | null)[] = Array(n).fill(null);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    const same = d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] || (a[i - 1] && b[j - 1] && (a[i - 1].startsWith(b[j - 1]) || b[j - 1].startsWith(a[i - 1]))) ? 0 : 1);
    if (same) { at[i - 1] = heard[j - 1].start; to[i - 1] = heard[j - 1].end; i--; j--; }
    else if (d[i][j] === d[i - 1][j] + 1) i--;
    else j--;
  }
  // Unmatched words: shared out evenly between the nearest known times.
  const total = Math.max(seconds, 0.3);
  for (let k = 0; k < n; k++) {
    if (at[k] != null) continue;
    let p = k - 1; while (p >= 0 && at[p] == null) p--;
    let q = k + 1; while (q < n && at[q] == null) q++;
    const t0 = p >= 0 ? (to[p] ?? at[p]!) : 0.05, t1 = q < n ? at[q]! : total - 0.1;
    const span = q - p - 1;
    for (let r = p + 1; r < q; r++) {
      const s0 = t0 + ((t1 - t0) * (r - p - 1)) / span;
      at[r] = s0; to[r] = t0 + ((t1 - t0) * (r - p)) / span;
    }
    k = q - 1;
  }
  let last = 0;
  const out = words.map((w, k) => {
    const s = Math.min(Math.max(at[k] ?? 0, last), total);
    const e = Math.max(s + 0.08, Math.min(to[k] ?? s + 0.3, total));
    last = s;
    return { w, s: +s.toFixed(3), d: +(e - s).toFixed(3) };
  });
  return { words: out, seconds: +total.toFixed(2) };
}

/** Estimated word timings (no voice engine): Arabic ≈ 2.4 words/s, Latin ≈ 2.9. Each word by its letters. */
export function estimateTiming(say: string): LineTiming {
  const words = say.split(/\s+/).filter(Boolean);
  const perLetter = /[؀-ۿ]/.test(say) ? 0.085 : 0.07;
  let t = 0.1;
  const out = words.map(w => {
    const d = Math.max(0.18, wordKey(w).length * perLetter + 0.06);
    const r = { w, s: +t.toFixed(3), d: +d.toFixed(3) };
    t += d + (/[.،,؛…!?؟]$/.test(w) ? 0.28 : 0.04);
    return r;
  });
  return { words: out, seconds: +(t + 0.3).toFixed(2) };
}

/**
 * The sound-effect cues of an already compiled plan (its shots and texts carry their own times) — the same cues
 * compileCinema makes, for finishing a job whose voice timings were not kept.
 */
export function cuesOfPlan(page: { shots: Record<string, unknown>[]; texts: Record<string, unknown>[]; hush?: { t: number; dur: number }[]; sfx?: CompiledPlan["sfx"] }): CompiledPlan["cues"] {
  const cues: CompiledPlan["cues"] = [];
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  for (const shot of page.shots) {
    const start = shot.start as number;
    if (shot.intro) {
      const b = (shot.board ?? []) as { at: number; dur: number }[];
      cues.push({ t: 0, name: "swell", gain: 0.6, dur: 2.4 });
      if (b[0]) cues.push({ t: +(b[0].at + b[0].dur).toFixed(2), name: "impact", gain: 0.7 });
    }
    cues.push({ t: start, name: shot.transition === "flash" ? "whoosh" : "whoosh-soft", gain: 0.8 });
    if (shot.transition === "ink") cues.push({ t: Math.max(0, start - 0.4), name: "swell", gain: 0.5, dur: 0.7 });
    if (num(shot.markAt) != null) cues.push({ t: shot.markAt as number, name: "chalk", gain: 0.4, dur: 0.9 });
    if (shot.type === "globe" && shot.dive) cues.push({ t: start, name: "swell", gain: 0.7, dur: 3.2 });
    if (num(shot.arcsAt) != null) cues.push({ t: shot.arcsAt as number, name: "riser", gain: 0.55, dur: 2 });
    if (num(shot.pulseAt) != null) cues.push({ t: shot.pulseAt as number, name: "impact", gain: 0.9 });
    if (num(shot.cracksAt) != null) cues.push({ t: shot.cracksAt as number, name: "impact", gain: 0.8 });
    if (num(shot.shatterAt) != null) cues.push({ t: shot.shatterAt as number, name: "glitch", gain: 0.8 }, { t: (shot.shatterAt as number) + 0.02, name: "impact", gain: 1.2 });
    if (num(shot.fillAt) != null) cues.push({ t: (shot.fillAt as number) - 1.6, name: "swell", gain: 0.6, dur: 1.6 }, { t: shot.fillAt as number, name: "shimmer", gain: 0.8 });
    if (shot.type === "launch") cues.push({ t: start + 0.2, name: "riser", gain: 0.8, dur: 2.2 });
    if (shot.type === "newspaper") cues.push({ t: start + 0.85, name: "impact", gain: 0.9 });
    if (num(shot.highlightAt) != null) cues.push({ t: shot.highlightAt as number, name: "whoosh-soft", gain: 0.5 });
    if (num(shot.stampAt) != null) cues.push({ t: (shot.stampAt as number) + 0.12, name: "impact", gain: 1.2 });
    if (num(shot.redactAt) != null) cues.push({ t: shot.redactAt as number, name: "glitch", gain: 0.5 });
    for (const ev of (shot.events as { at: number }[] | undefined) ?? []) cues.push({ t: ev.at, name: "pop", gain: 0.7 });
    for (const b of (shot.bars as { at: number }[] | undefined) ?? []) cues.push({ t: b.at, name: "whoosh-soft", gain: 0.45 });
    if (shot.type === "scene" && shot.evidence) {
      for (const p of ((shot.pins ?? []) as { at: number }[])) cues.push(shot.desk ? { t: +(p.at + 0.1).toFixed(3), name: "paper", gain: 0.45, dur: 0.5 } : { t: +(p.at + 0.28).toFixed(3), name: "hit", gain: 0.5 });
      // The two boards: the slate's chalk too.
      if (shot.duo) for (const b of ((shot.board ?? []) as { at: number; dur: number }[])) cues.push({ t: b.at, name: "chalk", gain: 0.55, dur: b.dur });
    } else if (shot.type === "scene") {
      for (const p of ((shot.photos ?? []) as { at: number; pin?: boolean }[])) { cues.push({ t: p.at, name: "whoosh-soft", gain: 0.5 }); if (p.pin) cues.push({ t: +(p.at + 0.32).toFixed(3), name: "hit", gain: 0.55 }); }
      for (const l of ((shot.labels ?? []) as { at: number; kind: string; text: string }[])) cues.push(l.kind === "chalk" ? { t: l.at, name: "chalk", gain: 0.55, dur: chalkSeconds(l.text) } : { t: l.at, name: l.kind === "stamp" ? "impact" : "pop", gain: l.kind === "stamp" ? 0.9 : 0.45 });
      for (const b of ((shot.board ?? []) as { at: number; dur: number }[])) cues.push({ t: b.at, name: "chalk", gain: 0.55, dur: b.dur });
      for (const f of ((shot.figures ?? []) as { at: number; pose: string; sayAt?: number }[])) {
        if (f.at > start + 0.05) cues.push({ t: f.at, name: "whoosh-soft", gain: 0.4 });
        if (f.pose === "shock") cues.push({ t: f.at + 0.15, name: "hit", gain: 0.6 });
        if (f.sayAt != null) cues.push({ t: f.sayAt, name: "pop", gain: 0.35 });
      }
    }
    if (shot.type === "line") cues.push({ t: start + 0.3, name: "riser", gain: 0.45, dur: Math.max(1, ((shot.endAt as number) ?? start + 2) - start - 0.3) });
  }
  for (const x of page.texts) if (x.style === "kicker" && /^\d\d — /.test(String(x.text))) cues.push({ t: +((x.at as number) - 0.05).toFixed(3), name: "whoosh", gain: 0.6 });
  for (const x of page.texts) for (const w of (x.words as { at: number }[] | undefined) ?? []) cues.push({ t: w.at, name: "pop", gain: 0.22 });
  for (const h of page.hush ?? []) cues.push({ t: h.t, name: "hush", dur: h.dur });
  for (const x of page.sfx ?? []) cues.push({ ...x });
  return cues.sort((a, b) => a.t - b.t);
}
