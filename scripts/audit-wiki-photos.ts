/**
 * Audits the Wikipedia photos cached in the library: a photo whose page title does not carry the name it was asked
 * for (a search that came back with a related article's picture — an emblem instead of a person) is removed, so the
 * next episode searches again. Usage: tsx scripts/audit-wiki-photos.ts [--dry]
 */
import "dotenv/config";
import { sql } from "drizzle-orm";
import { assets } from "../drizzle/schema";
import { requireDb } from "../server/db";

const dry = process.argv.includes("--dry");
const fold = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ");
const same = (want: string, got: string) => {
  const w = fold(want).split(/\s+/).filter(x => x.length >= 3 && !["the", "and", "of"].includes(x));
  const g = fold(got);
  return !w.length || w.filter(x => g.includes(x)).length >= Math.max(1, Math.ceil(w.length * 0.6));
};
const db = await requireDb();
const rows = await db.select().from(assets).where(sql`${assets.meta}->>'source' = 'wikipedia'`);
let bad = 0;
for (const r of rows) {
  const m = (r.meta ?? {}) as { query?: string; credit?: string };
  const got = (m.credit ?? "").replace(/^.*Commons:\s*/, "");
  if (!m.query || !got || same(m.query, got)) continue;
  bad++;
  console.log(`✗ asked «${m.query}» → got «${got}»${dry ? "" : " — removed"}`);
  if (!dry) await db.delete(assets).where(sql`${assets.id} = ${r.id}`);
}
console.log(`${rows.length} Wikipedia photos checked, ${bad} wrong`);
process.exit(0);
