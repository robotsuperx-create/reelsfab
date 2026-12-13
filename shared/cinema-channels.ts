/**
 * The studio's story channels (owner, 13 Dec 2026): everything needed to make and publish their episodes and shorts
 * without asking again — the series that writes them, the brand at the board, the YouTube channel and its handle,
 * the description and hashtags every upload carries, when shorts go out, and where the brand images live.
 * «عمق» is live; the others are ready in the studio and wait for their YouTube channels to be created.
 */
import { CHANNEL_BRAND, type CinemaSeries } from "./cinema-series";

export type ChannelPlatforms = {
  youtube?: { handle: string; url: string; channelId?: string; studioUrl?: string };
  instagram?: { handle: string; url: string };
  tiktok?: { handle: string; url: string };
};

export type CinemaChannel = {
  slug: string;
  series: CinemaSeries;
  /** Name shown on the platforms (the board writes CHANNEL_BRAND's name). */
  displayName: string;
  language: "ar" | "en";
  status: "live" | "ready";
  look: "illustrated" | "boards-photos" | "boards";
  /** The channel's About text. */
  about: string;
  platforms: ChannelPlatforms;
  hashtags: string[];
  /** Tail of every short's description: {title} is the full episode's title, {url} its link. */
  shortTail: string;
  /** Brand images, relative to the studio's output folder on the owner's PC (avatar square, banner 2560×424). */
  brand?: { avatar: string; banner: string };
  publishing: {
    timezone: string;
    /** Local times at which shorts go out, one per slot, never several at once. */
    shortsAt: string[];
    /** A new full episode every N days. */
    episodeEveryDays: number;
    madeForKids: false;
    category: "Education" | "Entertainment" | "News & Politics";
  };
  /** Topics to start from. */
  topics: string[];
};

const shortsSlots = { timezone: "Africa/Casablanca", shortsAt: ["13:00", "16:00", "19:00"], episodeEveryDays: 5, madeForKids: false as const };

export const CINEMA_CHANNELS: CinemaChannel[] = [
  {
    slug: "omq",
    series: "story",
    displayName: "عمق OMQ",
    language: "ar",
    status: "live",
    look: "illustrated",
    about: "عمق قناة وثائقية عربية تروي القصة الكاملة، من جذورها الأولى حتى ما يجري اليوم.\n\nلا نتوقف عند الخبر العاجل، بل نعود إلى البدايات: الناس الذين صنعوا الأحداث، والقرارات التي غيّرت مصير شعوب، والحدود التي رُسمت على الخرائط.\n\nفي كل حلقة قصة واحدة تُروى بهدوء ووضوح، بخرائط مرسومة باليد، وصور من الأرشيف، ورسوم توضيحية، وسبورة تشرح ما يصعب فهمه.\n\nأولى قصصنا: القصة الكاملة لإيران.\n\nاشترك وفعّل الجرس حتى لا تفوتك القصة التالية.",
    platforms: {
      youtube: { handle: "@omqarabic", url: "https://www.youtube.com/@omqarabic", channelId: "UCwujWXpIetZ076vx1ZmeJRA", studioUrl: "https://studio.youtube.com/channel/UCwujWXpIetZ076vx1ZmeJRA" },
    },
    hashtags: ["#عمق", "#تاريخ", "#إيران"],
    shortTail: "القصة الكاملة في حلقة «{title}»: {url} #إيران #عمق #تاريخ #shorts",
    brand: { avatar: "brand/omq/avatar.jpg", banner: "brand/omq/banner.jpg" },
    publishing: { ...shortsSlots, category: "Education" },
    topics: ["هيهات منّا الذلّة: القصة الكاملة لإيران (الجزء الأول)", "هيهات منّا الذلّة: القصة الكاملة لإيران (الجزء الثاني)", "محور المقاومة"],
  },
  {
    slug: "case-board",
    series: "crime",
    displayName: "Case Board",
    language: "en",
    status: "ready",
    look: "boards-photos",
    about: "Famous crimes and unsolved cases, pinned clue by clue on the board. Every episode lays out the people, the timeline and the evidence — and lets you judge the theories yourself.",
    platforms: {},
    hashtags: ["#truecrime", "#unsolved", "#mystery"],
    shortTail: "Full case: \"{title}\" {url} #truecrime #unsolved #shorts",
    publishing: { ...shortsSlots, category: "Entertainment" },
    topics: ["The Zodiac Killer: the ciphers that took 51 years", "D. B. Cooper: the only unsolved hijacking in US history", "The Isabella Stewart Gardner Museum heist", "The disappearance of Flight MH370", "Jack the Ripper: what the police files actually say"],
  },
  {
    slug: "rise-and-ruin",
    series: "business",
    displayName: "Rise & Ruin",
    language: "en",
    status: "ready",
    look: "boards-photos",
    about: "How companies are built, and how they fall. One company per episode: the founders, the decisive moments, the numbers, and the lessons — on the board.",
    platforms: {},
    hashtags: ["#business", "#casestudy", "#startup"],
    shortTail: "Full story: \"{title}\" {url} #business #casestudy #shorts",
    publishing: { ...shortsSlots, category: "Education" },
    topics: ["Enron: the smartest guys in the room", "Nokia: how the king of phones lost everything", "FTX: the collapse of a crypto empire in ten days", "Theranos: the blood test that never worked", "Blockbuster vs Netflix: the deal they refused"],
  },
  {
    slug: "money-atlas",
    series: "money",
    displayName: "Money Atlas",
    language: "en",
    status: "ready",
    look: "boards-photos",
    about: "How money really works: inflation, banks, currencies and crises, one mechanism per episode, explained on the board with the real stories behind them.",
    platforms: {},
    hashtags: ["#money", "#economics", "#finance"],
    shortTail: "Full episode: \"{title}\" {url} #money #economics #shorts",
    publishing: { ...shortsSlots, category: "Education" },
    topics: ["Why prices never go back down", "Weimar 1923: when money became worthless", "How a bank run happens in 48 hours", "Why the world trusts the dollar", "What actually happens when a country prints money"],
  },
  {
    slug: "mind-board",
    series: "mind",
    displayName: "Mind Board",
    language: "en",
    status: "ready",
    look: "boards",
    about: "One idea from psychology per episode, tested against the studies — what holds, what doesn't, and one small thing to try this week.",
    platforms: {},
    hashtags: ["#psychology", "#selfimprovement", "#habits"],
    shortTail: "Full episode: \"{title}\" {url} #psychology #selfimprovement #shorts",
    publishing: { ...shortsSlots, category: "Education" },
    topics: ["Why we procrastinate on what matters most", "The marshmallow test: what it really showed", "Habits: the 2-minute rule tested", "Why we remember insults and forget praise", "Willpower is not a muscle: the replication crisis"],
  },
  {
    slug: "lost-files",
    series: "mystery",
    displayName: "Lost Files",
    language: "en",
    status: "ready",
    look: "boards",
    about: "History's unsolved cases: what the sources say, what they don't, and the most likely answer — clue by clue on the board.",
    platforms: {},
    hashtags: ["#history", "#mystery", "#unsolved"],
    shortTail: "Full file: \"{title}\" {url} #history #mystery #shorts",
    publishing: { ...shortsSlots, category: "Education" },
    topics: ["The lost colony of Roanoke", "The Voynich manuscript", "What happened to the Library of Alexandria", "The Dyatlov Pass incident", "The Mary Celeste: a ship found with no one aboard"],
  },
  {
    slug: "codworld-academy",
    series: "codworld",
    displayName: "أكاديمية CODWorld",
    language: "ar",
    status: "ready",
    look: "boards",
    about: "دروس بالدارجة لتجار الدفع عند الاستلام في المغرب: التأكيد، الروتور، اختيار المنتج، الإعلانات، شركات التوصيل، والربح الحقيقي في كل طلبية — على السبورة، خطوة بخطوة.",
    platforms: {},
    hashtags: ["#CODWorld", "#التجارة_الإلكترونية", "#المغرب"],
    shortTail: "الدرس الكامل: «{title}» {url} #CODWorld #التجارة_الإلكترونية #shorts",
    publishing: { ...shortsSlots, category: "Education" },
    topics: ["علاش الكونفيرماسيون ديالك ناقصة وكيفاش تطلعها", "الروتور: شحال كيكلفك بصح وكيفاش تنقصو", "كيفاش تحسب الربح الحقيقي فكل كوموند", "اختيار المنتج: خمس علامات قبل ما تشري الستوك", "شركات التوصيل: كيفاش تختار وتفاوض على الثمن"],
  },
];

export const channelBySlug = (slug: string) => CINEMA_CHANNELS.find(c => c.slug === slug);
export const channelOfSeries = (series: CinemaSeries) => CINEMA_CHANNELS.find(c => c.series === series);

/** The board's name and tagline for a channel (the same words its opening and closing write). */
export const boardBrand = (c: CinemaChannel) => CHANNEL_BRAND[c.series];

/** A short's description: its own text, then the channel's tail pointing to the full episode. */
export function shortDescription(c: CinemaChannel, text: string, episode: { title: string; url: string }) {
  return `${text.trim()} ${c.shortTail.replace("{title}", episode.title).replace("{url}", episode.url)}`.trim();
}

/**
 * The next free publishing slots for a channel's shorts, in its timezone, from a moment on: one short per slot,
 * so a batch is spread over the day instead of going out at once. Returns ISO local times "YYYY-MM-DDTHH:mm".
 */
export function nextShortSlots(c: CinemaChannel, count: number, from: Date, taken: string[] = []) {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: c.publishing.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const parts = Object.fromEntries(fmt.formatToParts(from).map(p => [p.type, p.value]));
  const nowLocal = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
  const out: string[] = [];
  const day = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  for (let d = 0; out.length < count && d < 366; d++) {
    const date = new Date(day.getTime() + d * 86_400_000).toISOString().slice(0, 10);
    for (const t of c.publishing.shortsAt) {
      const slot = `${date}T${t}`;
      if (slot > nowLocal && !taken.includes(slot) && out.length < count) out.push(slot);
    }
  }
  return out;
}
