/**
 * What the voice actually reads: the line fully vowelled ("speak", written by the vowelling pass) with the studio's
 * pronunciation list on top (tools/cinema/pronounce.json: names and foreign words the voice gets wrong, written the
 * way they must sound). The screen keeps showing "say".
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const HARAKAT = /[\u064B-\u0652\u0670\u0640]/g;
const bare = (w: string) => w.replace(HARAKAT, "").replace(/[إأآ]/g, "ا");
let list: Map<string, string> | null = null;

function lexicon() {
  if (list) return list;
  list = new Map();
  try {
    const raw = JSON.parse(readFileSync(join(process.cwd(), "tools/cinema/pronounce.json"), "utf8")) as Record<string, string>;
    // Keys learnt with their punctuation ("Isdalen.") would never match: a word is looked up without it.
    for (const [k, v] of Object.entries(raw)) list.set(bare(k).replace(/^[«"(]+|[.،,؛:!?؟…»")]+$/gu, ""), v);
  } catch { /* no list: the vowelled line as it is */ }
  return list;
}

/** One line as the voice should read it. */
export function voiceText(line: { say: string; speak?: string }) {
  const text = line.speak?.trim() || line.say;
  const lex = lexicon();
  if (!lex.size) return text;
  return text.split(/(\s+)/).map(tok => {
    if (/^\s+$/.test(tok)) return tok;
    const m = tok.match(/^([«"(]*)(.*?)([.،,؛:!?؟…»")]*)$/u);
    if (!m) return tok;
    const [, pre, core, post] = m;
    const key = bare(core);
    // A name may carry a joined prefix: و، ف، ب، ل (and "ال" is part of the listed form when it belongs).
    if (lex.has(key)) return pre + lex.get(key) + post;
    const p = key.match(/^(و|ف|ب|ل|وب|ول|فب)(.+)$/u);
    if (p && lex.has(p[2])) return pre + p[1] + lex.get(p[2]) + post;
    return tok;
  }).join("");
}
