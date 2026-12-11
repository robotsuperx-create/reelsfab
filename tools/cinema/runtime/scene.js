/**
 * Illustrated scenes: a drawn background (re-framed per shot with a slow camera), the studio's own characters drawn
 * in ink and acting on it (poses, blinking, talking, walking), hand-lettered signs and speech bubbles inside the
 * picture, and living air (smoke, dust, fire, rain…). Everything is a pure function of time, like the rest of the
 * runtime, so any frame can be drawn on its own.
 */
import { paintBackdrop } from "./backdrops.js";
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const out3 = k => 1 - Math.pow(1 - clamp(k), 3);
const back = k => { k = clamp(k); const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const inOut = k => { k = clamp(k); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };
function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const INK = "#1c1915", SKIN = "#f6f0e2", PAPER = "#f3ead2";
const HAND = '"Marhey", Cairo, sans-serif';
const D = Math.PI / 180;

let W = 1920, H = 1080, U = 1;
export function initScenes(w, h) { W = w; H = h; U = Math.min(w, h) / 1080; }
/* Drawn backdrops are painted on first use (at 1.5× the frame, room for re-framed crops) and the last few kept. */
let GEO = {};
export function setSceneGeo(countries, names) { GEO = { countries, names: names || {} }; }
const painted = new Map();
function backdropOf(s) {
  const key = s.bgId || JSON.stringify(s.draw);
  if (painted.has(key)) { const c = painted.get(key); painted.delete(key); painted.set(key, c); return c; }
  const c = paintBackdrop(s.draw, W * 1.5, H * 1.5, GEO);
  painted.set(key, c);
  while (painted.size > 5) painted.delete(painted.keys().next().value);
  return c;
}

/* ------------------------------------------------------------------ camera on the background */
function viewOf(s, t) {
  const img = s.image, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = inOut(clamp((t - s.start) / Math.max(0.6, s.end - s.start)));
  const f = s.frame || { x: 0.5, y: 0.5, zoom: 1 };
  const m = s.motion || "in";
  let zoom = f.zoom, dx = 0, dy = 0;
  if (m === "in") zoom *= lerp(1.0, 1.08, k);
  else if (m === "out") zoom *= lerp(1.08, 1.0, k);
  else if (m === "left") { zoom *= 1.06; dx = lerp(0.025, -0.025, k); }
  else if (m === "right") { zoom *= 1.06; dx = lerp(-0.025, 0.025, k); }
  // Cover the frame: the visible window keeps the screen's shape inside the picture.
  const sa = W / H, ia = iw / ih;
  let vw = ia > sa ? ih * sa : iw, vh = ia > sa ? ih : iw / sa;
  vw /= zoom; vh /= zoom;
  const cx = clamp(f.x * iw + dx * iw, vw / 2, iw - vw / 2), cy = clamp(f.y * ih + dy * ih, vh / 2, ih - vh / 2);
  return { sx: cx - vw / 2, sy: cy - vh / 2, sw: vw, sh: vh, k };
}

/* ------------------------------------------------------------------ air: smoke, dust, fire, rain… */
function drawAir(ctx, s, t) {
  const fx = s.fx;
  if (!fx || fx === "none") return;
  const r = rng(99 + (s.i || 0) * 13), lt = t - s.start;
  ctx.save();
  if (fx === "smoke") {
    for (let i = 0; i < 26; i++) {
      const x0 = r() * W, sp = 18 + r() * 30, ph = r() * 40, size = (90 + r() * 160) * U;
      const y = H * 1.05 - ((lt * sp * U + ph * 30) % (H * 0.9));
      const x = x0 + Math.sin(lt * 0.4 + i) * 40 * U;
      const a = 0.10 * clamp((H * 1.05 - y) / (H * 0.2)) * clamp(y / (H * 0.3));
      const g = ctx.createRadialGradient(x, y, 0, x, y, size);
      g.addColorStop(0, `rgba(70,66,60,${a})`); g.addColorStop(1, "rgba(70,66,60,0)");
      ctx.fillStyle = g; ctx.fillRect(x - size, y - size, size * 2, size * 2);
    }
  }
  if (fx === "fire" || fx === "sparks") {
    if (fx === "fire") {
      const g = ctx.createLinearGradient(0, H, 0, H * 0.55);
      g.addColorStop(0, `rgba(255,120,30,${0.28 + 0.06 * Math.sin(lt * 9)})`); g.addColorStop(1, "rgba(255,120,30,0)");
      ctx.globalCompositeOperation = "screen"; ctx.fillStyle = g; ctx.fillRect(0, H * 0.55, W, H * 0.45);
    }
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 90; i++) {
      const x0 = r() * W, sp = 80 + r() * 160, ph = r() * 30;
      const y = H - ((lt * sp * U + ph * 60) % (H * 0.8));
      const x = x0 + Math.sin(lt * 2 + i) * 22 * U;
      ctx.fillStyle = `rgba(255,${150 + r() * 80},70,${0.35 + 0.45 * r()})`;
      ctx.beginPath(); ctx.arc(x, y, (1.4 + r() * 2.6) * U, 0, 6.283); ctx.fill();
    }
  }
  if (fx === "dust" || fx === "glow") {
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 70; i++) {
      const x = (r() * W + lt * (8 + r() * 14) * U) % W, y = (r() * H - lt * (4 + r() * 8) * U + H) % H, z = 0.3 + r() * 0.7;
      ctx.fillStyle = `rgba(255,232,180,${(0.15 + 0.12 * Math.sin(lt * 1.3 + i)) * z})`;
      ctx.beginPath(); ctx.arc(x, y, (1 + z * 2.4) * U, 0, 6.283); ctx.fill();
    }
    if (fx === "glow") {
      const g = ctx.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.4, W * 0.6);
      g.addColorStop(0, `rgba(255,200,110,${0.16 + 0.05 * Math.sin(lt * 1.5)})`); g.addColorStop(1, "rgba(255,200,110,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }
  if (fx === "rain") {
    ctx.strokeStyle = "rgba(210,220,235,.35)"; ctx.lineWidth = 1.6 * U;
    for (let i = 0; i < 160; i++) {
      const x0 = r() * W * 1.2, sp = 900 + r() * 500, ph = r() * 10;
      const y = ((lt * sp * U + ph * 200) % (H + 100)) - 50, x = x0 - y * 0.18;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 9 * U, y + 38 * U); ctx.stroke();
    }
  }
  if (fx === "snow") {
    ctx.fillStyle = "rgba(255,255,255,.8)";
    for (let i = 0; i < 120; i++) {
      const x0 = r() * W, sp = 40 + r() * 60, ph = r() * 30;
      const y = ((lt * sp * U + ph * 40) % (H + 40)) - 20, x = x0 + Math.sin(lt + i) * 20 * U;
      ctx.beginPath(); ctx.arc(x, y, (1.5 + r() * 2.5) * U, 0, 6.283); ctx.fill();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ characters */
/*
 * The studio's own cast: a round off-white head with real eyes (white, pupil, lids), brows and a mouth that act;
 * a coloured tunic; ink limbs. A figure has a base pose and mood and may change both on words ("beats"), blending
 * over a fraction of a second with a little overshoot, like a hand-animated character. Mouths move on the
 * narration's words (speaks) or while a bubble is said.
 */
const POSES = {
  // [upper arm, forearm] in degrees from hanging straight down; positive swings outward (the front arm: toward the
  // face; the back arm: away behind).
  stand: { a: [[8, 6], [8, 6]] },
  talk: { a: [[8, 6], [35, 70]] },
  explain: { a: [[40, 60], [40, 60]] },
  point: { a: [[8, 6], [88, 4]] },
  pointup: { a: [[8, 6], [150, 10]] },
  think: { a: [[8, 6], [-20, -155]] },
  scratch: { a: [[8, 6], [165, 60]] },
  facepalm: { a: [[8, 6], [160, 103]] },
  shock: { a: [[150, 25], [150, 25]] },
  walk: { a: [[0, 10], [0, 10]] },
  run: { a: [[0, 60], [0, 60]] },
  sad: { a: [[3, 2], [3, 2]] },
  cheer: { a: [[165, 15], [165, 15]] },
  wave: { a: [[8, 6], [150, 35]] },
  clap: { a: [[-30, -70], [-30, -70]] },
  thumbs: { a: [[8, 6], [70, -80]] },
  arms: { a: [[-25, -100], [-25, -100]] },
  shrug: { a: [[30, 100], [30, 100]] },
  hold: { a: [[-20, -85], [-20, -85]] },
  sit: { a: [[15, 40], [15, 40]] },
  kneel: { a: [[10, 20], [60, 40]] },
};
const MOOD_MARK = { angry: "anger", worried: "sweat", scared: "sweat", confused: "question", surprised: "exclaim", laugh: "sparkle", sad: null };
function limb(ctx, x, y, a1, a2, l1, l2, w) {
  const x1 = x + Math.sin(a1 * D) * l1, y1 = y + Math.cos(a1 * D) * l1;
  const x2 = x1 + Math.sin((a1 + a2) * D) * l2, y2 = y1 + Math.cos((a1 + a2) * D) * l2;
  ctx.lineWidth = w; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2 * 0.02 + x1 * 0.98, (y1 + y2) / 2 * 0.02 + y1 * 0.98); ctx.lineTo(x2, y2); ctx.stroke();
  return [x2, y2, a1 + a2];
}
function hand(ctx, x, y, u, kind = "open", ang = 0) {
  ctx.fillStyle = SKIN; ctx.strokeStyle = INK; ctx.lineWidth = 2.2 * u;
  ctx.beginPath(); ctx.arc(x, y, 3.8 * u, 0, 6.283); ctx.fill(); ctx.stroke();
  if (kind === "thumb") { ctx.beginPath(); ctx.ellipse(x, y - 5 * u, 1.6 * u, 3 * u, 0, 0, 6.283); ctx.fill(); ctx.stroke(); }
  if (kind === "point") { const dx = Math.sin(ang * D), dy = Math.cos(ang * D); ctx.lineWidth = 2.6 * u; ctx.beginPath(); ctx.moveTo(x + dx * 3 * u, y + dy * 3 * u); ctx.lineTo(x + dx * 7.5 * u, y + dy * 7.5 * u); ctx.stroke(); }
}
function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function figureX(f, s, t) {
  if (f.walkTo == null) return f.x;
  const k = inOut(clamp((t - f.at) / Math.max(0.8, s.end - f.at - 0.3)));
  return lerp(f.x, f.walkTo, k);
}
/** The figure's state at t: the base, then each beat that has started; with the previous state for blending. */
function stateAt(f, t) {
  let cur = { pose: f.pose || "stand", mood: f.mood || "neutral", look: f.look || null, face: f.face || "front", mark: f.mark || null, head: null, since: f.at };
  let prev = cur;
  for (const b of f.beats || []) {
    if (t < b.at) break;
    prev = cur;
    cur = { pose: b.pose || cur.pose, mood: b.mood || cur.mood, look: b.look ?? cur.look, face: b.face || cur.face, mark: b.mark ?? cur.mark, head: b.head || null, since: b.at };
  }
  return { cur, prev, k: prev === cur ? 1 : back(clamp((t - cur.since) / 0.32)) };
}
function armsFor(pose, t, idx, ph, walking, e) {
  const p = POSES[pose] || POSES.stand;
  const arms = p.a.map(a => [...a]);
  if (walking) { const sw = Math.sin(ph) * (pose === "run" ? 40 : 26); arms[0] = [sw, 16]; arms[1] = [sw, 16]; }
  if (pose === "talk") arms[1] = [35 + 18 * Math.sin(t * 5.2 + idx), 60 + 25 * Math.sin(t * 3.7)];
  if (pose === "explain") { arms[0][0] += 10 * Math.sin(t * 3.1 + idx); arms[1][0] += 10 * Math.sin(t * 3.1 + idx + 1.5); }
  if (pose === "cheer") { arms[0][0] += 10 * Math.sin(t * 7); arms[1][0] -= 10 * Math.sin(t * 7 + 1); }
  if (pose === "wave") arms[1][1] = 35 + 30 * Math.sin(t * 9 + idx);
  if (pose === "scratch") arms[1][1] = 60 + 8 * Math.sin(t * 14);
  if (pose === "clap") { const c = Math.abs(Math.sin(t * 7)); arms[0] = [-30 + 18 * c, -70]; arms[1] = [-30 + 18 * c, -70]; }
  if (pose === "point" || pose === "pointup") { const k = out3(e / 0.4); arms[1] = [lerp(8, arms[1][0], k), arms[1][1]]; }
  return arms;
}
/** Mouth openness from the narration's words (or a bubble): syllables flap inside a word, closed between words. */
function mouthAt(f, t) {
  let open = 0;
  if (f.words) for (const [a, b] of f.words) if (t >= a && t < b) { open = 0.35 + 0.65 * Math.abs(Math.sin((t - a) * 19)); break; }
  if (f.sayAt != null && t >= f.sayAt && t < f.sayAt + (f.sayFor || 2.2)) open = Math.max(open, 0.35 + 0.65 * Math.abs(Math.sin((t - f.sayAt) * 17)));
  return open;
}
function face(ctx, st, f, t, idx, u, ink, dir, e) {
  const mood = st.mood, ex = dir * 3.2 * u;
  if (mood === "angry") { ctx.fillStyle = "rgba(200,40,30,.14)"; ctx.beginPath(); ctx.arc(0, 0, 12.4 * u, 0, 6.283); ctx.fill(); }
  // Where the eyes look: set by the beat, else toward the facing side, with small glances now and then.
  const L = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1], viewer: [0, 0] }[st.look || ""] || [dir * 0.7, 0];
  const glance = Math.floor((t + idx * 0.9) / 1.7), gr = rng(glance * 7 + idx);
  const lx = clamp(L[0] + (gr() - 0.5) * 0.5, -1, 1), ly = clamp(L[1] + (gr() - 0.5) * 0.4, -1, 1);
  const blink = ((t + idx * 1.7) % 3.6) < 0.12 || (mood === "laugh");
  const big = mood === "surprised" || mood === "scared" || (f.pose === "shock" && e < 2.5);
  const lid = mood === "smug" ? 0.5 : mood === "angry" ? 0.35 : mood === "sad" ? 0.3 : mood === "determined" ? 0.25 : 0;
  for (const side of [-1, 1]) {
    const cx = ex + side * 4.8 * u, cy = -2 * u, rx = (big ? 3.8 : 3.2) * u, ry = (big ? 4.6 : 3.9) * u;
    const wink = mood === "wink" && side === 1;
    if (blink || wink || mood === "happy" && ((t * 0.6 + idx) % 4) < 1.2) {
      ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.7;
      ctx.beginPath();
      if (mood === "laugh" || mood === "happy" || wink) ctx.arc(cx, cy + 1.5 * u, rx * 0.9, 1.15 * Math.PI, 1.85 * Math.PI);
      else { ctx.moveTo(cx - rx, cy); ctx.quadraticCurveTo(cx, cy + 1.2 * u, cx + rx, cy); }
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.45;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 6.283); ctx.fill(); ctx.stroke();
    const pr = (mood === "scared" ? 1.2 : big ? 1.7 : 1.9) * u;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx + lx * (rx - pr - 0.3 * u), cy + ly * (ry - pr - 0.4 * u), pr, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx + lx * (rx - pr) + 0.6 * u, cy + ly * (ry - pr) - 0.7 * u, 0.55 * u, 0, 6.283); ctx.fill();
    if (lid) {
      ctx.fillStyle = SKIN; ctx.beginPath(); ctx.ellipse(cx, cy, rx + 0.4 * u, ry + 0.4 * u, 0, Math.PI, 2 * Math.PI); ctx.lineTo(cx + rx + 0.4 * u, cy - ry + lid * 2 * ry); ctx.lineTo(cx - rx - 0.4 * u, cy - ry + lid * 2 * ry); ctx.closePath();
      ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 6.283); ctx.clip();
      ctx.fillRect(cx - rx - u, cy - ry - u, 2 * rx + 2 * u, lid * 2 * ry + u);
      ctx.restore();
      ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.5; ctx.beginPath(); ctx.moveTo(cx - rx, cy - ry + lid * 2 * ry); ctx.lineTo(cx + rx, cy - ry + lid * 2 * ry); ctx.stroke();
    }
  }
  // Brows: inner/outer heights per mood (negative is up), with a lift when talking.
  const BROW = { neutral: [0, 0], happy: [-0.6, -0.6], laugh: [-0.8, -0.8], angry: [1.8, -1], sad: [-1.6, 0.6], worried: [-1.6, 0.4], surprised: [-2.2, -2.2], scared: [-2, -1.2], smug: [0.4, -1.4], confused: [1, -1.6], thinking: [0.6, -0.8], determined: [1.2, -0.3], wink: [-0.4, -0.4] }[mood] || [0, 0];
  const talking = mouthAt(f, t) > 0;
  const lift = talking ? Math.abs(Math.sin(t * 4.3 + idx)) * -0.6 : 0;
  ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.75; ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    const bx = ex + side * 4.8 * u, by = (big ? -8.8 : -8) * u + lift * u;
    const inner = BROW[0] * (mood === "confused" && side === 1 ? -1 : 1), outer = BROW[1] * (mood === "smug" && side === -1 ? 0.2 : 1);
    ctx.beginPath(); ctx.moveTo(bx - side * 2.8 * u, by + inner * u); ctx.lineTo(bx + side * 2.8 * u, by + outer * u); ctx.stroke();
  }
  // Mouth: shape by mood, opened by speech.
  const open = mouthAt(f, t);
  const mx = ex * 0.8, my = 6 * u;
  ctx.lineWidth = ink * 0.7; ctx.strokeStyle = INK; ctx.fillStyle = INK;
  if (open > 0) {
    const w = (mood === "angry" ? 3.6 : 3) * u, h = (0.6 + 2.6 * open) * u;
    ctx.beginPath(); ctx.ellipse(mx, my, w, h, 0, 0, 6.283); ctx.fill();
    if (open > 0.6) { ctx.fillStyle = "#c2504a"; ctx.beginPath(); ctx.ellipse(mx, my + h * 0.45, w * 0.55, h * 0.35, 0, 0, 6.283); ctx.fill(); }
  } else if (mood === "surprised" || (big && mood !== "scared")) { ctx.beginPath(); ctx.ellipse(mx, my + 0.5 * u, 2 * u, 2.8 * u, 0, 0, 6.283); ctx.fill(); }
  else if (mood === "laugh") { ctx.beginPath(); ctx.moveTo(mx - 4.5 * u, my - 1.5 * u); ctx.quadraticCurveTo(mx, my + 7 * u, mx + 4.5 * u, my - 1.5 * u); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#c2504a"; ctx.beginPath(); ctx.ellipse(mx, my + 2.6 * u, 2.2 * u, 1.3 * u, 0, 0, 6.283); ctx.fill(); }
  else if (mood === "happy" || mood === "wink") { ctx.beginPath(); ctx.arc(mx, my - 2.5 * u, 4 * u, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  else if (mood === "sad") { ctx.beginPath(); ctx.arc(mx, my + 3.2 * u, 3.2 * u, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke(); }
  else if (mood === "angry") { ctx.beginPath(); ctx.moveTo(mx - 3.4 * u, my + 1 * u); ctx.lineTo(mx + 3.4 * u, my + 1 * u); ctx.stroke(); ctx.lineWidth = ink * 0.4; for (const k of [-1.7, 0, 1.7]) { ctx.beginPath(); ctx.moveTo(mx + k * u, my - 0.2 * u); ctx.lineTo(mx + k * u, my + 2.2 * u); ctx.stroke(); } }
  else if (mood === "worried" || mood === "scared") { ctx.beginPath(); ctx.moveTo(mx - 3.4 * u, my + 1 * u); for (let k = 1; k <= 4; k++) ctx.lineTo(mx - 3.4 * u + k * 1.7 * u, my + (k % 2 ? -0.4 : 1) * u); ctx.stroke(); }
  else if (mood === "smug") { ctx.beginPath(); ctx.moveTo(mx - 2.5 * u, my + 0.6 * u); ctx.quadraticCurveTo(mx + 1.5 * u, my + 1.6 * u, mx + 3.6 * u, my - 1.2 * u); ctx.stroke(); }
  else if (mood === "confused" || mood === "thinking") { ctx.beginPath(); ctx.moveTo(mx - 2.6 * u, my + 0.8 * u); ctx.lineTo(mx + 2.6 * u, my - 0.4 * u); ctx.stroke(); }
  else if (mood === "determined") { ctx.beginPath(); ctx.moveTo(mx - 3 * u, my); ctx.lineTo(mx + 3 * u, my); ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(mx, my - 1.8 * u, 3 * u, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke(); }
  // Cheeks.
  if (mood === "happy" || mood === "laugh" || mood === "wink") { ctx.fillStyle = "rgba(230,110,100,.35)"; for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(ex + side * 8 * u, 3.5 * u, 2.4 * u, 1.4 * u, 0, 0, 6.283); ctx.fill(); } }
}
function mark(ctx, kind, hx, hy, u, t, fwd, ink) {
  if (!kind) return;
  ctx.save();
  ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.7; ctx.fillStyle = INK;
  const p = Math.sin(t * 6) * 0.5 + 0.5;
  if (kind === "sweat") {
    const y = hy - 6 * u + ((t * 9) % 6) * u;
    ctx.fillStyle = "#8fd0f0"; ctx.beginPath(); ctx.moveTo(hx + fwd * -15 * u, y - 4 * u); ctx.quadraticCurveTo(hx + fwd * -12 * u, y + 2 * u, hx + fwd * -15 * u, y + 2.5 * u); ctx.quadraticCurveTo(hx + fwd * -18 * u, y + 2 * u, hx + fwd * -15 * u, y - 4 * u); ctx.fill(); ctx.stroke();
  } else if (kind === "anger") {
    ctx.strokeStyle = "#c1121f"; ctx.lineWidth = ink * 0.8;
    const cx = hx + fwd * 11 * u, cy = hy - 12 * u, r = (2.6 + p) * u;
    for (const [a, b] of [[0.25, 0.75], [0.75, 1.25], [1.25, 1.75], [1.75, 2.25]]) { ctx.beginPath(); ctx.arc(cx + Math.cos(a * Math.PI) * r * 1.4, cy + Math.sin(a * Math.PI) * r * 1.4, r, (a + 0.6) * Math.PI, (b + 0.4) * Math.PI); ctx.stroke(); }
  } else if (kind === "question" || kind === "exclaim") {
    ctx.font = `700 ${20 * u}px ${HAND}`; ctx.textAlign = "center"; ctx.globalAlpha *= 0.65 + 0.35 * p;
    ctx.fillText(kind === "question" ? "؟" : "!", hx + fwd * 17 * u, hy - 17 * u - p * 2 * u);
  } else if (kind === "idea") {
    const cx = hx, cy = hy - 27 * u;
    ctx.fillStyle = "#ffe27a"; ctx.beginPath(); ctx.arc(cx, cy, 5.5 * u, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#9a9a9a"; ctx.fillRect(cx - 2.4 * u, cy + 5 * u, 4.8 * u, 3 * u); ctx.strokeRect(cx - 2.4 * u, cy + 5 * u, 4.8 * u, 3 * u);
    ctx.strokeStyle = "#e0a800"; for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + t; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 8 * u, cy + Math.sin(a) * 8 * u); ctx.lineTo(cx + Math.cos(a) * (10.5 + p) * u, cy + Math.sin(a) * (10.5 + p) * u); ctx.stroke(); }
  } else if (kind === "hearts" || kind === "stars" || kind === "sparkle") {
    for (let k = 0; k < 3; k++) {
      const a = t * 1.8 + k * 2.1, cx = hx + Math.cos(a) * 18 * u, cy = hy - 14 * u + Math.sin(a) * 5 * u;
      ctx.fillStyle = kind === "hearts" ? "#e0475b" : "#ffd24a";
      ctx.beginPath();
      if (kind === "hearts") { ctx.moveTo(cx, cy + 2.4 * u); ctx.bezierCurveTo(cx - 4 * u, cy - 1 * u, cx - 1.6 * u, cy - 4 * u, cx, cy - 1.6 * u); ctx.bezierCurveTo(cx + 1.6 * u, cy - 4 * u, cx + 4 * u, cy - 1 * u, cx, cy + 2.4 * u); }
      else for (let q = 0; q < 8; q++) { const r = q % 2 ? 1.3 * u : 3.6 * u, b = (q / 8) * Math.PI * 2 - Math.PI / 2; ctx.lineTo(cx + Math.cos(b) * r, cy + Math.sin(b) * r); }
      ctx.closePath(); ctx.fill(); ctx.lineWidth = ink * 0.4; ctx.stroke();
    }
  } else if (kind === "tears") {
    ctx.fillStyle = "#8fd0f0";
    for (const side of [-1, 1]) { const y = hy + ((t * 20 + side * 3) % 14) * u; ctx.beginPath(); ctx.ellipse(hx + side * 5 * u, y, 1.2 * u, 2 * u, 0, 0, 6.283); ctx.fill(); }
  } else if (kind === "zzz") {
    ctx.font = `700 ${11 * u}px ${HAND}`; ctx.textAlign = "center";
    for (let k = 0; k < 3; k++) { const q = ((t * 0.7 + k / 3) % 1); ctx.globalAlpha = 1 - q; ctx.fillText("z", hx + fwd * (12 + q * 12) * u, hy - (14 + q * 16) * u); }
  }
  ctx.restore();
}
function drawFigure(ctx, f, s, t, idx) {
  if (t < f.at - 0.01) return;
  if (f.kind === "noble") { drawNoble(ctx, f, s, t, idx); return null; }
  const e = t - f.at;
  const { cur, prev, k } = stateAt(f, t);
  const size = f.h * H, u = size / 100;
  const pop = e < 0.45 ? back(e / 0.45) : 1;
  const walking = cur.pose === "walk" || cur.pose === "run" || (f.walkTo != null && Math.abs(f.walkTo - f.x) > 0.01 && t < s.end - 0.3);
  const dir = cur.face === "left" ? -1 : cur.face === "right" ? 1 : f.walkTo != null && walking ? Math.sign(f.walkTo - f.x) || 0 : 0;
  const fwd = dir || 1;
  const x = figureX(f, s, t) * W;
  let y = f.y * H;
  const speedy = cur.pose === "run" ? 13 : 8;
  const ph = (t + idx * 0.37) * (walking ? speedy : 2.1);
  const talking = mouthAt(f, t) > 0;
  const bob = walking ? Math.abs(Math.sin(ph)) * -3 * u : Math.sin(ph) * 0.9 * u + (talking ? Math.abs(Math.sin(t * 6.5)) * -0.9 * u : 0);
  const since = t - cur.since;
  if (cur.pose === "shock" && since < 0.5) y -= Math.sin(clamp(since / 0.5) * Math.PI) * 14 * u;
  if (cur.pose === "cheer" || cur.mood === "laugh") y -= Math.abs(Math.sin(t * (cur.mood === "laugh" ? 11 : 5) + idx)) * (cur.mood === "laugh" ? 2 : 4) * u;
  const shake = cur.mood === "scared" ? Math.sin(t * 60) * 0.8 * u : 0;
  ctx.save();
  ctx.globalAlpha *= clamp(e / 0.18);
  ctx.translate(x + shake, y);
  // Squash on landing, stretch on the way up; a breath in the chest.
  const sq = e < 0.45 ? 1 + 0.08 * Math.sin(clamp(e / 0.45) * Math.PI * 2) : 1;
  ctx.scale(pop / Math.sqrt(sq), pop * sq);
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath(); ctx.ellipse(0, 0, 22 * u, 4.5 * u, 0, 0, 6.283); ctx.fill();
  const lean = cur.pose === "run" ? 10 * fwd : cur.pose === "sad" || cur.mood === "sad" ? -2 * fwd : cur.pose === "explain" ? 2 * fwd : 0;
  ctx.rotate(lean * D * 0.6);
  ctx.translate(0, bob);
  const ink = Math.max(2.4, 3.4 * u);
  const sit = cur.pose === "sit", kneel = cur.pose === "kneel";
  const hipY = sit ? -24 * u : kneel ? -26 * u : -36 * u;
  for (const side of [-1, 1]) {
    const sw = walking ? Math.sin(ph + (side > 0 ? 0 : Math.PI)) * (cur.pose === "run" ? 34 : 24) : 0;
    const [fx, fy] = sit
      ? limb(ctx, side * 5 * u, hipY, 90 * fwd, -90 * fwd, 14 * u, 22 * u, ink)
      : kneel
        ? limb(ctx, side * 6 * u, hipY, side > 0 ? 70 * fwd : -10 * fwd, side > 0 ? -70 * fwd : 100 * fwd, 14 * u, 14 * u, ink)
        : limb(ctx, side * 6 * u, hipY, sw * fwd + side * 4, walking ? Math.max(0, -sw) * 0.8 * fwd : 0, 18 * u, 18 * u, ink);
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(fx + 3 * u * fwd, fy + 0.5 * u, 5.5 * u, 2.6 * u, 0, 0, 6.283); ctx.fill();
  }
  const suit = f.wear === "suit";
  const body = f.color || (suit ? "#2b3550" : "#6d8a52");
  const breath = 1 + 0.015 * Math.sin(t * 2.2 + idx);
  const top = (sit ? -62 : kneel ? -64 : -74) * u * breath, bot = hipY + 3 * u;
  ctx.fillStyle = body; ctx.strokeStyle = INK; ctx.lineWidth = ink;
  ctx.beginPath();
  ctx.moveTo(-12 * u, top + 3 * u); ctx.quadraticCurveTo(0, top - 2 * u, 12 * u, top + 3 * u);
  ctx.lineTo(14 * u, bot); ctx.quadraticCurveTo(0, bot + 4 * u, -14 * u, bot); ctx.closePath();
  ctx.fill(); ctx.stroke();
  if (suit) {
    ctx.fillStyle = "#f2efe6"; ctx.beginPath(); ctx.moveTo(-5 * u, top + 1 * u); ctx.lineTo(0, top + 14 * u); ctx.lineTo(5 * u, top + 1 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#b3261e"; ctx.beginPath(); ctx.moveTo(-1.6 * u, top + 3 * u); ctx.lineTo(1.6 * u, top + 3 * u); ctx.lineTo(2.4 * u, top + 17 * u); ctx.lineTo(0, top + 20 * u); ctx.lineTo(-2.4 * u, top + 17 * u); ctx.closePath(); ctx.fill();
  } else {
    ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = ink * 0.6;
    ctx.beginPath(); ctx.moveTo(-13 * u, bot - 10 * u); ctx.quadraticCurveTo(0, bot - 7 * u, 13 * u, bot - 10 * u); ctx.stroke();
  }
  // Arms: the new pose's angles blended from the last one's (with overshoot), so gestures land like a hand animator's.
  const a1 = armsFor(cur.pose, t, idx, ph, walking, since);
  const a0 = k < 1 ? armsFor(prev.pose, t, idx, ph, walking, since) : a1;
  const arms = a1.map((a, n) => [lerp(a0[n][0], a[0], k), lerp(a0[n][1], a[1], k)]);
  if (talking && (cur.pose === "stand" || cur.pose === "sit")) arms[1] = [lerp(arms[1][0], 30 + 14 * Math.sin(t * 4.8 + idx), 0.8), lerp(arms[1][1], 55 + 20 * Math.sin(t * 3.3), 0.8)];
  const shoulderY = top + 5 * u;
  const hands = [];
  for (const n of [0, 1]) {
    const sg = n === 1 ? fwd : -fwd;
    const [b1, b2] = arms[n];
    hands.push(limb(ctx, sg * 11 * u, shoulderY, b1 * sg, b2 * sg, 17 * u, 16 * u, ink));
  }
  // Something held in both hands: a paper with lines.
  if (cur.pose === "hold") {
    const cx = (hands[0][0] + hands[1][0]) / 2, cy = (hands[0][1] + hands[1][1]) / 2 - 4 * u;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-4 * D * fwd);
    ctx.fillStyle = "#fbf8f0"; ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.6; ctx.fillRect(-9 * u, -12 * u, 18 * u, 22 * u); ctx.strokeRect(-9 * u, -12 * u, 18 * u, 22 * u);
    ctx.lineWidth = ink * 0.35; for (let q = 0; q < 4; q++) { ctx.beginPath(); ctx.moveTo(-6 * u, (-7 + q * 4.5) * u); ctx.lineTo(6 * u, (-7 + q * 4.5) * u); ctx.stroke(); }
    ctx.restore();
  }
  hands.forEach(([hx2, hy2, ang], n) => hand(ctx, hx2, hy2, u, n === 1 && cur.pose === "thumbs" ? "thumb" : n === 1 && (cur.pose === "point" || cur.pose === "pointup") ? "point" : "open", ang * (n === 1 ? fwd : -fwd)));
  // Head: tilt by mood, nod or shake on a beat, a lean toward the listener while talking.
  let tilt = cur.mood === "sad" ? 10 * fwd : cur.mood === "confused" ? -12 * fwd : cur.pose === "think" ? -8 * fwd : cur.mood === "smug" ? -6 * fwd : Math.sin(t * 1.3 + idx) * 2;
  let hdx = 0, hdy = 0;
  if (cur.head === "nod" && since < 1.2) hdy = Math.sin(since * 14) * 2 * u * (1 - since / 1.2);
  if (cur.head === "shake" && since < 1.2) hdx = Math.sin(since * 16) * 2.4 * u * (1 - since / 1.2);
  if (cur.head === "tilt") tilt += 14 * fwd * out3(since / 0.4);
  if (cur.pose === "facepalm") tilt += 8 * fwd;
  const hx = hdx, hy = top - 13 * u + hdy;
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(tilt * D);
  if (f.wear === "ghutra" || f.wear === "shemagh") {
    ctx.fillStyle = f.wear === "ghutra" ? "#f7f5ef" : "#f1ece2"; ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.9;
    ctx.beginPath(); ctx.moveTo(-15 * u, -4 * u); ctx.quadraticCurveTo(-17 * u, 12 * u, -13 * u, 20 * u); ctx.lineTo(13 * u, 20 * u); ctx.quadraticCurveTo(17 * u, 12 * u, 15 * u, -4 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = SKIN; ctx.strokeStyle = INK; ctx.lineWidth = ink;
  ctx.beginPath(); ctx.arc(0, 0, 13 * u, 0, 6.283); ctx.fill(); ctx.stroke();
  // Mood blends: the old face fades out under the new one for a beat.
  if (k < 1 && prev.mood !== cur.mood) { ctx.save(); ctx.globalAlpha *= 1 - clamp(k); face(ctx, prev, f, t, idx, u, ink, dir, e); ctx.restore(); ctx.save(); ctx.globalAlpha *= clamp(k); face(ctx, cur, f, t, idx, u, ink, dir, e); ctx.restore(); }
  else face(ctx, cur, f, t, idx, u, ink, dir, e);
  ctx.lineWidth = ink * 0.9; ctx.strokeStyle = INK;
  if (f.wear === "ghutra" || f.wear === "shemagh") {
    ctx.fillStyle = f.wear === "ghutra" ? "#f7f5ef" : "#f1ece2";
    ctx.beginPath(); ctx.ellipse(0, -6.5 * u, 15 * u, 9.5 * u, 0, Math.PI, 2 * Math.PI); ctx.quadraticCurveTo(0, -9.5 * u, -15 * u, -6.5 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (f.wear === "shemagh") {
      ctx.fillStyle = "#b3261e";
      for (let gx = -12; gx <= 12; gx += 4) for (let gy = -13; gy <= -8; gy += 4) if ((gx + gy) % 8 === 0) { ctx.beginPath(); ctx.arc(gx * u, gy * u, 1 * u, 0, 6.283); ctx.fill(); }
    }
    ctx.lineWidth = ink * 1.1; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.ellipse(0, -13.5 * u, 11.5 * u, 2.6 * u, 0, Math.PI, 2 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -11.2 * u, 12.4 * u, 2.6 * u, 0, Math.PI, 2 * Math.PI); ctx.stroke();
  } else if (f.wear === "turban" || f.wear === "scarf") {
    ctx.fillStyle = f.wear === "turban" ? "#f3f0e6" : "#c9a227";
    ctx.beginPath(); ctx.ellipse(0, -10.5 * u, 14.5 * u, 6.5 * u, 0, Math.PI * 0.95, Math.PI * 2.05); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,.4)"; ctx.lineWidth = ink * 0.5;
    for (let q = 0; q < 3; q++) { ctx.beginPath(); ctx.ellipse(0, (-13 + q * 2.4) * u, (13 - q) * u, 3 * u, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
    if (f.wear === "scarf") { ctx.fillStyle = "#7b2d26"; for (let q = -10; q <= 10; q += 5) { ctx.beginPath(); ctx.arc(q * u, -11 * u, 1.1 * u, 0, 6.283); ctx.fill(); } }
  } else if (f.wear === "helmet") {
    ctx.fillStyle = "#5d6b3f";
    ctx.beginPath(); ctx.arc(0, -7 * u, 14.6 * u, Math.PI, 2 * Math.PI); ctx.lineTo(17 * u, -7 * u); ctx.lineTo(-17 * u, -7 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (f.wear === "cap") {
    ctx.fillStyle = "#33415c";
    ctx.beginPath(); ctx.arc(0, -6 * u, 13.4 * u, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(fwd * 4 * u, -6 * u); ctx.lineTo(fwd * 20 * u, -5 * u); ctx.stroke();
  }
  if (f.wear === "glasses") {
    ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.6;
    const ex = dir * 3.2 * u;
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(ex + side * 4.8 * u, -2 * u, 4.4 * u, 0, 6.283); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(ex - 0.4 * u, -2.4 * u); ctx.lineTo(ex + 0.4 * u, -2.4 * u); ctx.stroke();
  }
  ctx.restore();
  // A hand on the face or the head is in front of it.
  if (cur.pose === "facepalm" || cur.pose === "scratch") { const [hx2, hy2] = hands[1]; hand(ctx, hx2, hy2, u * 1.15); }
  mark(ctx, cur.mark ?? (cur.pose === "pointup" ? "idea" : cur.pose === "think" ? "question" : MOOD_MARK[cur.mood] ?? null), hx, hy, u, t, fwd, ink);
  ctx.restore();
  return { x, top: y + (top - 26 * u) * pop, u };
}

/* ------------------------------------------------------------------ revered people: never a cartoon */
/**
 * A tall robed figure with turban and cloak, in real proportions, drawn with dignity: from behind, or from the front
 * with the face hidden in white light. A soft halo behind, the cloak's hem moving in the wind. No features ever.
 */
function drawNoble(ctx, f, s, t, idx) {
  const e = t - f.at;
  const size = f.h * H, u = size / 100;
  const x = figureX(f, s, t) * W, y = f.y * H;
  const front = f.face !== "back";
  const robe = f.color || "#2c3a2e";
  const fold = mixHex(robe, "#000000", 0.4);
  const sway = Math.sin(t * 1.6 + idx) * 1.2 * u;
  const breath = Math.sin(t * 1.3 + idx) * 0.35 * u;
  const turban = f.wear === "turban" ? "#f1ece0" : f.wear === "turban-green" ? "#2f6b3a" : "#1d1b19";
  ctx.save();
  ctx.globalAlpha *= clamp(e / 0.6);
  ctx.translate(x, y);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  // Light behind the figure, and its shadow on the ground.
  const halo = ctx.createRadialGradient(0, -86 * u, 3 * u, 0, -86 * u, 34 * u);
  halo.addColorStop(0, "rgba(255,247,214,.9)"); halo.addColorStop(0.4, "rgba(255,226,150,.35)"); halo.addColorStop(1, "rgba(255,220,140,0)");
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, -86 * u, 34 * u, 0, 6.283); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(0, 0, 17 * u, 3 * u, 0, 0, 6.283); ctx.fill();
  const ink = (w = 2.2) => { ctx.strokeStyle = INK; ctx.lineWidth = w * u; ctx.stroke(); };
  // The thobe beneath (visible down the front opening and at the hem).
  ctx.fillStyle = "#ece3cf";
  ctx.beginPath(); ctx.moveTo(-7 * u, -76 * u); ctx.lineTo(7 * u, -76 * u); ctx.lineTo(10 * u + sway * 0.3, -0.5 * u); ctx.lineTo(-10 * u + sway * 0.3, -0.5 * u); ctx.closePath(); ctx.fill(); ink(1.8);
  // The cloak: square shoulders, falling straight with a slight flare, the hem moving in the wind.
  const cloak = new Path2D();
  cloak.moveTo(-6 * u, -80 * u - breath);
  cloak.quadraticCurveTo(-13 * u, -80 * u - breath, -15.5 * u, -75 * u);
  cloak.quadraticCurveTo(-17 * u, -40 * u, -15.5 * u + sway, -1 * u);
  if (front) { cloak.lineTo(-5.5 * u + sway, -1.5 * u); cloak.lineTo(-4.5 * u, -74 * u); cloak.lineTo(4.5 * u, -74 * u); cloak.lineTo(5.5 * u + sway, -1.5 * u); }
  cloak.lineTo(15.5 * u + sway, -1 * u);
  cloak.quadraticCurveTo(17 * u, -40 * u, 15.5 * u, -75 * u);
  cloak.quadraticCurveTo(13 * u, -80 * u - breath, 6 * u, -80 * u - breath);
  cloak.closePath();
  ctx.fillStyle = robe; ctx.fill(cloak);
  // Long folds, and the shaded side hatched, inside the cloak only.
  ctx.save(); ctx.clip(cloak);
  ctx.strokeStyle = fold; ctx.lineWidth = 1.3 * u;
  for (const fx of front ? [-12, -8.5, 8.5, 12] : [-10, -4, 3, 9]) { ctx.beginPath(); ctx.moveTo(fx * 0.9 * u, -70 * u); ctx.quadraticCurveTo((fx + 0.8) * u + sway * 0.4, -36 * u, fx * 1.05 * u + sway, -3 * u); ctx.stroke(); }
  ctx.strokeStyle = "rgba(0,0,0,.3)"; ctx.lineWidth = 0.8 * u;
  for (let k = -90; k < 8; k += 3) { ctx.beginPath(); ctx.moveTo(6 * u, k * u); ctx.lineTo(21 * u, (k + 9) * u); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.4 * u; ctx.stroke(cloak);
  if (front) {
    // Sleeves along the sides; hands resting, one on the hilt of a sword at the belt.
    ctx.fillStyle = robe;
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 13 * u, -74 * u); ctx.quadraticCurveTo(sd * 16 * u, -58 * u, sd * 12.5 * u, -44 * u); ctx.lineTo(sd * 8.5 * u, -45 * u); ctx.quadraticCurveTo(sd * 11 * u, -60 * u, sd * 9 * u, -73 * u); ctx.closePath(); ctx.fill(); ink(1.8); }
    ctx.fillStyle = "#c9a27a";
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * 10.5 * u, -43 * u, 2.4 * u, 2.8 * u, 0, 0, 6.283); ctx.fill(); ink(1.4); }
    ctx.strokeStyle = "#7a5a2a"; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(-6 * u, -46 * u); ctx.lineTo(6 * u, -46 * u); ctx.stroke();
  } else {
    ctx.fillStyle = robe;
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 14 * u, -74 * u); ctx.quadraticCurveTo(sd * 17 * u, -58 * u, sd * 13.5 * u, -44 * u); ctx.lineTo(sd * 10 * u, -46 * u); ctx.closePath(); ctx.fill(); ink(1.6); }
  }
  // The head and its turban, small and upright; when seen from behind only the turban and the cloth falling down the back.
  const hy = -87 * u - breath;
  if (front) {
    ctx.fillStyle = "#fffaf0"; ctx.beginPath(); ctx.ellipse(0, hy, 5.6 * u, 6.6 * u, 0, 0, 6.283); ctx.fill();
  } else {
    ctx.fillStyle = turban; ctx.beginPath(); ctx.moveTo(-3 * u, hy + 2 * u); ctx.quadraticCurveTo(-3.5 * u + sway * 0.3, hy + 10 * u, -2 * u + sway * 0.5, hy + 17 * u); ctx.lineTo(2 * u + sway * 0.5, hy + 17 * u); ctx.quadraticCurveTo(3 * u, hy + 9 * u, 3 * u, hy + 2 * u); ctx.closePath(); ctx.fill(); ink(1.4);
    ctx.fillStyle = "#3a3029"; ctx.beginPath(); ctx.ellipse(0, hy + 1 * u, 5.6 * u, 6 * u, 0, 0, 6.283); ctx.fill(); ink(1.8);
  }
  ctx.fillStyle = turban;
  ctx.beginPath(); ctx.ellipse(0, hy - 5 * u, 7.4 * u, 5 * u, 0, 0, 6.283); ctx.fill(); ink(2);
  ctx.strokeStyle = turban === "#1d1b19" ? "#57514a" : "#a99f8c"; ctx.lineWidth = 0.9 * u;
  for (const k of [-1.8, 0, 1.8]) { ctx.beginPath(); ctx.ellipse(0, hy - 5 * u + k * u, 7 * u, 1.6 * u, 0.12 * k, Math.PI * 1.08, Math.PI * 1.92, true); ctx.stroke(); }
  if (front) {
    // The face is never shown: white light covers it and spills over.
    const glow = ctx.createRadialGradient(0, hy + 0.5 * u, 0.5 * u, 0, hy + 0.5 * u, 12 * u);
    glow.addColorStop(0, "rgba(255,255,255,1)"); glow.addColorStop(0.5, "rgba(255,255,252,.97)"); glow.addColorStop(1, "rgba(255,250,225,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, hy + 0.5 * u, 12 * u, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}
function mixHex(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = sh => Math.round(lerp((pa >> sh) & 255, (pb >> sh) & 255, k));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/* ------------------------------------------------------------------ archival photos in the scene */
const PHOTO_ROT = { frame: [-2, 1.6, -1.1], pinned: [-4, 3, -2.5], polaroid: [-6, 5, -3.5], board: [0, 0, 0] };
function drawPhoto(ctx, p, n, t) {
  if (!p.image || t < p.at) return;
  const e = t - p.at, q = out3(e / 0.5);
  const iw = p.image.naturalWidth || p.image.width, ih = p.image.naturalHeight || p.image.height;
  let w = (p.w || 0.34) * W, h = (w * ih) / iw;
  if (h > H * 0.62) { h = H * 0.62; w = (h * iw) / ih; }
  const style = p.style || "frame";
  const bd = (style === "board" ? 0.06 : 0.045) * w, bottom = style === "polaroid" ? 0.2 * w : bd;
  const fw = w + bd * 2, fh = h + bd + bottom;
  const x = clamp((p.x ?? 0.5) * W, fw / 2 + 10 * U, W - fw / 2 - 10 * U), y = clamp((p.y ?? 0.4) * H, fh / 2 + 10 * U, H - fh / 2 - 10 * U);
  const rot = PHOTO_ROT[style][n % 3] * D;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lerp(rot * 3, rot, q));
  const k = lerp(1.22, 1, q);
  ctx.scale(k, k);
  ctx.globalAlpha *= clamp(e / 0.2);
  ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 26 * U; ctx.shadowOffsetY = 12 * U * q;
  ctx.fillStyle = style === "board" ? "#5b3b22" : style === "polaroid" ? "#fbfaf5" : PAPER;
  ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = INK; ctx.lineWidth = 3 * U; ctx.strokeRect(-fw / 2, -fh / 2, fw, fh);
  if (style === "board") { ctx.strokeStyle = "rgba(255,220,170,.25)"; ctx.lineWidth = 2 * U; ctx.strokeRect(-fw / 2 + bd * 0.35, -fh / 2 + bd * 0.35, fw - bd * 0.7, fh - bd * 0.7); }
  // The picture, slowly pushed in, toned like an old print.
  ctx.save();
  ctx.beginPath(); ctx.rect(-w / 2, -fh / 2 + bd, w, h); ctx.clip();
  ctx.filter = p.tint === "sepia" ? "sepia(.75) contrast(1.05) brightness(.96)" : p.tint === "bw" ? "grayscale(1) contrast(1.1)" : "saturate(.85) contrast(1.03)";
  const z = 1 + Math.min(0.06, e * 0.008);
  ctx.drawImage(p.image, -w / 2 * z, -fh / 2 + bd - (h * (z - 1)) / 2, w * z, h * z);
  ctx.filter = "none";
  // Paper grain and a soft vignette over the print.
  const vg = ctx.createRadialGradient(0, -fh / 2 + bd + h / 2, Math.min(w, h) * 0.3, 0, -fh / 2 + bd + h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(40,25,10,.35)");
  ctx.fillStyle = vg; ctx.fillRect(-w / 2, -fh / 2 + bd, w, h);
  ctx.restore();
  ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 1.5 * U; ctx.strokeRect(-w / 2, -fh / 2 + bd, w, h);
  if (style === "frame") {
    // Two strips of tape on the corners.
    ctx.fillStyle = "rgba(240,228,190,.75)";
    for (const sx of [-1, 1]) { ctx.save(); ctx.translate(sx * (fw / 2 - 6 * U), -fh / 2 + 4 * U); ctx.rotate(sx * 0.7); ctx.fillRect(-34 * U, -10 * U, 68 * U, 20 * U); ctx.restore(); }
  } else if (style === "pinned") {
    ctx.fillStyle = "#c1121f"; ctx.strokeStyle = INK; ctx.lineWidth = 2 * U;
    ctx.beginPath(); ctx.arc(0, -fh / 2 + bd * 0.5, 9 * U, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.beginPath(); ctx.arc(-3 * U, -fh / 2 + bd * 0.5 - 3 * U, 3 * U, 0, 6.283); ctx.fill();
  }
  if (p.caption) {
    const fs = Math.max(26 * U, Math.min(44 * U, w * 0.07));
    ctx.font = `700 ${fs}px ${HAND}`; ctx.direction = "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (style === "polaroid") { ctx.fillStyle = INK; ctx.fillText(p.caption, 0, fh / 2 - bottom / 2); }
    else {
      const tw = ctx.measureText(p.caption).width + fs;
      ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * U;
      ctx.save(); ctx.rotate(-1.5 * D);
      rounded(ctx, -tw / 2, fh / 2 - fs * 0.2, tw, fs * 1.5, 6 * U); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.fillText(p.caption, 0, fh / 2 + fs * 0.55);
      ctx.restore();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ hand lettering: bubbles and signs */
function wrapText(ctx, text, max) {
  const words = text.split(/\s+/), lines = [];
  let cur = "";
  for (const w of words) { const n = cur ? cur + " " + w : w; if (ctx.measureText(n).width > max && cur) { lines.push(cur); cur = w; } else cur = n; }
  if (cur) lines.push(cur);
  return lines;
}
function drawBubble(ctx, f, head, t, s) {
  if (f.sayAt == null || t < f.sayAt) return;
  const e = t - f.sayAt;
  const k = e < 0.35 ? back(e / 0.35) : 1;
  const fade = clamp((s.end - t) / 0.25);
  const fs = Math.max(30, 40 * U);
  ctx.save();
  ctx.font = `700 ${fs}px ${HAND}`;
  ctx.direction = "rtl";
  const lines = wrapText(ctx, f.say, W * 0.26);
  const tw = Math.max(...lines.map(l => ctx.measureText(l).width));
  const pad = fs * 0.55, bw = tw + pad * 2, bh = lines.length * fs * 1.25 + pad * 1.3;
  const side = f.x > 0.6 ? -1 : 1;
  let bx = head.x + side * 30 * U - (side < 0 ? bw : 0), by = head.top - bh - 18 * U;
  bx = clamp(bx, 24 * U, W - bw - 24 * U); by = clamp(by, 24 * U, H - bh - 24 * U);
  ctx.globalAlpha *= fade;
  ctx.translate(bx + bw / 2, by + bh / 2); ctx.scale(k, k); ctx.translate(-(bx + bw / 2), -(by + bh / 2));
  ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = INK; ctx.lineWidth = 3.4 * U;
  rounded(ctx, bx, by, bw, bh, bh * 0.4); ctx.fill(); ctx.stroke();
  // Tail toward the speaker.
  const tx = clamp(head.x, bx + bh * 0.4, bx + bw - bh * 0.4);
  ctx.beginPath(); ctx.moveTo(tx - 12 * U, by + bh - 2 * U); ctx.lineTo(head.x + side * 6 * U, head.top + 4 * U); ctx.lineTo(tx + 12 * U, by + bh - 2 * U); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(tx - 12 * U, by + bh); ctx.lineTo(head.x + side * 6 * U, head.top + 4 * U); ctx.lineTo(tx + 12 * U, by + bh); ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  lines.forEach((l, n) => ctx.fillText(l, bx + bw / 2, by + pad * 0.65 + fs * 0.62 + n * fs * 1.25));
  ctx.restore();
}
function drawLabel(ctx, l, n, s, t) {
  if (t < l.at) return;
  const e = t - l.at, kind = l.kind || "tag";
  const k = kind === "stamp" ? lerp(2.2, 1, out3(e / 0.22)) : e < 0.4 ? back(e / 0.4) : 1;
  if (kind === "plaque") return drawPlaque(ctx, l, t);
  if (kind === "chalk") return drawChalk(ctx, l, t);
  const fs = (kind === "sign" ? 54 : kind === "stamp" ? 62 : kind === "note" ? 42 : 38) * U;
  ctx.save();
  ctx.font = `700 ${fs}px ${HAND}`;
  ctx.direction = "rtl";
  const tw = ctx.measureText(l.text).width;
  const pad = fs * 0.5, bw = tw + pad * 2, bh = fs * 1.6;
  const x = clamp(l.x * W, bw / 2 + 20 * U, W - bw / 2 - 20 * U), y = clamp(l.y * H, bh / 2 + 20 * U, H - bh / 2 - 20 * U);
  const rot = (kind === "tag" ? 0 : [-3, 2.5, -1.5, 3][n % 4]) * D;
  // A pointer line drawn by hand to what the tag names.
  if (l.to && kind === "tag") {
    const q = out3(e / 0.5), tx = l.to.x * W, ty = l.to.y * H;
    ctx.strokeStyle = "#fffdf6"; ctx.lineWidth = 7 * U; ctx.lineCap = "round";
    const mx = lerp(x, tx, 0.5) + 30 * U, my = lerp(y, ty, 0.5) - 30 * U;
    const ex = lerp(x, tx, q), ey = lerp(y, ty, q);
    for (const [c, w] of [["#fffdf6", 8 * U], [INK, 3.4 * U]]) {
      ctx.strokeStyle = c; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(lerp(x, mx, q), lerp(y, my, q), ex, ey); ctx.stroke();
    }
    if (q > 0.95) { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(tx, ty, 6 * U, 0, 6.283); ctx.fill(); }
  }
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(k, k);
  ctx.globalAlpha *= clamp(e / 0.12);
  if (kind === "stamp") {
    ctx.strokeStyle = "#c1121f"; ctx.lineWidth = 6 * U; ctx.fillStyle = "rgba(255,240,235,.15)";
    rounded(ctx, -bw / 2, -bh / 2, bw, bh, 8 * U); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#c1121f";
  } else {
    if (kind === "sign") {
      // Two strings from above: a board hanging in the scene.
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * U;
      ctx.beginPath(); ctx.moveTo(-bw * 0.3, -bh / 2); ctx.lineTo(-bw * 0.15, -bh / 2 - 34 * U); ctx.lineTo(bw * 0.15, -bh / 2 - 34 * U); ctx.lineTo(bw * 0.3, -bh / 2); ctx.stroke();
    }
    ctx.fillStyle = kind === "note" ? "#f6d65b" : kind === "sign" ? "#e9d6ad" : "#fffdf6";
    ctx.strokeStyle = INK; ctx.lineWidth = (kind === "tag" ? 3.4 : 4.2) * U;
    ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 14 * U; ctx.shadowOffsetY = 6 * U;
    rounded(ctx, -bw / 2, -bh / 2, bw, bh, (kind === "tag" ? 10 : 4) * U); ctx.fill();
    ctx.shadowColor = "transparent"; ctx.stroke();
    if (kind === "sign") { ctx.strokeStyle = "rgba(90,60,20,.35)"; ctx.lineWidth = 2 * U; for (let k2 = 1; k2 < 3; k2++) { ctx.beginPath(); ctx.moveTo(-bw / 2 + 6 * U, -bh / 2 + (bh * k2) / 3); ctx.lineTo(bw / 2 - 6 * U, -bh / 2 + (bh * k2) / 3 + 2 * U); ctx.stroke(); } }
    ctx.fillStyle = INK;
  }
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(l.text, 0, fs * 0.05);
  ctx.restore();
}

/** Chalk on the blackboard: the words appear stroke by stroke from the right, in rough white chalk, with the
 * stick moving along the writing edge — the same pace as the scratching sound (chalkSeconds in shared/cinema.ts). */
function drawChalk(ctx, l, t) {
  const dur = Math.min(2.6, 0.35 + [...l.text].length * 0.075), q = clamp((t - l.at) / dur);
  const fs = 84 * U;
  ctx.save();
  ctx.font = `700 ${fs}px ${HAND}`; ctx.direction = "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const tw = ctx.measureText(l.text).width;
  const x = clamp(l.x * W, tw / 2 + 40 * U, W - tw / 2 - 40 * U), y = clamp(l.y * H, fs, H - fs);
  // Arabic is written right to left: reveal from the right edge.
  const edge = x + tw / 2 - tw * q;
  ctx.beginPath(); ctx.rect(edge - 4 * U, y - fs, tw + 60 * U, fs * 2); ctx.clip();
  // Chalk grain: the same word laid several times with a tiny offset and low alpha, then a dusty halo.
  ctx.shadowColor = "rgba(240,244,235,.35)"; ctx.shadowBlur = 6 * U;
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = `rgba(242,245,236,${k ? 0.28 : 0.82})`;
    ctx.fillText(l.text, x + Math.sin(k * 2.1) * 1.6 * U, y + Math.cos(k * 1.7) * 1.4 * U);
  }
  ctx.shadowBlur = 0;
  // Specks of board showing through the strokes (board colour, so outside the letters they vanish).
  const fr = v => v - Math.floor(v);
  ctx.fillStyle = "rgba(36,51,43,.7)";
  for (let k = 0; k < Math.round(tw / U * 0.6); k++) ctx.fillRect(x - tw / 2 + fr(Math.sin(k * 12.9898) * 43758.5) * tw, y - fs * 0.45 + fr(Math.sin(k * 78.233) * 12345.7) * fs * 0.9, 2.6 * U, 2.6 * U);
  ctx.restore();
  // The stick itself while writing.
  if (q > 0 && q < 1) {
    ctx.save(); ctx.translate(edge, y + fs * 0.1 + Math.sin(t * 40) * 6 * U); ctx.rotate(-0.6);
    ctx.fillStyle = "#f4f1e8"; ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 2 * U;
    ctx.fillRect(-8 * U, -46 * U, 16 * U, 46 * U); ctx.strokeRect(-8 * U, -46 * U, 16 * U, 46 * U);
    ctx.restore();
  }
}

/** A revered person shown without any picture: a dignified framed plaque with the name and the honorific beneath. */
function drawPlaque(ctx, l, t) {
  const e = t - l.at, q = out3(e / 0.7);
  const fs = 78 * U, ss = 40 * U;
  ctx.save();
  ctx.font = `700 ${fs}px ${HAND}`; ctx.direction = "rtl";
  const tw = Math.max(ctx.measureText(l.text).width, (ctx.font = `600 ${ss}px ${HAND}`, ctx.measureText(l.sub || "").width));
  const bw = tw + 150 * U, bh = (l.sub ? 250 : 180) * U;
  const x = clamp(l.x * W, bw / 2 + 20 * U, W - bw / 2 - 20 * U), y = clamp(l.y * H, bh / 2 + 20 * U, H - bh / 2 - 20 * U);
  ctx.translate(x, y);
  ctx.globalAlpha *= clamp(e / 0.5);
  ctx.scale(lerp(0.92, 1, q), lerp(0.92, 1, q));
  // Light behind the plaque.
  const glow = ctx.createRadialGradient(0, 0, bh * 0.2, 0, 0, bw * 0.75);
  glow.addColorStop(0, "rgba(255,236,170,.55)"); glow.addColorStop(1, "rgba(255,236,170,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, bw * 0.75, 0, 6.283); ctx.fill();
  ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 30 * U; ctx.shadowOffsetY = 10 * U;
  const bg = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
  bg.addColorStop(0, "#1f4a33"); bg.addColorStop(1, "#123222");
  ctx.fillStyle = bg; rounded(ctx, -bw / 2, -bh / 2, bw, bh, 18 * U); ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#d9b45a"; ctx.lineWidth = 6 * U; rounded(ctx, -bw / 2, -bh / 2, bw, bh, 18 * U); ctx.stroke();
  ctx.lineWidth = 2 * U; rounded(ctx, -bw / 2 + 14 * U, -bh / 2 + 14 * U, bw - 28 * U, bh - 28 * U, 12 * U); ctx.stroke();
  // Small gold diamonds at the corners.
  ctx.fillStyle = "#d9b45a";
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.save(); ctx.translate(sx * (bw / 2 - 14 * U), sy * (bh / 2 - 14 * U)); ctx.rotate(Math.PI / 4); ctx.fillRect(-7 * U, -7 * U, 14 * U, 14 * U); ctx.restore(); }
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `700 ${fs}px ${HAND}`; ctx.fillStyle = "#f6e7b8";
  ctx.fillText(l.text, 0, l.sub ? -bh * 0.13 : 0);
  if (l.sub) {
    ctx.strokeStyle = "rgba(217,180,90,.7)"; ctx.lineWidth = 2 * U;
    ctx.beginPath(); ctx.moveTo(-tw * 0.35, bh * 0.08); ctx.lineTo(tw * 0.35, bh * 0.08); ctx.stroke();
    ctx.font = `600 ${ss}px ${HAND}`; ctx.fillStyle = "#e9d49a";
    ctx.fillText(l.sub, 0, bh * 0.26);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ one scene, whole */
export function drawScene(ctx, s, t, alpha = 1) {
  if (s.draw) s.image = backdropOf(s);
  if (!s.image) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const v = viewOf(s, t);
  ctx.drawImage(s.image, v.sx, v.sy, v.sw, v.sh, 0, 0, W, H);
  // A soft floor shade so the characters stand on the picture, not float over it.
  const g = ctx.createLinearGradient(0, H * 0.62, 0, H);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.22)");
  ctx.fillStyle = g; ctx.fillRect(0, H * 0.62, W, H * 0.38);
  drawAir(ctx, s, t);
  (s.photos || []).forEach((p, n) => drawPhoto(ctx, p, n, t));
  const heads = (s.figures || []).map((f, i) => drawFigure(ctx, f, s, t, i));
  (s.labels || []).forEach((l, n) => drawLabel(ctx, l, n, s, t));
  (s.figures || []).forEach((f, i) => { if (heads[i]) drawBubble(ctx, f, heads[i], t, s); });
  ctx.restore();
}
