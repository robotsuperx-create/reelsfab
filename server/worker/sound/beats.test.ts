import { describe, expect, it } from "vitest";
import { defaultMontageSpec, montageTimeline } from "../../../shared/montage";
import { BEAT_SR, onsetEnvelope, snapToBeats, trackBeats } from "./beats";

/** A synthetic drum loop: short decaying clicks every `period` seconds over quiet noise. */
function clicks(bpm: number, seconds: number) {
  const x = new Float32Array(BEAT_SR * seconds);
  let seed = 7;
  for (let i = 0; i < x.length; i++) { seed = (seed * 16807) % 2147483647; x[i] = ((seed / 2147483647) - 0.5) * 0.01; }
  const period = 60 / bpm;
  for (let t = 0.25; t < seconds; t += period) {
    const at = Math.floor(t * BEAT_SR);
    for (let k = 0; k < 400 && at + k < x.length; k++) x[at + k] += Math.sin(k * 0.3) * Math.exp(-k / 60);
  }
  return x;
}

describe("beat tracking", () => {
  it("finds the tempo and the beats of a click track", () => {
    const { bpm, beats } = trackBeats(onsetEnvelope(clicks(120, 20)));
    expect(Math.abs(bpm - 120)).toBeLessThan(4);
    // beats sit on the clicks (0.25 + k·0.5)
    const off = beats.slice(2, 12).map(b => Math.abs(((b - 0.25) / 0.5) - Math.round((b - 0.25) / 0.5)) * 0.5);
    expect(Math.max(...off)).toBeLessThan(0.05);
  });
  it("moves montage cuts onto beats", () => {
    const spec = defaultMontageSpec({
      segments: [1.8, 2.3, 1.6, 2.1].map((d, k) => ({ id: `s${k}`, kind: "image" as const, src: "/x.jpg", duration: d, motion: "slow_push" as const })),
      transition: { type: "none", duration: 0.1 },
    });
    const beats = Array.from({ length: 40 }, (_, k) => +(k * 0.5).toFixed(2));
    const snapped = snapToBeats(spec, beats);
    const { starts } = montageTimeline(snapped);
    for (const s of starts.slice(1)) expect(Math.abs(s / 0.5 - Math.round(s / 0.5))).toBeLessThan(0.15);
  });
});
