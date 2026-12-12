/**
 * Where a city or site is, for the cinema maps: GeoNames' cities (server/data/cities.json, built by
 * scripts/build-cities.mjs) looked up by name or alternate name, the most populous match first.
 */
import { readFileSync } from "node:fs";

type Row = [string, string, number, number, number, ...string[]];
let index: Map<string, Row[]> | null = null;
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’'`ʿʾ]/g, "").replace(/\s*,.*$/, "").toLowerCase().trim();

function load() {
  if (index) return index;
  index = new Map();
  const rows = JSON.parse(readFileSync(new URL("../../data/cities.json", import.meta.url), "utf8")) as Row[];
  for (const r of rows) for (const n of [r[0], ...r.slice(5)] as string[]) {
    const k = fold(n);
    const list = index.get(k) ?? [];
    list.push(r);
    index.set(k, list);
  }
  for (const list of index.values()) list.sort((a, b) => (b[4] || 1e9 * +(b[4] === 0)) - (a[4] || 1e9 * +(a[4] === 0)));
  return index;
}

/** A city or site by its English name ("Tehran", "Natanz", "Strait of Hormuz"); a country code narrows it ("Tripoli, LB"). */
export function cityInfo(name: string): { name: string; country: string; lat: number; lon: number } | null {
  const [base, cc] = name.split(",").map(s => s.trim());
  const list = load().get(fold(base));
  if (!list?.length) return null;
  const r = (cc ? list.find(x => x[1] === cc.toUpperCase()) : null) ?? list[0];
  return { name: r[0], country: r[1], lat: r[2], lon: r[3] };
}
