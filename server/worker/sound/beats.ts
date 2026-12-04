/**
 * Beat tracking for montage cuts, written from the classic method (onset strength → tempo by autocorrelation →
 * best-phase beat grid, refined to the nearest onset peak). Pure numbers in, beat times out; ffmpeg only decodes.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { MontageSpec } from "../../../shared/montage";
import { MIN_SEGMENT_SECONDS, montageTimeline, segmentDuration } from "../../../shared/montage";

const run = promisify(execFile);
export const BEAT_SR = 11025;
const HOP = 256;

/** Mono float samples at 11 kHz (enough for rhythm), at most `maxSec` seconds. */
export async function decodeMono(file: string, maxSec = 600) {
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", file, "-t", String(maxSec), "-ac", "1", "-ar", String(BEAT_SR), "-f", "f32le", "-"], { encoding: "buffer", maxBuffer: 1024 * 1024 * 1024 });
  const buf = stdout as unknown as Buffer;
  return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4));
}

/** Onset strength: positive change of log energy in four frequency bands (cheap spectral flux), per hop. */
export function onsetEnvelope(x: Float32Array) {
  const frames = Math.max(0, Math.floor((x.length - 1024) / HOP));
  const env = new Float32Array(frames);
  // One-pole filters split the signal into rough bands; flux per band catches kicks, snares and hats alike.
  const bands = [0.06, 0.18, 0.4, 0.85];
  const state = bands.map(() => 0);
  const prev = bands.map(() => 0);
  let i = 0;
  for (let f = 0; f < frames; f++) {
    const e = bands.map(() => 0);
    for (let k = 0; k < HOP; k++, i++) {
      const v = x[i] ?? 0;
      let lo = v;
      bands.forEach((a, b) => {
        state[b] += a * (lo - state[b]);
        const band = b === 0 ? state[b] : lo - state[b];
        e[b] += band * band;
        lo = state[b];
      });
    }
    let flux = 0;
    e.forEach((v, b) => {
      const l = Math.log1p(1000 * v);
      flux += Math.max(0, l - prev[b]);
      prev[b] = l;
    });
    env[f] = flux;
  }
  // Remove the slow trend so loud passages do not dominate.
  const out = new Float32Array(frames);
  const win = 16;
  let sum = 0;
  for (let f = 0; f < frames; f++) {
    sum += env[f] - (f >= win ? env[f - win] : 0);
    out[f] = Math.max(0, env[f] - sum / Math.min(win, f + 1));
  }
  // The first frames only measure the jump from silence to the signal.
  out.fill(0, 0, Math.min(frames, 6));
  return out;
}

/** Beats from an onset envelope: tempo by autocorrelation (70–180 BPM, mild preference near 115), best phase. */
export function trackBeats(env: Float32Array, rate = BEAT_SR / HOP) {
  const n = env.length;
  if (n < rate * 4) return { bpm: 0, beats: [] as number[] };
  const minLag = Math.floor((60 / 180) * rate), maxLag = Math.ceil((60 / 70) * rate);
  let bestLag = minLag, bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = lag; i < n; i++) s += env[i] * env[i - lag];
    const bpm = (60 * rate) / lag;
    s *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 115) / 0.9, 2));
    if (s > bestScore) { bestScore = s; bestLag = lag; }
  }
  // Phase from the first eight beats only (an integer lag drifts over a long track); each tap takes the strongest
  // onset within ±1 frame.
  let bestPhase = 0, phaseScore = -Infinity;
  for (let p = 0; p < bestLag; p++) {
    let s = 0;
    for (let m = 0; m < 8; m++) {
      const i = p + m * bestLag;
      if (i >= n) break;
      s += Math.max(env[i], env[i - 1] ?? 0, env[i + 1] ?? 0);
    }
    if (s > phaseScore) { phaseScore = s; bestPhase = p; }
  }
  // Follow the music: each next beat is looked for one period after the last one, within ±20 %, at the strongest
  // onset; the period itself is a running average, so a fractional tempo does not drift off the grid.
  const beats: number[] = [];
  const win = Math.max(1, Math.round(bestLag * 0.2));
  let period = bestLag;
  let k = bestPhase;
  for (let j = Math.max(0, k - win); j <= Math.min(n - 1, k + win); j++) if (env[j] > env[k]) k = j;
  let last = -1;
  while (k < n) {
    beats.push(+(k / rate).toFixed(3));
    if (last >= 0) period = period * 0.8 + (k - last) * 0.2;
    last = k;
    const want = Math.round(k + period);
    if (want >= n) break;
    let best = want, peak = -1;
    for (let j = Math.max(k + 1, want - win); j <= Math.min(n - 1, want + win); j++) {
      // Prefer peaks near the expected time when strengths are similar.
      const v = env[j] * (1 - 0.3 * Math.abs(j - want) / win);
      if (v > peak) { peak = v; best = j; }
    }
    k = peak > 0 ? best : want;
  }
  const spans = beats.slice(1).map((b, i) => b - beats[i]).sort((a, b) => a - b);
  const med = spans[Math.floor(spans.length / 2)] || bestLag / rate;
  return { bpm: +(60 / med).toFixed(1), beats };
}

export async function detectBeats(file: string) {
  return trackBeats(onsetEnvelope(await decodeMono(file)));
}

/**
 * Moves every cut of the montage onto a beat: each boundary goes to the nearest beat (or every 2nd beat for slow
 * edits) as long as no segment becomes shorter than the minimum or longer than its clip allows. Images stretch;
 * video segments move their out point inside the clip.
 */
export function snapToBeats(spec: MontageSpec, beats: number[], clipLengths: (number | null)[] = []): MontageSpec {
  if (beats.length < 4 || spec.segments.length < 2) return spec;
  const { durations, transition } = montageTimeline(spec);
  const step = beats.length > 1 ? beats[1] - beats[0] : 0.5;
  const avg = durations.reduce((a, d) => a + d, 0) / durations.length;
  const every = avg / step > 6 ? 2 : 1;
  const grid = beats.filter((_, k) => k % every === 0);
  const segments = spec.segments.map(s => ({ ...s }));
  let cursor = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const start = i === 0 ? 0 : cursor - transition;
    const want = start + durations[i];
    if (i === segments.length - 1) { cursor = want; break; }
    // A cut lands at the end of this segment minus the transition: that is the moment to put on the beat.
    const cutWant = want - transition / 2;
    const near = grid.reduce((b, t) => (Math.abs(t - cutWant) < Math.abs(b - cutWant) ? t : b), grid[0]);
    let d = near + transition / 2 - start;
    const maxD = seg.kind === "video" ? Math.max(MIN_SEGMENT_SECONDS, ((clipLengths[i] ?? seg.out + 2) - seg.in)) : 60;
    if (d < Math.max(MIN_SEGMENT_SECONDS, transition + 0.3) || d > maxD || Math.abs(d - durations[i]) > step * every * 0.75) d = durations[i];
    if (seg.kind === "image") seg.duration = +d.toFixed(3);
    else seg.out = +(seg.in + d).toFixed(3);
    cursor = start + segmentDuration(seg);
  }
  return { ...spec, segments };
}
