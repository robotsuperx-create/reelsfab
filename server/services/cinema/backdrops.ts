/**
 * Prepares the code-painted backdrops of a compiled plan for the page: map highlights become the world atlas's
 * country ids, and maps get short Arabic country names to letter by hand.
 */
import countries from "i18n-iso-countries";
import { countryInfo } from "../code-maps";
import { cityInfo } from "./cities";

/** Short spoken names where the official one is long ("المملكة العربية السعودية" → "السعودية"). */
const SHORT_AR: Record<string, string> = {
  SA: "السعودية", AE: "الإمارات", US: "أمريكا", GB: "بريطانيا", IR: "إيران", IL: "إسرائيل", PS: "فلسطين", SY: "سوريا", YE: "اليمن",
  RU: "روسيا", CN: "الصين", EG: "مصر", MA: "المغرب", DZ: "الجزائر", TN: "تونس", LY: "ليبيا", SD: "السودان", SS: "جنوب السودان",
  JO: "الأردن", LB: "لبنان", IQ: "العراق", KW: "الكويت", QA: "قطر", BH: "البحرين", OM: "عُمان", TR: "تركيا", ER: "إريتريا",
  DJ: "جيبوتي", SO: "الصومال", ET: "إثيوبيا", AF: "أفغانستان", PK: "باكستان", CY: "قبرص", GR: "اليونان", AZ: "أذربيجان",
  AM: "أرمينيا", GE: "جورجيا", TM: "تركمانستان", UZ: "أوزبكستان", IN: "الهند", FR: "فرنسا", DE: "ألمانيا", IT: "إيطاليا",
  ES: "إسبانيا", UA: "أوكرانيا", MR: "موريتانيا", ML: "مالي", NE: "النيجر", TD: "تشاد", KE: "كينيا",
};

type Shot = Record<string, unknown> & { draw?: { kind: string; highlight?: { country: string; color?: string }[] } };

export function prepareDrawnBackdrops<P extends { shots: Record<string, unknown>[]; countryNames?: Record<string, string> }>(plan: P): P {
  let maps = false;
  for (const s of plan.shots as Shot[]) {
    const d = s.draw;
    if (!d || d.kind !== "map") continue;
    maps = true;
    // Shots that share one place share its draw object: convert it once.
    if ((d as Record<string, unknown>).prepared) continue;
    (d as Record<string, unknown>).prepared = true;
    (d as Record<string, unknown>).highlight = (d.highlight ?? []).flatMap((h): { id: string; color?: string }[] => {
      if (!h.country) return [];
      const c = countryInfo(h.country);
      return c ? [{ id: c.id, color: h.color }] : [];
    });
    // Cities and arrows are placed from real coordinates, never guessed: unknown names are left out.
    const m = d as Record<string, unknown> & { cities?: { name: string; ar?: string; lat?: number; lon?: number }[]; arrows?: { from: string; to: string; color?: string }[] };
    if (m.cities) m.cities = m.cities.flatMap(c => {
      const g = c.lat != null && c.lon != null ? { lat: c.lat, lon: c.lon } : cityInfo(c.name);
      return g ? [{ name: c.name, ar: c.ar ?? c.name, lat: g.lat, lon: g.lon }] : [];
    });
    if (m.arrows) {
      const where = (v: string): [number, number] | null => {
        const named = (m.cities ?? []).find(c => c.name === v || c.ar === v);
        if (named?.lat != null) return [named.lon!, named.lat];
        const c = cityInfo(v) ?? countryInfo(v);
        return c ? [c.lon, c.lat] : null;
      };
      (m as Record<string, unknown>).arrows = m.arrows.flatMap(a => {
        const f = where(a.from), t = where(a.to);
        return f && t ? [{ from: f, to: t, color: a.color }] : [];
      });
    }
  }
  if (maps && !plan.countryNames) {
    const names: Record<string, string> = {};
    for (const [a2, num] of Object.entries(countries.getAlpha2Codes()).map(([a2]) => [a2, countries.alpha2ToNumeric(a2)] as const)) {
      if (!num) continue;
      names[num] = SHORT_AR[a2] ?? countries.getName(a2, "ar") ?? "";
    }
    plan.countryNames = names;
  }
  return plan;
}
