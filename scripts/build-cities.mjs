/**
 * Builds server/data/cities.json, the gazetteer the cinema maps place their cities with, from GeoNames' cities
 * (npm "all-the-cities", installed outside the app). Kept: every city of 20 000+ people, every place of 1 000+ in the
 * Middle East and North Africa, plus a few sites that are no town (nuclear plants, air bases, straits).
 * Usage: node scripts/build-cities.mjs <path to node_modules/all-the-cities>
 */
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const all = require(process.argv[2]);
const ME = new Set("IR IQ SY LB IL PS JO SA YE OM AE QA BH KW TR EG LY SD AF PK AZ AM GE CY TN DZ MA MR ER DJ SO ET".split(" "));
const fold = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’'`ʿʾ]/g, "").toLowerCase().trim();
const out = [];
for (const c of all) {
  if (!(c.population >= 20000 || (ME.has(c.country) && c.population >= 1000))) continue;
  const alts = (c.altName || "").split(",").map(s => s.trim()).filter(s => /^[A-Za-z][A-Za-z .'-]{1,40}$/.test(s) && fold(s) !== fold(c.name)).slice(0, 4);
  const [lon, lat] = c.loc.coordinates;
  out.push([c.name, c.country, +lat.toFixed(4), +lon.toFixed(4), c.population, ...alts]);
}
// Sites that are not towns, and capitals GeoNames lists under another name.
const SITES = [
  ["Washington", "US", 38.9072, -77.0369, 700000, "Washington DC", "Washington D.C."],
  ["Fordow", "IR", 34.884, 50.996, 0, "Fordo", "Fordow enrichment plant"],
  ["Natanz", "IR", 33.5133, 51.9161, 0],
  ["Natanz enrichment plant", "IR", 33.724, 51.727, 0, "Natanz facility"],
  ["Isfahan nuclear site", "IR", 32.59, 51.83, 0, "Isfahan uranium conversion facility"],
  ["Arak heavy water reactor", "IR", 34.373, 49.241, 0, "Khondab"],
  ["Bushehr nuclear plant", "IR", 28.829, 50.886, 0],
  ["Strait of Hormuz", "IR", 26.57, 56.25, 0, "Hormuz"],
  ["Kharg Island", "IR", 29.24, 50.31, 0, "Kharg"],
  ["Bab el-Mandeb", "YE", 12.58, 43.33, 0, "Bab al-Mandab"],
  ["Ain al-Asad Air Base", "IQ", 33.785, 42.441, 0, "Ain al-Asad", "Al Asad Airbase"],
  ["Al Udeid Air Base", "QA", 25.117, 51.315, 0, "Al Udeid"],
  ["Nevatim Air Base", "IL", 31.208, 35.012, 0, "Nevatim"],
  ["Dimona nuclear reactor", "IL", 31.001, 35.144, 0, "Negev Nuclear Research Center"],
];
out.push(...SITES);
writeFileSync(new URL("../server/data/cities.json", import.meta.url), JSON.stringify(out));
console.log(out.length, "places");
