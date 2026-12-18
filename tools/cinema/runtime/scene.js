/**
 * Illustrated scenes: a drawn background (re-framed per shot with a slow camera), the studio's own characters drawn
 * in ink and acting on it (poses, blinking, talking, walking), hand-lettered signs and speech bubbles inside the
 * picture, and living air (smoke, dust, fire, rain…). Everything is a pure function of time, like the rest of the
 * runtime, so any frame can be drawn on its own.
 */
import { paintBackdrop, mapProjection } from "./backdrops.js";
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
  // A lesson keeps the board still: the chalk is written in screen space and must stay on the slate.
  const m = s.lesson ? "still" : s.motion || "in";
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

/* ------------------------------------------------------------------ air: smoke, dust, fire, rain, ash, embers, papers */
export function drawAir(ctx, s, t) {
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
  if (fx === "ash") {
    // Ash after a strike: grey flakes tumbling down, a few still glowing.
    for (let i = 0; i < 130; i++) {
      const x0 = r() * W, sp = 22 + r() * 46, ph = r() * 40, sz = (2.2 + r() * 4.5) * U, hot = r() < 0.12, spin = (r() - 0.5) * 4;
      const y = ((lt * sp * U + ph * 50) % (H + 60)) - 30, x = x0 + Math.sin(lt * 0.7 + i * 1.3) * 34 * U + lt * 6 * U;
      ctx.save(); ctx.translate(x % W, y); ctx.rotate(lt * spin + i);
      ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(lt * 1.6 + i)));
      if (hot) { ctx.globalCompositeOperation = "screen"; ctx.fillStyle = `rgba(255,${120 + ((i * 37) % 80)},50,${0.55 + 0.35 * Math.sin(lt * 7 + i)})`; }
      else { ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = `rgba(${150 + ((i * 13) % 60)},${146 + ((i * 13) % 56)},${140 + ((i * 13) % 50)},${0.45 + 0.3 * r()})`; }
      ctx.beginPath(); ctx.moveTo(-sz, -sz * 0.4); ctx.lineTo(sz * 0.3, -sz); ctx.lineTo(sz, sz * 0.2); ctx.lineTo(-sz * 0.2, sz * 0.8); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  if (fx === "embers") {
    // Embers rising from below, flickering, each with a short glowing tail.
    ctx.globalCompositeOperation = "screen";
    const g = ctx.createLinearGradient(0, H, 0, H * 0.6);
    g.addColorStop(0, `rgba(255,110,30,${0.16 + 0.04 * Math.sin(lt * 6)})`); g.addColorStop(1, "rgba(255,110,30,0)");
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.6, W, H * 0.4);
    for (let i = 0; i < 110; i++) {
      const x0 = r() * W, sp = 60 + r() * 150, ph = r() * 30, sz = (1.4 + r() * 3) * U;
      const y = H + 20 - ((lt * sp * U + ph * 60) % (H * 1.05)), x = x0 + Math.sin(lt * 1.8 + i) * 26 * U;
      const a = (0.35 + 0.5 * r()) * (0.6 + 0.4 * Math.sin(lt * 11 + i * 2.1)) * clamp(y / (H * 0.25));
      ctx.strokeStyle = `rgba(255,${130 + ((i * 29) % 90)},60,${a * 0.5})`; ctx.lineWidth = sz * 0.8;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(lt * 1.8 + i) * 5 * U, y + sp * 0.08 * U); ctx.stroke();
      ctx.fillStyle = `rgba(255,${170 + ((i * 29) % 80)},90,${a})`;
      ctx.beginPath(); ctx.arc(x, y, sz, 0, 6.283); ctx.fill();
    }
  }
  if (fx === "papers") {
    // Loose sheets blown across the frame, turning over as they fly.
    for (let i = 0; i < 9; i++) {
      const period = 5 + r() * 4, ph = r() * period, dir = r() < 0.5 ? 1 : -1, y0 = H * (0.1 + r() * 0.7), sw = (70 + r() * 60) * U;
      const q = ((lt + ph) % period) / period;
      const x = dir > 0 ? lerp(-sw * 2, W + sw * 2, q) : lerp(W + sw * 2, -sw * 2, q);
      const y = y0 + Math.sin(q * 6.283 * 1.5 + i) * 60 * U + q * 120 * U;
      ctx.save(); ctx.globalCompositeOperation = "source-over";
      ctx.translate(x, y); ctx.rotate(Math.sin(q * 9 + i) * 0.7 + dir * q * 1.4);
      const flip = Math.cos(q * 6.283 * 2 + i);
      ctx.scale(Math.max(0.08, Math.abs(flip)), 1);
      ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 14 * U; ctx.shadowOffsetY = 8 * U;
      ctx.fillStyle = flip > 0 ? "#efe6d0" : "#d9cdb0";
      ctx.fillRect(-sw / 2, -sw * 0.65, sw, sw * 1.3);
      ctx.shadowColor = "transparent";
      if (flip > 0) { ctx.fillStyle = "rgba(27,23,18,.35)"; for (let k = 0; k < 7; k++) ctx.fillRect(-sw * 0.38, -sw * 0.5 + k * sw * 0.15, sw * (0.5 + ((k * 7 + i) % 4) * 0.08), 2.4 * U); }
      ctx.restore();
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
  const maxH = H * (p.maxH || 0.62);
  if (h > maxH) { h = maxH; w = (h * iw) / ih; }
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

/* ------------------------------------------------------------------ the teacher's lesson on the board */
/*
 * A man seen from behind (the channel's host, never his face) stands at the blackboard and writes the lesson in chalk,
 * line under line, right to left. He walks to each line, his hand moves along the writing edge, then he steps aside
 * to the left of the board so every word can be read. The board text stays until the shot ends.
 */
const BOARD = { right: 0.885, left: 0.27, top: 0.12, bottom: 0.68, rest: 0.15 };
// A person's card: the photograph is pinned on the right of the slate, so the chalk keeps to its left.
const PINNED_RIGHT = 0.635;
const scaleOf = k => (k.kind === "logo" ? 2.3 : k.kind === "title" ? 1.25 : 1);
/** A board in Latin letters (the English channels) reads left to right: everything on it is the mirror image. */
const isLtr = s => s.dir === "ltr";
/** The slate's writing area (fractions of the frame) and its starting chalk size. */
function slateBox(s) {
  if (s._box) return s._box;
  let b;
  if (s.duo && W > H) b = duoGeo(s).chalk;
  else {
    const right = s.photos && s.photos.length && !s.evidence ? PINNED_RIGHT : BOARD.right;
    b = { left: BOARD.left, right, top: BOARD.top, bottom: BOARD.bottom, fs: 80 };
    // Left to right: the writing starts at the left, a pinned photo sits on the left, the host rests on the right.
    if (isLtr(s)) b = { ...b, left: 1 - b.right, right: 1 - b.left };
  }
  s._box = b;
  return b;
}
function lessonLayout(ctx, s) {
  if (s._lesson) return s._lesson;
  const items = (s.board || []).filter(b => b.kind !== "strike");
  const box = slateBox(s), ltr = isLtr(s);
  const right = box.right * W, left = box.left * W;
  const maxW = right - left;
  // The channel's opening is centred on the slate; a lesson starts at its top right (top left in Latin letters).
  const centred = !!s.intro;
  // Large chalk with air between the lines (a slate holds a title and four lines; more go on a fresh board).
  let fs = box.fs * U;
  const lineH = k => scaleOf(k) * fs * (k.kind === "logo" ? 1.62 : 1.62);
  // Shrink the whole lesson until it fits between the top and bottom of the slate.
  for (let n = 0; n < 12; n++) {
    const total = items.reduce((a, k) => a + lineH(k), 0);
    if (total <= (box.bottom - box.top) * H) break;
    fs *= 0.92;
  }
  const total = items.reduce((a, k) => a + lineH(k), 0);
  let y = centred ? box.top * H + Math.max(0, ((box.bottom - box.top) * H - total) / 2) : box.top * H, num = s.numFrom || 0;
  const mid = ((box.left + box.right) / 2) * W;
  const lay = items.map(k => {
    const size = scaleOf(k) * fs;
    const lead = k.kind === "num" || k.kind === "arrow" || k.kind === "line" ? size * 1.1 : 0;
    ctx.font = `700 ${size}px ${HAND}`;
    let tw = ctx.measureText(k.text).width, sz = size;
    if (tw + lead > maxW) { sz = size * (maxW - lead) / tw; ctx.font = `700 ${sz}px ${HAND}`; tw = ctx.measureText(k.text).width; }
    const h = lineH(k);
    // x: where the writing starts (the right end in Arabic, the left end in Latin letters); sg: the way it runs.
    const x = ltr ? (centred ? mid - tw / 2 : left + lead) : (centred ? mid + tw / 2 : right - lead);
    const row = { ...k, size: sz, tw, lead: centred ? 0 : lead, y: y + h / 2, x, sg: ltr ? 1 : -1, right: ltr ? x + tw : x, n: k.kind === "num" ? ++num : 0 };
    y += h;
    return row;
  });
  s._lesson = lay;
  return lay;
}
function chalkText(ctx, text, x, y, size, from, q, ltr = false) {
  // x is where the writing starts (the right end in Arabic, the left end in Latin letters); q reveals from there.
  ctx.save();
  ctx.font = `700 ${size}px ${HAND}`; ctx.direction = ltr ? "ltr" : "rtl"; ctx.textAlign = ltr ? "left" : "right"; ctx.textBaseline = "middle";
  const tw = ctx.measureText(text).width;
  const edge = ltr ? x + tw * q : x - tw * q;
  ctx.beginPath();
  if (ltr) ctx.rect(x - 56 * U, y - size, tw * q + 60 * U, size * 2);
  else ctx.rect(edge - 4 * U, y - size, tw + 60 * U, size * 2);
  ctx.clip();
  ctx.shadowColor = "rgba(240,244,235,.35)"; ctx.shadowBlur = 6 * U;
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = `rgba(242,245,236,${k ? 0.28 : 0.84})`;
    ctx.fillText(text, x + Math.sin(k * 2.1 + from) * 1.6 * U, y + Math.cos(k * 1.7) * 1.4 * U);
  }
  ctx.shadowBlur = 0;
  const fr = v => v - Math.floor(v);
  const x0 = ltr ? x : x - tw;
  ctx.fillStyle = "rgba(36,51,43,.7)";
  for (let k = 0; k < Math.round(tw / U * 0.6); k++) ctx.fillRect(x0 + fr(Math.sin((k + from) * 12.9898) * 43758.5) * tw, y - size * 0.45 + fr(Math.sin(k * 78.233) * 12345.7) * size * 0.9, 2.6 * U, 2.6 * U);
  ctx.restore();
  return edge;
}
function chalkStroke(ctx, pts, q, w = 5) {
  // A rough chalk line through the points, drawn up to q.
  if (q <= 0) return;
  ctx.save();
  ctx.strokeStyle = "rgba(242,245,236,.85)"; ctx.lineWidth = w * U; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(240,244,235,.3)"; ctx.shadowBlur = 5 * U;
  let len = 0; const seg = [];
  for (let k = 1; k < pts.length; k++) { const d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); seg.push(d); len += d; }
  let left = len * clamp(q);
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length && left > 0; k++) {
    const r = Math.min(1, left / seg[k - 1]);
    ctx.lineTo(lerp(pts[k - 1][0], pts[k][0], r), lerp(pts[k - 1][1], pts[k][1], r));
    left -= seg[k - 1];
  }
  ctx.stroke(); ctx.restore();
}
/** The chalk written so far; returns where the writing hand is (null when nothing is being written). */
function chalkPass(ctx, s, t, lay) {
  const strikes = (s.board || []).filter(b => b.kind === "strike");
  const ltr = isLtr(s), m = ltr ? -1 : 1, side = ltr ? "left" : undefined;
  let hand = null;
  lay.forEach((k, i) => {
    if (t < k.at) return;
    const q = clamp((t - k.at) / k.dur);
    // Text takes most of the time; a title's underline or a box is drawn in the last part.
    const deco = k.kind === "title" || k.kind === "box" || k.kind === "logo";
    const qt = deco ? clamp(q / 0.78) : q, qd = deco ? clamp((q - 0.78) / 0.22) : 0;
    const S = k.x, sg = k.sg, E = f => S + sg * k.tw * f;
    if (k.lead) {
      const cx = S - sg * k.lead * 0.55;
      if (k.kind === "num") {
        chalkStroke(ctx, Array.from({ length: 25 }, (_, a) => [cx + Math.cos(a / 24 * 6.4 - 1.6) * k.size * 0.42, k.y + Math.sin(a / 24 * 6.4 - 1.6) * k.size * 0.42]), clamp(qt * 4), 4);
        if (qt > 0.2) chalkText(ctx, String(k.n), cx + m * k.size * 0.2, k.y + k.size * 0.04, k.size * 0.62, i * 7, 1, ltr);
      } else if (k.kind === "arrow") {
        chalkStroke(ctx, [[cx + m * k.size * 0.45, k.y], [cx - m * k.size * 0.4, k.y], [cx - m * k.size * 0.12, k.y - k.size * 0.28], [cx - m * k.size * 0.4, k.y], [cx - m * k.size * 0.12, k.y + k.size * 0.28]], clamp(qt * 4), 5);
      } else {
        chalkStroke(ctx, [[cx - 4 * U, k.y], [cx + 4 * U, k.y + 2 * U]], clamp(qt * 6), 12);
      }
    }
    const edge = chalkText(ctx, k.text, S, k.y, k.size, i * 3, qt, ltr);
    if (k.kind === "title") chalkStroke(ctx, [[S, k.y + k.size * 0.72], [E(0.5), k.y + k.size * 0.76], [E(1), k.y + k.size * 0.7]], qd, 5);
    // The channel's name: a long double stroke under it, the second one shorter, like a signature.
    if (k.kind === "logo") {
      chalkStroke(ctx, [[S - sg * k.size * 0.15, k.y + k.size * 0.62], [E(0.5), k.y + k.size * 0.68], [S + sg * (k.tw + k.size * 0.15), k.y + k.size * 0.6]], qd, 9);
      chalkStroke(ctx, [[E(0.2), k.y + k.size * 0.8], [E(0.8), k.y + k.size * 0.83]], clamp((qd - 0.5) * 2), 6);
    }
    if (k.kind === "box") {
      const p = 18 * U, x0 = S - sg * p, x1 = S + sg * (k.tw + p), y0 = k.y - k.size * 0.75, y1 = k.y + k.size * 0.75;
      chalkStroke(ctx, [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], qd, 5);
    }
    // The hand rises to the slate as the line starts (and comes down after it, below).
    if (q < 1) hand = { x: qd > 0 ? lerp(S, E(1), qd) : edge, y: k.y + k.size * 0.2, side, q: clamp((t - k.at) / 0.28) };
  });
  if (!hand) {
    const done = lay.filter(k => t >= k.at + k.dur && t < k.at + k.dur + 0.45).pop();
    if (done) hand = { x: done.x + done.sg * done.tw, y: done.y + done.size * 0.2, side, q: 1 - clamp((t - done.at - done.dur) / 0.45) };
  }
  // Lines crossed out on a later word.
  for (const st of strikes) {
    const k = lay[st.target ?? 0];
    if (!k || t < st.at) continue;
    const q = clamp((t - st.at) / st.dur);
    chalkStroke(ctx, [[k.x - k.sg * 10 * U, k.y + k.size * 0.05], [k.x + k.sg * (k.tw + 10 * U), k.y - k.size * 0.08]], q, 7);
    if (q < 1) hand = { x: lerp(k.x, k.x + k.sg * k.tw, q), y: k.y, side, q: clamp((t - st.at) / 0.28) };
  }
  return hand;
}
function drawLesson(ctx, s, t) {
  const lay = lessonLayout(ctx, s);
  const hand = chalkPass(ctx, s, t, lay);
  drawTeacher(ctx, s, t, lay, hand);
}
/** Where the teacher stands: walking to each line before it is written, following his hand, then aside to read. */
function teacherX(s, t, lay) {
  const ltr = isLtr(s);
  // Arabic: he rests left of the slate and stands left of his hand; Latin letters: the mirror image.
  const rest = (ltr ? 1 - BOARD.rest : BOARD.rest) * W, reach = 0.085 * W;
  const startOf = k => k.x + k.sg * reach, endOf = k => k.x + k.sg * (k.tw + reach * 0.6);
  let x = rest;
  for (let i = 0; i < lay.length; i++) {
    const k = lay[i], prev = i ? lay[i - 1] : null;
    const from = prev && k.at - (prev.at + prev.dur) < 1.4 ? endOf(prev) : rest;
    if (t < k.at - 0.8) break;
    if (t < k.at) { x = lerp(from, startOf(k), inOut(clamp((t - (k.at - 0.8)) / 0.8))); break; }
    if (t < k.at + k.dur) { x = lerp(startOf(k), endOf(k), clamp((t - k.at) / k.dur)); break; }
    const next = lay[i + 1];
    const back = next && next.at - (k.at + k.dur) < 1.4 ? null : clamp((t - (k.at + k.dur)) / 0.9);
    x = back == null ? endOf(k) : lerp(endOf(k), rest, inOut(back));
  }
  return ltr ? Math.min(rest, Math.max(W * 0.14, x)) : Math.max(rest, Math.min(W * 0.86, x));
}
function drawTeacher(ctx, s, t, lay, hand, atX, walking = false, speed = null) {
  // A grown man in front of a big board: about two thirds of the frame's height from the shoulders down.
  // A vertical frame keeps him to the width of the screen (the board stays readable beside him).
  const u = (Math.min(H, W * 1.2) / 1000) * 1.42;
  const x = atX ?? teacherX(s, t, lay);
  // How fast he goes (px/s) blends him smoothly between standing and walking: no snap from one to the other.
  const v = speed ?? (atX == null ? Math.abs(teacherX(s, t + 0.06, lay) - teacherX(s, t - 0.06, lay)) / 0.12 : walking ? 260 * u : 0);
  const walk = inOut(clamp(v / (240 * u)));
  // The gait follows the ground he covers (feet do not slide): one stride every ~110 px of travel.
  const ph = (x / (55 * u)) * Math.PI;
  const breath = Math.sin(t * 1.35), sway = Math.sin(t * 0.55 + 1.3);
  const bob = walk * (1 - Math.cos(2 * ph)) * 3.2 * u + (1 - walk) * breath * 1.3 * u;
  const shY = H * 0.56 - bob, headY = shY - 66 * u;
  const shirt = "#7fa6c9", shirtD = "#5d83a6", pants = "#2f3540", hair = "#1d1a18", skin = "#c79a72";
  // Where his hand goes, eased: it rises to the board or the pin and comes back down (q: 0 at rest, 1 there).
  const reach = hand ? inOut(clamp(hand.q ?? 1)) : 0;
  ctx.save();
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  const ink = w => { ctx.strokeStyle = INK; ctx.lineWidth = w * u; ctx.stroke(); };
  // His weight shifts from foot to foot while he stands, and he leans into his stride or toward his hand.
  const toward = hand ? clamp((hand.x - x) / (300 * u), -1, 1) : 0;
  const lean = (1 - walk) * sway * 0.7 * D + walk * Math.sin(ph) * 1.4 * D + reach * toward * 2.2 * D;
  ctx.translate(x, H); ctx.rotate(lean); ctx.translate(-x, -H);
  // Shadow on the floor.
  ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(x, H * 0.99, 95 * u, 16 * u, 0, 0, 6.283); ctx.fill();
  // Legs: trousers to the bottom of the frame, a step when walking.
  const step = walk * Math.sin(ph) * 15 * u;
  ctx.fillStyle = pants;
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + sd * 6 * u, shY + 205 * u); ctx.lineTo(x + sd * 46 * u, shY + 205 * u);
    ctx.lineTo(x + sd * 44 * u + sd * step, H + 20 * u); ctx.lineTo(x + sd * 8 * u + sd * step, H + 20 * u); ctx.closePath(); ctx.fill(); ink(3);
  }
  // Torso: a shirt seen from behind, a belt, the fold of the back.
  const torso = new Path2D();
  torso.moveTo(x - 68 * u, shY + 8 * u);
  torso.quadraticCurveTo(x - 76 * u, shY + 110 * u, x - 56 * u, shY + 212 * u);
  torso.lineTo(x + 56 * u, shY + 212 * u);
  torso.quadraticCurveTo(x + 76 * u, shY + 110 * u, x + 68 * u, shY + 8 * u);
  torso.quadraticCurveTo(x, shY - 16 * u, x - 68 * u, shY + 8 * u);
  ctx.fillStyle = shirt; ctx.fill(torso);
  ctx.save(); ctx.clip(torso);
  ctx.strokeStyle = shirtD; ctx.lineWidth = 3 * u;
  ctx.beginPath(); ctx.moveTo(x, shY + 10 * u); ctx.lineTo(x, shY + 200 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 50 * u, shY + 30 * u); ctx.quadraticCurveTo(x, shY + 50 * u, x + 50 * u, shY + 30 * u); ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.fillRect(x + 20 * u, shY, 60 * u, 220 * u);
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.4 * u; ctx.stroke(torso);
  ctx.fillStyle = "#3a2c22"; ctx.fillRect(x - 54 * u, shY + 196 * u, 108 * u, 16 * u); ctx.strokeStyle = INK; ctx.lineWidth = 2.4 * u; ctx.strokeRect(x - 54 * u, shY + 196 * u, 108 * u, 16 * u);
  // Left arm (screen left) hangs, the hand holding the eraser or resting.
  const lsx = x - 62 * u, lsy = shY + 18 * u;
  const arm = (sx, sy, hx, hy, bend) => {
    const ex = (sx + hx) / 2 + bend * 26 * u, ey = (sy + hy) / 2 + 18 * u;
    ctx.strokeStyle = INK; ctx.lineWidth = 36 * u; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(ex, ey, hx, hy); ctx.stroke();
    ctx.strokeStyle = shirt; ctx.lineWidth = 29.5 * u; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(ex, ey, hx, hy); ctx.stroke();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(hx, hy, 13 * u, 15 * u, 0, 0, 6.283); ctx.fill(); ink(2.4);
  };
  // The hand that works: his right one (screen right) for Arabic chalk and for pins on his right, the left one for
  // Latin chalk (he stands right of the line he writes) and for pins on his left.
  const reachTo = (sx, sy) => {
    const d = Math.hypot(hand.x - sx, hand.y - sy), max = 290 * u;
    const k = d > max ? max / d : 1;
    return [sx + (hand.x - sx) * k, sy + (hand.y - sy) * k];
  };
  const chalkIn = (hx, hy, rot) => {
    ctx.save(); ctx.translate(hx + (rot > 0 ? 6 : -6) * u, hy - 4 * u); ctx.rotate(rot);
    ctx.fillStyle = "#f4f1e8"; ctx.fillRect(-5 * u, -22 * u, 10 * u, 24 * u); ctx.strokeStyle = "rgba(0,0,0,.4)"; ctx.lineWidth = 1.5 * u; ctx.strokeRect(-5 * u, -22 * u, 10 * u, 24 * u);
    ctx.restore();
  };
  const leftHand = !!(hand && hand.side === "left");
  if (leftHand) {
    const [tx, ty] = reachTo(lsx, lsy);
    const hx = lerp(x - 80 * u, tx, reach), hy = lerp(shY + 188 * u, ty, reach);
    arm(lsx, lsy, hx, hy, -1);
    chalkIn(hx, hy, 0.5);
  } else arm(lsx, lsy, x - 80 * u - walk * Math.sin(ph) * 16 * u, shY + 188 * u + walk * Math.abs(Math.sin(ph)) * 4 * u, -1);
  // Right arm: up to the board when writing, else down with the chalk, pointing at the last line now and then.
  const rsx = x + 62 * u, rsy = shY + 18 * u;
  let hx, hy;
  const restX = x + 80 * u + walk * Math.sin(ph) * 16 * u, restY = shY + 185 * u + (1 - walk) * Math.sin(t * 1.4) * 3 * u + walk * Math.abs(Math.sin(ph)) * 4 * u;
  if (hand && !leftHand) { const [tx, ty] = reachTo(rsx, rsy); hx = lerp(restX, tx, reach); hy = lerp(restY, ty, reach); }
  else { hx = restX; hy = restY; }
  arm(rsx, rsy, hx, hy, 1);
  if (hand && !leftHand) chalkIn(hx, hy, -0.5);
  // Neck and the back of the head: short dark hair, the ears just showing.
  ctx.fillStyle = skin; ctx.fillRect(x - 17 * u, headY + 30 * u, 34 * u, 44 * u); ctx.strokeStyle = INK; ctx.lineWidth = 2.4 * u; ctx.strokeRect(x - 17 * u, headY + 30 * u, 34 * u, 44 * u);
  for (const sd of [-1, 1]) { ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(x + sd * 41 * u, headY + 4 * u, 9 * u, 15 * u, 0, 0, 6.283); ctx.fill(); ink(2.2); }
  ctx.fillStyle = hair; ctx.beginPath(); ctx.ellipse(x + toward * reach * 4 * u, headY - 4 * u, 40 * u, 46 * u, toward * reach * 0.05, 0, 6.283); ctx.fill(); ink(3);
  // A little light on the crown of the hair.
  const gl = ctx.createRadialGradient(x - 12 * u, headY - 26 * u, 2 * u, x - 12 * u, headY - 26 * u, 30 * u);
  gl.addColorStop(0, "rgba(255,255,255,.14)"); gl.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(x, headY - 4 * u, 40 * u, 46 * u, 0, 0, 6.283); ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ living maps: city pins and moving arrows */
/*
 * On a map the cities pop in one after another, each with its name in hand lettering, then the arrows draw
 * themselves along a curve and end in a head and a pulse — placed from real coordinates through the map's own
 * projection and the shot's camera, so they stay on their place while the camera pushes in.
 */
function drawMapMarks(ctx, s, t) {
  const d = s.draw, img = s.image;
  if (!d || d.kind !== "map" || !img || (!d.cities?.length && !d.arrows?.length)) return;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const P = mapProjection(d, iw, ih), v = viewOf(s, t);
  const S = ([lo, la]) => { const [x, y] = P([lo, la]); return [((x - v.sx) * W) / v.sw, ((y - v.sy) * H) / v.sh]; };
  const e = t - s.start;
  (d.arrows || []).forEach((a, k) => {
    const q = out3((e - 0.9 - k * 0.6) / 1.4);
    if (q <= 0) return;
    const [x0, y0] = S(a.from), [x1, y1] = S(a.to);
    const mx = (x0 + x1) / 2 - (y1 - y0) * 0.22, my = (y0 + y1) / 2 + (x1 - x0) * 0.22 - Math.hypot(x1 - x0, y1 - y0) * 0.12;
    const pt = u => [(1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * y1];
    const col = a.color || "#c1121f";
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const [c, w] of [["rgba(245,236,214,.9)", 13], [col, 6.5]]) {
      ctx.strokeStyle = c; ctx.lineWidth = w * U; ctx.setLineDash(c === col ? [] : []);
      ctx.beginPath(); ctx.moveTo(x0, y0);
      for (let u = 0.04; u <= q + 1e-6; u += 0.04) { const [px, py] = pt(Math.min(u, q)); ctx.lineTo(px, py); }
      ctx.stroke();
    }
    const [hx, hy] = pt(q), [bx, by] = pt(Math.max(0, q - 0.04)), ang = Math.atan2(hy - by, hx - bx);
    ctx.translate(hx, hy); ctx.rotate(ang);
    ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * U;
    ctx.beginPath(); ctx.moveTo(14 * U, 0); ctx.lineTo(-16 * U, -13 * U); ctx.lineTo(-10 * U, 0); ctx.lineTo(-16 * U, 13 * U); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (q >= 1) {
      const p = clamp((e - 0.9 - k * 0.6 - 1.4) / 0.9);
      if (p < 1) { ctx.save(); ctx.strokeStyle = col; ctx.globalAlpha = 1 - p; ctx.lineWidth = 5 * U; ctx.beginPath(); ctx.arc(x1, y1, (18 + 60 * p) * U, 0, 6.283); ctx.stroke(); ctx.restore(); }
    }
  });
  // Each name takes the first free spot around its pin (above, below, right, left), so close cities stay readable.
  const fs = 38 * U, taken = [];
  ctx.font = `700 ${fs}px ${HAND}`;
  for (const c of d.cities || []) if (c.lat != null) { const [x, y] = S([c.lon, c.lat]); taken.push({ x, y, w: 30 * U, h: 30 * U }); }
  const pins = (d.cities || []).map((c, k) => {
    if (c.lat == null) return null;
    const [x, y] = S([c.lon, c.lat]);
    const name = c.ar || c.name, tw = ctx.measureText(name).width + 12 * U, th = fs * 1.15;
    const spots = [[0, -36 * U], [0, 38 * U], [tw / 2 + 20 * U, 0], [-tw / 2 - 20 * U, 0], [tw / 2 + 14 * U, -34 * U], [-tw / 2 - 14 * U, -34 * U], [tw / 2 + 14 * U, 34 * U], [-tw / 2 - 14 * U, 34 * U]];
    const hit = (cx, cy) => taken.some(r => Math.abs(r.x - cx) < (r.w + tw) / 2 && Math.abs(r.y - cy) < (r.h + th) / 2);
    let [lx, ly] = spots.find(([dx, dy]) => !hit(x + dx, y + dy)) ?? spots[0];
    taken.push({ x: x + lx, y: y + ly, w: tw, h: th });
    return { x, y, lx, ly, name, k };
  });
  for (const p of pins) {
    if (!p) continue;
    const a = e - 0.35 - p.k * 0.35;
    if (a < 0) continue;
    const k2 = a < 0.4 ? back(a / 0.4) : 1;
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(k2, k2);
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(0, 4 * U, 13 * U, 5 * U, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#c1121f"; ctx.strokeStyle = INK; ctx.lineWidth = 3 * U;
    ctx.beginPath(); ctx.arc(0, 0, 11 * U, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.arc(0, 0, 4 * U, 0, 6.283); ctx.fill();
    ctx.font = `700 ${fs}px ${HAND}`; ctx.direction = "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 8 * U; ctx.strokeStyle = "rgba(245,236,214,.95)"; ctx.strokeText(p.name, p.lx, p.ly);
    ctx.fillStyle = INK; ctx.fillText(p.name, p.lx, p.ly);
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ the investigation board */
/*
 * A dark corkboard under a desk lamp, like a detective's wall: polaroids pinned one by one with red pushpins, a
 * marker caption under each, yellow notes beside some, and red string pulled from pin to pin. The camera leans in
 * on each new pin, then steps back to the whole wall.
 */
// Every polaroid has the same shape (the photo is cropped to it), so the wall can be laid out before the photos load.
// sc: smaller polaroids on the narrower board of the two-boards wall.
const evSize = (big, plain, sc = 1) => { const w = (big ? 0.14 : 0.1) * (H > W ? W * 1.7 : W) * sc, pad = w * 0.06, ih = w * (plain ? 0.5 : 1.08), bottom = w * 0.3; return { w, pad, ih, bottom, fw: w + pad * 2, fh: ih + pad + bottom }; };
/** The whole frame as the investigation board: the host stands at its left, so the wall leans right. */
const EV_FULL = { x0: 0, y0: 0, x1: 1, y1: 1, sc: 1, cx: 0.585, cy: 0.53, rx: 0.31, ry: 0.28, top: 0.12, bottom: 0.1, side: 0.03 };
function evidenceLayout(s, box) {
  const key = box ? "_evd" : "_ev";
  if (s[key]) return s[key];
  const g = box || EV_FULL, ltr = isLtr(s);
  const pins = s.pins || [], n = pins.length;
  const r = rng(4242 + n * 7);
  s[key] = pins.map((p, i) => {
    const big = i === 0, plain = !(s.photos || []).some(ph => ph.pin === i);
    let x = g.cx, y = g.cy;
    if (i > 0) {
      // The others around the first one, on an ellipse, starting at the left and going round over the top.
      const k = n - 1, a = Math.PI * (1.08 + (2 * (i - 1)) / Math.max(k, 1)) + (r() - 0.5) * 0.12;
      x = g.cx + Math.cos(a) * g.rx + (r() - 0.5) * 0.015 * g.sc; y = g.cy + Math.sin(a) * g.ry + (r() - 0.5) * 0.015 * g.sc;
    }
    // Kept whole on the wall: clear of its edges, of the case title at the top and of the subtitles below.
    const z = evSize(big, plain, g.sc);
    x = clamp(x, g.x0 + (z.fw / 2) / W + g.side, g.x1 - (z.fw / 2) / W - g.side);
    y = clamp(y, g.y0 + (z.fh / 2) / H + g.top, g.y1 - (z.fh / 2) / H - g.bottom);
    let rot = (r() - 0.5) * 8 * D;
    // Latin letters: the wall is the mirror image (the host on its right, the case title at the top left).
    if (ltr) { x = g.x0 + g.x1 - x; rot = -rot; }
    // The note goes on the photo's outer side; on the two-boards wall, back inside when that side is the frame.
    let nside = x < (g.x0 + g.x1) / 2 ? -1 : 1;
    if (box && x - g.x0 < 0.085) nside = 1;
    if (box && g.x1 - x < 0.085) nside = -1;
    return { ...p, x, y, big, plain, rot, sc: g.sc, ltr, nside };
  });
  return s[key];
}
function evidencePoint(k) {
  const z = evSize(k.big, k.plain, k.sc);
  return { x: k.x * W, y: k.y * H - z.fh / 2 + z.pad * 0.4 };
}
function drawCork(ctx) {
  // Military olive, very dark (owner's choice), with the grain of an old felt wall.
  ctx.fillStyle = "#1b2014"; ctx.fillRect(-W * 0.2, -H * 0.2, W * 1.4, H * 1.4);
  const r = rng(77);
  for (let k = 0; k < 2600; k++) {
    ctx.fillStyle = r() < 0.5 ? "rgba(58,66,40,.55)" : "rgba(6,8,4,.5)";
    const sz = (1 + r() * 2.6) * U;
    ctx.fillRect(-W * 0.2 + r() * W * 1.4, -H * 0.2 + r() * H * 1.4, sz, sz);
  }
  // Old pin holes and torn paper corners left from earlier cases.
  for (let k = 0; k < 40; k++) { ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.beginPath(); ctx.arc(r() * W, r() * H, 1.6 * U, 0, 6.283); ctx.fill(); }
  for (let k = 0; k < 7; k++) {
    ctx.save(); ctx.translate(r() * W, r() * H); ctx.rotate((r() - 0.5) * 1.2);
    ctx.fillStyle = "rgba(200,205,170,.08)"; ctx.fillRect(-30 * U, -18 * U, 60 * U, 36 * U); ctx.restore();
  }
}
function drawEvidenceLight(ctx) {
  // The lamp above the wall, and the dark around it.
  const g = ctx.createRadialGradient(W * 0.5, H * 0.18, H * 0.05, W * 0.5, H * 0.45, H * 0.95);
  g.addColorStop(0, "rgba(255,214,150,.20)"); g.addColorStop(0.45, "rgba(255,200,130,.06)"); g.addColorStop(1, "rgba(0,0,0,.62)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function drawString(ctx, a, b, q) {
  if (q <= 0) return;
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 + Math.hypot(b.x - a.x, b.y - a.y) * 0.06;
  const ex = (1 - q) * (1 - q) * a.x + 2 * (1 - q) * q * mx + q * q * b.x, ey = (1 - q) * (1 - q) * a.y + 2 * (1 - q) * q * my + q * q * b.y;
  const cx = lerp(a.x, mx, q), cy = lerp(a.y, my, q);
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 4 * U;
  ctx.beginPath(); ctx.moveTo(a.x + 3 * U, a.y + 5 * U); ctx.quadraticCurveTo(cx + 3 * U, cy + 5 * U, ex + 3 * U, ey + 5 * U); ctx.stroke();
  ctx.strokeStyle = "#c81d25"; ctx.lineWidth = 3.4 * U;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
  ctx.strokeStyle = "rgba(255,140,140,.35)"; ctx.lineWidth = 1.2 * U;
  ctx.beginPath(); ctx.moveTo(a.x, a.y - 1 * U); ctx.quadraticCurveTo(cx, cy - 1 * U, ex, ey - 1 * U); ctx.stroke();
  ctx.restore();
}
function drawPin(ctx, k, t, i, pushpin = true) {
  if (t < k.at) return;
  const e = t - k.at, q = out3(e / 0.45);
  const sc = k.sc ?? 1, ps = Math.max(0.75, sc);
  const { w, pad, ih, bottom, fw, fh } = evSize(k.big, k.plain, sc), img = k.photo && k.photo.image;
  ctx.save();
  ctx.translate(k.x * W, k.y * H);
  ctx.rotate(lerp(k.rot * 2.6, k.rot, q));
  const z = lerp(1.25, 1, q); ctx.scale(z, z);
  ctx.globalAlpha *= clamp(e / 0.18);
  ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 22 * U * ps; ctx.shadowOffsetY = 10 * U * q * ps;
  ctx.fillStyle = img ? "#f4f1ea" : "#efe3c2";
  ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
  ctx.shadowColor = "transparent";
  if (img) {
    ctx.save();
    ctx.beginPath(); ctx.rect(-w / 2, -fh / 2 + pad, w, ih); ctx.clip();
    ctx.filter = "saturate(.82) contrast(1.06)";
    // Cropped to the box, a little toward the top so a face stays in.
    const iw2 = img.naturalWidth || img.width, ih2 = img.naturalHeight || img.height, scl = Math.max(w / iw2, ih / ih2);
    const dh = ih2 * scl, top = -fh / 2 + pad - Math.max(0, dh - ih) * 0.22;
    ctx.drawImage(img, -iw2 * scl / 2, top, iw2 * scl, dh);
    ctx.filter = "none";
    ctx.restore();
    ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 1.2 * U; ctx.strokeRect(-w / 2, -fh / 2 + pad, w, ih);
  } else {
    // A plain card: the ruled lines of an index card behind the words.
    ctx.strokeStyle = "rgba(160,60,60,.35)"; ctx.lineWidth = 1.5 * U;
    ctx.beginPath(); ctx.moveTo(-fw / 2 + 6 * U, -fh / 2 + fh * 0.2); ctx.lineTo(fw / 2 - 6 * U, -fh / 2 + fh * 0.2); ctx.stroke();
    ctx.strokeStyle = "rgba(60,90,160,.18)";
    for (let l = 1; l < 6; l++) { ctx.beginPath(); ctx.moveTo(-fw / 2 + 6 * U, -fh / 2 + fh * (0.2 + l * 0.13)); ctx.lineTo(fw / 2 - 6 * U, -fh / 2 + fh * (0.2 + l * 0.13)); ctx.stroke(); }
  }
  // The caption in black marker on the white border (or large in the middle of a plain card).
  const fs = img ? Math.min((k.big ? 40 : 30) * U * sc, w * 0.16) : Math.min((k.big ? 62 : 44) * U * sc, w * 0.24);
  ctx.font = `700 ${fs}px ${HAND}`; ctx.direction = k.ltr ? "ltr" : "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#15120f";
  const tw = ctx.measureText(k.caption).width;
  if (tw > fw * 0.92) ctx.font = `700 ${fs * (fw * 0.92) / tw}px ${HAND}`;
  ctx.fillText(k.caption, 0, img ? fh / 2 - bottom / 2 : 0);
  // The red pushpin (a sheet on the desk has none: a paper clip instead).
  const py = -fh / 2 + pad * 0.4;
  if (!pushpin) {
    ctx.strokeStyle = "#9aa0a6"; ctx.lineWidth = 3 * U * ps;
    ctx.beginPath(); ctx.moveTo(-fw * 0.3, -fh / 2 - 8 * U); ctx.lineTo(-fw * 0.3, -fh / 2 + 30 * U * ps); ctx.arc(-fw * 0.3 + 7 * U * ps, -fh / 2 + 30 * U * ps, 7 * U * ps, Math.PI, 0, true); ctx.lineTo(-fw * 0.3 + 14 * U * ps, -fh / 2 - 2 * U); ctx.stroke();
    ctx.restore();
  } else {
  ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(4 * U * ps, py + 6 * U * ps, 9 * U * ps, 5 * U * ps, 0, 0, 6.283); ctx.fill();
  const g = ctx.createRadialGradient(-3 * U * ps, py - 3 * U * ps, 1 * U, 0, py, 11 * U * ps);
  g.addColorStop(0, "#ff6b6b"); g.addColorStop(1, "#9b0f16");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, py, 10 * U * ps, 0, 6.283); ctx.fill();
  ctx.restore();
  }
  // A yellow note stuck at the photo's outer top corner.
  if (k.note && e > 0.3) {
    const qn = out3((e - 0.3) / 0.4), side = k.nside ?? (k.x < 0.5 ? -1 : 1), ns = Math.max(0.8, sc);
    ctx.save();
    ctx.translate(k.x * W + side * fw * 0.42, k.y * H - fh * 0.36);
    ctx.rotate((i % 2 ? 7 : -6) * D); ctx.scale(lerp(0.6, 1, qn), lerp(0.6, 1, qn)); ctx.globalAlpha *= qn;
    const nf = 22 * U * ns; ctx.font = `700 ${nf}px ${HAND}`; ctx.direction = k.ltr ? "ltr" : "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const nw = Math.min(W * 0.13 * ns, ctx.measureText(k.note).width + nf * 1.1), nh = nf * 1.9;
    ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 10 * U; ctx.shadowOffsetY = 4 * U;
    ctx.fillStyle = "#f2d64b"; ctx.fillRect(-nw / 2, -nh / 2, nw, nh);
    ctx.shadowColor = "transparent"; ctx.fillStyle = "#1c1915";
    const mt = ctx.measureText(k.note).width; if (mt > nw * 0.9) ctx.font = `700 ${nf * (nw * 0.9) / mt}px ${HAND}`;
    ctx.fillText(k.note, 0, 0);
    ctx.restore();
  }
}
/** The red strings and the polaroids of a laid-out wall, the first one on top. */
function drawPins(ctx, s, lay, t) {
  for (const [i, k] of lay.entries()) k.photo = (s.photos || []).find(ph => ph.pin === i && ph.image);
  // Strings first (under the photos), each pulled once both its pins are up.
  for (const [a, b] of s.links || []) {
    const A = lay[a], B = lay[b];
    if (!A || !B) continue;
    const t0 = Math.max(A.at, B.at) + 0.35;
    drawString(ctx, evidencePoint(A), evidencePoint(B), out3((t - t0) / 0.7));
  }
  lay.forEach((k, i) => { if (i) drawPin(ctx, k, t, i); });
  if (lay[0]) drawPin(ctx, lay[0], t, 0);
}
/** The case file's name, typed on a paper strip (fs: its letter size; at: the strip's centre). */
function caseTitle(ctx, s, t, fs, place, tilt) {
  if (!s.evTitle) return;
  const e = t - s.start, q = out3((e - 0.2) / 0.5);
  if (q <= 0) return;
  ctx.save();
  ctx.font = `700 ${fs}px ${HAND}`; ctx.direction = isLtr(s) ? "ltr" : "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const tw = ctx.measureText(s.evTitle).width + fs * 1.6;
  const [cx, cy] = place(tw);
  ctx.translate(cx, cy); ctx.rotate(tilt * D); ctx.globalAlpha *= q;
  ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 14 * U; ctx.shadowOffsetY = 6 * U;
  ctx.fillStyle = "#ece4cf"; ctx.fillRect(-tw / 2, -fs * 0.85, tw, fs * 1.7);
  ctx.shadowColor = "transparent"; ctx.fillStyle = "#8f1419"; ctx.fillText(s.evTitle, 0, fs * 0.05);
  ctx.restore();
}
function drawEvidence(ctx, s, t) {
  const lay = evidenceLayout(s), ltr = isLtr(s);
  // The camera leans toward the newest pin for a moment, then steps back to the whole wall.
  let fx = 0.5, fy = 0.5, z = 1;
  const recent = lay.filter(k => t >= k.at && t < k.at + 2.2).pop();
  if (recent) { const e = t - recent.at, k = e < 0.6 ? inOut(e / 0.6) : e > 1.5 ? 1 - inOut((e - 1.5) / 0.7) : 1; fx = lerp(0.5, recent.x, k * 0.3); fy = lerp(0.5, recent.y, k * 0.3); z = lerp(1, 1.07, k); }
  z *= 1 + Math.min(0.03, Math.max(0, t - s.start) * 0.002);
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-fx * W, -fy * H);
  drawCork(ctx);
  drawPins(ctx, s, lay, t);
  ctx.restore();
  // The channel's host, from behind, beside the wall (left of it; right of it in Latin letters): he points at each
  // new pin for a moment.
  const shown = lay.filter(k => t >= k.at && t < k.at + 2.1).pop();
  let hand = null;
  if (shown) {
    // Where the pin is on screen, through the camera's lean; his arm rises to it and comes back down.
    const p = evidencePoint(shown), sx = W / 2 + (p.x - fx * W) * z, sy = H / 2 + (p.y + evSize(shown.big, shown.plain).fh * 0.45 - fy * H) * z;
    const e = t - shown.at;
    hand = { x: sx, y: sy, side: ltr ? "left" : undefined, q: Math.min(clamp(e / 0.4), clamp((2.1 - e) / 0.45)) };
  }
  drawTeacher(ctx, s, t, [], hand, ltr ? W * 0.895 : W * 0.105);
  drawEvidenceLight(ctx);
  // The case file's name on its strip at the top (right; left in Latin letters).
  caseTitle(ctx, s, t, 40 * U, tw => [ltr ? W * 0.03 + tw / 2 : W * 0.97 - tw / 2, H * 0.07], ltr ? 1.2 : -1.2);
}

/* ------------------------------------------------------------------ the desk */
/*
 * The host's intelligence office (owner, 18 Dec 2026): a dim room with blinds, a city map and a filing cabinet; he sits
 * at his desk under a green banker's lamp, seen over his shoulder, and the case's file, photographs and notes are laid
 * out on the blotter in front of him one by one as the narrator reads them. Latin letters: he sits on the left and the
 * papers spread to the right; Arabic: the mirror image.
 */
const deskRooms = new Map();
function deskRoom(ltr) {
  const key = `${W}x${H}:${ltr ? "l" : "r"}`;
  if (deskRooms.has(key)) return deskRooms.get(key);
  const mw = Math.round(W * 0.06), mh = Math.round(H * 0.06);
  const c = document.createElement("canvas");
  c.width = W + 2 * mw; c.height = H + 2 * mh;
  const k = c.getContext("2d");
  k.translate(mw, mh);
  const r = rng(1971), m = x => (ltr ? x : W - x);
  // The wall: cold green-grey plaster in the dark.
  const wg = k.createLinearGradient(0, -mh, 0, H * 0.6);
  wg.addColorStop(0, "#121719"); wg.addColorStop(1, "#1d2426");
  k.fillStyle = wg; k.fillRect(-mw, -mh, W + 2 * mw, H + 2 * mh);
  for (let n = 0; n < 2200; n++) { k.fillStyle = r() < 0.5 ? "rgba(200,220,215,.022)" : "rgba(0,0,0,.1)"; const z = (1 + r() * 3) * U; k.fillRect(-mw + r() * (W + 2 * mw), -mh + r() * H, z, z); }
  // The window with its blinds, night outside.
  const wx = m(W * 0.7) - (ltr ? 0 : W * 0.22), wy = H * 0.05, ww = W * 0.22, wh = H * 0.36;
  k.fillStyle = "#0b1218"; k.fillRect(wx, wy, ww, wh);
  for (let n = 0; n < 16; n++) { const y = wy + (n + 0.5) * wh / 16; k.fillStyle = n % 2 ? "rgba(150,175,195,.16)" : "rgba(150,175,195,.08)"; k.fillRect(wx, y - wh / 40, ww, wh / 22); }
  k.strokeStyle = "#2c2620"; k.lineWidth = 10 * U; k.strokeRect(wx, wy, ww, wh);
  k.strokeStyle = INK; k.lineWidth = 3 * U; k.strokeRect(wx - 5 * U, wy - 5 * U, ww + 10 * U, wh + 10 * U);
  // A city map pinned to the wall, routes marked in red.
  const mx = m(W * 0.27) - (ltr ? 0 : W * 0.25), my = H * 0.07, mw2 = W * 0.25, mh2 = H * 0.3;
  k.save(); k.translate(mx + mw2 / 2, my + mh2 / 2); k.rotate((ltr ? -1 : 1) * 0.6 * D); k.translate(-mw2 / 2, -mh2 / 2);
  k.shadowColor = "rgba(0,0,0,.55)"; k.shadowBlur = 20 * U; k.shadowOffsetY = 8 * U;
  k.fillStyle = "#b9b096"; k.fillRect(0, 0, mw2, mh2); k.shadowColor = "transparent";
  k.strokeStyle = "rgba(90,80,60,.45)"; k.lineWidth = 1.5 * U;
  for (let n = 0; n < 26; n++) { k.beginPath(); const y0 = r() * mh2; k.moveTo(0, y0); k.bezierCurveTo(mw2 * 0.3, y0 + (r() - 0.5) * 60 * U, mw2 * 0.6, y0 + (r() - 0.5) * 60 * U, mw2, y0 + (r() - 0.5) * 40 * U); k.stroke(); }
  for (let n = 0; n < 18; n++) { k.beginPath(); const x0 = r() * mw2; k.moveTo(x0, 0); k.lineTo(x0 + (r() - 0.5) * 70 * U, mh2); k.stroke(); }
  k.fillStyle = "rgba(70,110,140,.35)"; k.beginPath(); k.moveTo(0, mh2 * 0.72); k.bezierCurveTo(mw2 * 0.3, mh2 * 0.6, mw2 * 0.6, mh2 * 0.9, mw2, mh2 * 0.78); k.lineTo(mw2, mh2); k.lineTo(0, mh2); k.fill();
  k.strokeStyle = "#a3161d"; k.lineWidth = 3 * U;
  for (let n = 0; n < 4; n++) { k.beginPath(); k.arc(mw2 * (0.15 + r() * 0.7), mh2 * (0.15 + r() * 0.5), (8 + r() * 10) * U, 0, 6.283); k.stroke(); }
  k.beginPath(); k.moveTo(mw2 * 0.2, mh2 * 0.3); k.quadraticCurveTo(mw2 * 0.5, mh2 * 0.1, mw2 * 0.8, mh2 * 0.45); k.setLineDash([10 * U, 7 * U]); k.stroke(); k.setLineDash([]);
  k.strokeStyle = INK; k.lineWidth = 2.4 * U; k.strokeRect(0, 0, mw2, mh2);
  for (const [px, py] of [[0.03, 0.03], [0.97, 0.03]]) { k.fillStyle = "#c1121f"; k.beginPath(); k.arc(mw2 * px, mh2 * py, 6 * U, 0, 6.283); k.fill(); }
  k.restore();
  // A filing cabinet at the far side, a drawer half open.
  const cx = ltr ? W * 0.935 : W * 0.005, cw = W * 0.08;
  k.fillStyle = "#26302a"; k.fillRect(cx, H * 0.12, cw, H * 0.45);
  for (let n = 0; n < 4; n++) { const y = H * 0.14 + n * H * 0.105; k.strokeStyle = "rgba(0,0,0,.6)"; k.lineWidth = 2 * U; k.strokeRect(cx + 6 * U, y, cw - 12 * U, H * 0.095); k.fillStyle = "#e8dfc6"; k.fillRect(cx + cw * 0.3, y + H * 0.02, cw * 0.4, H * 0.022); k.fillStyle = "#8d8f88"; k.fillRect(cx + cw * 0.38, y + H * 0.055, cw * 0.24, H * 0.012); }
  k.strokeStyle = INK; k.lineWidth = 3 * U; k.strokeRect(cx, H * 0.12, cw, H * 0.45);
  // The desk: dark walnut seen from above and in front, its far edge across the room.
  const top = H * 0.5;
  const dg = k.createLinearGradient(0, top, 0, H + mh);
  dg.addColorStop(0, "#3a2618"); dg.addColorStop(0.5, "#4a301e"); dg.addColorStop(1, "#2a1a10");
  k.fillStyle = dg; k.beginPath(); k.moveTo(-mw, top + 8 * U); k.lineTo(W + mw, top); k.lineTo(W + mw, H + mh); k.lineTo(-mw, H + mh); k.closePath(); k.fill();
  k.strokeStyle = "rgba(0,0,0,.22)"; k.lineWidth = 1.6 * U;
  for (let n = 0; n < 70; n++) { const y = top + r() * (H + mh - top); k.beginPath(); k.moveTo(-mw, y); k.bezierCurveTo(W * 0.3, y + (r() - 0.5) * 14 * U, W * 0.7, y + (r() - 0.5) * 14 * U, W + mw, y + (r() - 0.5) * 10 * U); k.stroke(); }
  k.fillStyle = "#1a110a"; k.fillRect(-mw, top - 4 * U, W + 2 * mw, 10 * U);
  // The green leather blotter where the papers go.
  const b = deskBlotter(ltr);
  k.fillStyle = "#1f3a2c"; k.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  for (let n = 0; n < 900; n++) { k.fillStyle = r() < 0.5 ? "rgba(120,170,130,.05)" : "rgba(0,0,0,.08)"; k.fillRect(b.x0 + r() * (b.x1 - b.x0), b.y0 + r() * (b.y1 - b.y0), 2 * U, 2 * U); }
  k.fillStyle = "#2a1c12"; k.fillRect(b.x0 - 10 * U, b.y0, 14 * U, b.y1 - b.y0); k.fillRect(b.x1 - 4 * U, b.y0, 14 * U, b.y1 - b.y0);
  k.strokeStyle = INK; k.lineWidth = 2.6 * U; k.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  // The lamp: brass foot, green glass shade, at the far corner of the desk.
  const lx = ltr ? W * 0.84 : W * 0.16, ly = H * 0.47;
  k.fillStyle = "#8a6a2e"; k.beginPath(); k.ellipse(lx, ly + H * 0.05, W * 0.035, H * 0.012, 0, 0, 6.283); k.fill(); k.strokeStyle = INK; k.lineWidth = 2 * U; k.stroke();
  k.fillStyle = "#a07a34"; k.fillRect(lx - 4 * U, ly - H * 0.08, 8 * U, H * 0.13);
  k.fillStyle = "#14532d"; k.beginPath(); k.moveTo(lx - W * 0.055, ly - H * 0.06); k.quadraticCurveTo(lx, ly - H * 0.12, lx + W * 0.055, ly - H * 0.06); k.closePath(); k.fill(); k.strokeStyle = INK; k.lineWidth = 2.6 * U; k.stroke();
  k.fillStyle = "rgba(255,236,170,.9)"; k.beginPath(); k.ellipse(lx, ly - H * 0.06, W * 0.05, H * 0.008, 0, 0, 6.283); k.fill();
  // A pen and a magnifying glass on the desk.
  const px = ltr ? W * 0.93 : W * 0.07;
  k.save(); k.translate(px, H * 0.8); k.rotate((ltr ? -1 : 1) * 25 * D);
  k.fillStyle = "#111"; k.fillRect(-4 * U, -70 * U, 8 * U, 120 * U); k.fillStyle = "#c9a24a"; k.fillRect(-4 * U, -70 * U, 8 * U, 12 * U); k.restore();
  k.save(); k.translate(ltr ? W * 0.9 : W * 0.1, H * 0.62); k.rotate((ltr ? 1 : -1) * 30 * D);
  k.strokeStyle = "#3b2a1a"; k.lineWidth = 12 * U; k.beginPath(); k.moveTo(0, 0); k.lineTo(0, 90 * U); k.stroke();
  k.strokeStyle = "#b8b2a2"; k.lineWidth = 7 * U; k.beginPath(); k.arc(0, -36 * U, 36 * U, 0, 6.283); k.stroke();
  k.fillStyle = "rgba(200,225,235,.12)"; k.fill(); k.restore();
  deskRooms.set(key, c);
  while (deskRooms.size > 3) deskRooms.delete(deskRooms.keys().next().value);
  return c;
}
/** The blotter (px): the papers' area, clear of the host in the foreground and of the lamp. */
function deskBlotter(ltr) {
  const port = H > W;
  const x0 = port ? W * 0.06 : W * 0.3, x1 = port ? W * 0.94 : W * 0.78, y0 = H * (port ? 0.46 : 0.53), y1 = H * (port ? 0.8 : 0.88);
  return ltr ? { x0, x1, y0, y1 } : { x0: W - x1, x1: W - x0, y0, y1 };
}
/** Where each paper lies on the blotter: the file near his hand, the other papers in rows beside it. */
function deskLayout(s) {
  if (s._desk) return s._desk;
  const ltr = isLtr(s), b = deskBlotter(ltr), pins = s.pins || [], n = pins.length, port = H > W;
  const r = rng(305 + n * 11);
  const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  // Landscape: the file at the near end of the blotter, the papers in a grid over the rest. Portrait: the file at the
  // back, the papers in rows toward him.
  const grid = port ? { x0: b.x0, x1: b.x1, y0: b.y0 + bh * 0.36, y1: b.y1 } : ltr ? { x0: b.x0 + bw * 0.36, x1: b.x1, y0: b.y0, y1: b.y1 } : { x0: b.x0, x1: b.x1 - bw * 0.36, y0: b.y0, y1: b.y1 };
  const others = Math.max(1, n - 1), cols = port ? 3 : others <= 2 ? 2 : 3, rows = Math.max(1, Math.ceil(others / cols));
  const cw = (grid.x1 - grid.x0) / cols, rh = (grid.y1 - grid.y0) / rows;
  const sc = (port ? 1.05 : 0.85) * (rows >= 3 ? 0.72 : rows === 2 ? 0.84 : 1);
  s._desk = pins.map((p, i) => {
    const plain = !(s.photos || []).some(ph => ph.pin === i);
    if (i === 0) {
      const fx = port ? (b.x0 + b.x1) / 2 : ltr ? b.x0 + bw * 0.18 : b.x1 - bw * 0.18, fy = port ? b.y0 + bh * 0.16 : b.y0 + bh * 0.5;
      return { ...p, x: fx / W, y: fy / H, big: true, plain, folder: true, rot: (r() - 0.5) * 4 * D, sc: 1, ltr };
    }
    const j = i - 1, c = j % cols, row = Math.floor(j / cols);
    // Reading order: from his side outward, row after row.
    const cc = ltr ? c : cols - 1 - c;
    const x = grid.x0 + cw * (cc + 0.5) + (r() - 0.5) * cw * 0.12, y = grid.y0 + rh * (row + 0.5) + (r() - 0.5) * rh * 0.1;
    return { ...p, x: x / W, y: y / H, big: false, plain, rot: (r() - 0.5) * 12 * D, sc, ltr, nside: cc >= cols / 2 ? 1 : -1 };
  });
  return s._desk;
}
/** The case file: a manila folder, its typed name and a red stamp. */
function drawFolder(ctx, k, t, s) {
  if (t < k.at) return;
  const e = t - k.at, q = out3(e / 0.6), fw = W * (H > W ? 0.5 : 0.17), fh = fw * 0.78;
  ctx.save();
  ctx.translate(k.x * W, lerp(k.y * H + H * 0.25, k.y * H, q)); ctx.rotate(k.rot); ctx.scale(1, 0.94);
  ctx.globalAlpha *= clamp(e / 0.2);
  ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 26 * U; ctx.shadowOffsetY = 12 * U;
  ctx.fillStyle = "#d9b977"; ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
  ctx.shadowColor = "transparent";
  ctx.fillRect(-fw / 2 + fw * 0.06, -fh / 2 - fh * 0.08, fw * 0.3, fh * 0.1);
  ctx.strokeStyle = "rgba(90,60,20,.5)"; ctx.lineWidth = 2 * U; ctx.strokeRect(-fw / 2, -fh / 2, fw, fh);
  // A typed sheet half out of it.
  ctx.fillStyle = "#f3eee0"; ctx.fillRect(-fw * 0.42, -fh * 0.38, fw * 0.84, fh * 0.7);
  ctx.fillStyle = "rgba(40,40,40,.55)";
  for (let l = 0; l < 7; l++) ctx.fillRect(-fw * 0.36, -fh * 0.16 + l * fh * 0.07, fw * (0.5 + ((l * 37) % 23) / 100), 2.2 * U);
  ctx.font = `700 ${Math.min(fh * 0.13, 40 * U)}px ${HAND}`; ctx.direction = k.ltr ? "ltr" : "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#15120f";
  const tw = ctx.measureText(k.caption).width;
  if (tw > fw * 0.78) ctx.font = `700 ${Math.min(fh * 0.13, 40 * U) * (fw * 0.78) / tw}px ${HAND}`;
  ctx.fillText(k.caption, 0, -fh * 0.26);
  // The stamp lands a moment after the folder.
  const qs = clamp((e - 0.5) / 0.25);
  if (qs > 0) {
    ctx.save(); ctx.translate(fw * 0.22, fh * 0.22); ctx.rotate(-12 * D); ctx.scale(lerp(1.6, 1, qs), lerp(1.6, 1, qs)); ctx.globalAlpha *= qs * 0.85;
    ctx.strokeStyle = "#b3121a"; ctx.lineWidth = 3.4 * U; ctx.strokeRect(-fw * 0.17, -fh * 0.07, fw * 0.34, fh * 0.14);
    ctx.font = `800 ${fh * 0.085}px ${HAND}`; ctx.fillStyle = "#b3121a"; ctx.direction = "ltr"; ctx.fillText(s.deskStamp || "CASE FILE", 0, fh * 0.005);
    ctx.restore();
  }
  ctx.restore();
}
/** The host over whose shoulder we look: his back, head and one arm in the foreground, lit from the lamp. */
function drawSeatedHost(ctx, s, t, target) {
  const ltr = isLtr(s), port = H > W, sg = ltr ? 1 : -1;
  const u = Math.min(W, H) / 1000;
  const bx = ltr ? W * (port ? 0.2 : 0.13) : W * (port ? 0.8 : 0.87), breath = Math.sin(t * 1.3) * 3 * u;
  const shY = H * (port ? 0.86 : 0.83) - breath, headY = shY - 150 * u;
  const reach = target ? inOut(clamp(target.q)) : 0;
  const look = target ? clamp((target.x - bx) / (W * 0.5), -1, 1) * reach : 0;
  ctx.save();
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  // The arm that lays the papers down (the inner one), resting on the desk's edge between them.
  const sx = bx + sg * 120 * u, sy = shY + 30 * u;
  const rx = bx + sg * 260 * u, ry = H * 0.96;
  // He reaches as far as an arm goes: a paper further away gets his hand toward it, not a stretched arm.
  let tx = target ? target.x : rx, ty = target ? target.y : ry;
  const d = Math.hypot(tx - sx, ty - sy), max = 420 * u;
  if (d > max) { tx = sx + (tx - sx) * max / d; ty = sy + (ty - sy) * max / d; }
  const hx = lerp(rx, tx, reach), hy = lerp(ry, ty, reach);
  const ex = (sx + hx) / 2 + sg * 30 * u, ey = Math.max(sy, hy) + 60 * u;
  ctx.strokeStyle = INK; ctx.lineWidth = 72 * u; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(ex, ey, hx, hy); ctx.stroke();
  ctx.strokeStyle = "#4f6f8c"; ctx.lineWidth = 64 * u; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(ex, ey, hx, hy); ctx.stroke();
  // The shirt's cuff, then the hand flat on the paper.
  const ang = Math.atan2(hy - ey, hx - ex);
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
  ctx.fillStyle = "#e9e4d8"; ctx.fillRect(-34 * u, -33 * u, 14 * u, 66 * u); ctx.strokeStyle = INK; ctx.lineWidth = 3 * u; ctx.strokeRect(-34 * u, -33 * u, 14 * u, 66 * u);
  ctx.fillStyle = "#b98d66"; ctx.beginPath(); ctx.ellipse(6 * u, 0, 34 * u, 25 * u, 0, 0, 6.283); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 2 * u;
  for (const f of [-12, 0, 12]) { ctx.beginPath(); ctx.moveTo(18 * u, f * u); ctx.lineTo(36 * u, f * u * 1.1); ctx.stroke(); }
  ctx.restore();
  // The back and shoulders: a shirt in the dark, the lamp's light along the far shoulder.
  const back = new Path2D();
  back.moveTo(bx - 230 * u, H + 20 * u);
  back.quadraticCurveTo(bx - 240 * u, shY + 10 * u, bx - 120 * u, shY - 20 * u);
  back.quadraticCurveTo(bx, shY - 50 * u, bx + 120 * u, shY - 20 * u);
  back.quadraticCurveTo(bx + 240 * u, shY + 10 * u, bx + 230 * u, H + 20 * u);
  back.closePath();
  ctx.fillStyle = "#3f5b75"; ctx.fill(back);
  ctx.save(); ctx.clip(back);
  const rim = ctx.createLinearGradient(bx - sg * 200 * u, 0, bx + sg * 240 * u, 0);
  rim.addColorStop(0, "rgba(0,0,0,.35)"); rim.addColorStop(0.75, "rgba(0,0,0,0)"); rim.addColorStop(1, "rgba(255,220,150,.28)");
  ctx.fillStyle = rim; ctx.fillRect(bx - 260 * u, shY - 60 * u, 520 * u, H);
  ctx.strokeStyle = "rgba(0,0,0,.3)"; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.moveTo(bx, shY - 40 * u); ctx.lineTo(bx, H); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 5 * u; ctx.stroke(back);
  // Neck, ears and the back of the head, turning a little toward the paper he takes.
  const hxh = bx + look * 26 * u;
  ctx.fillStyle = "#a87f5c"; ctx.fillRect(hxh - 34 * u, headY + 70 * u, 68 * u, 90 * u); ctx.strokeStyle = INK; ctx.lineWidth = 4 * u; ctx.strokeRect(hxh - 34 * u, headY + 70 * u, 68 * u, 90 * u);
  for (const sd of [-1, 1]) { ctx.fillStyle = "#b98d66"; ctx.beginPath(); ctx.ellipse(hxh + sd * 84 * u - look * 10 * u, headY + 10 * u, 17 * u, 30 * u, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.6 * u; ctx.stroke(); }
  ctx.fillStyle = "#17130f"; ctx.beginPath(); ctx.ellipse(hxh, headY, 84 * u, 96 * u, look * 0.08, 0, 6.283); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5 * u; ctx.stroke();
  const gl = ctx.createRadialGradient(hxh + sg * 40 * u, headY - 50 * u, 4 * u, hxh + sg * 40 * u, headY - 50 * u, 70 * u);
  gl.addColorStop(0, "rgba(255,220,150,.22)"); gl.addColorStop(1, "rgba(255,220,150,0)");
  ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(hxh, headY, 84 * u, 96 * u, 0, 0, 6.283); ctx.fill();
  ctx.restore();
}
function drawDesk(ctx, s, t) {
  const ltr = isLtr(s), lay = deskLayout(s);
  for (const [i, k] of lay.entries()) k.photo = (s.photos || []).find(ph => ph.pin === i && ph.image);
  // The camera: a slow push toward the desk, leaning toward the paper just laid down.
  let fx = 0.5, fy = 0.52, z = 1 + Math.min(0.05, Math.max(0, t - s.start) * 0.0025);
  const recent = lay.filter(k => t >= k.at && t < k.at + 2.4).pop();
  if (recent) { const e = t - recent.at, q = e < 0.7 ? inOut(e / 0.7) : e > 1.6 ? 1 - inOut((e - 1.6) / 0.8) : 1; fx = lerp(fx, recent.x, q * 0.22); fy = lerp(fy, recent.y, q * 0.18); z *= lerp(1, 1.05, q); }
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-fx * W, -fy * H);
  ctx.drawImage(deskRoom(ltr), -Math.round(W * 0.06), -Math.round(H * 0.06));
  caseTitle(ctx, s, t, 34 * U, tw => [ltr ? W * 0.1 + tw / 2 : W * 0.9 - tw / 2, H > W ? H * 0.04 : H * 0.42], ltr ? -1.5 : 1.5);
  // The papers: the file first, then each sheet slides in from his hand and settles.
  if (lay[0]) drawFolder(ctx, lay[0], t, s);
  lay.forEach((k, i) => {
    if (!i || t < k.at) return;
    const e = t - k.at, q = out3(e / 0.55);
    const from = { x: ltr ? 0.18 : 0.82, y: 0.95 };
    const kk = { ...k, x: lerp(from.x, k.x, q), y: lerp(from.y, k.y, q), rot: lerp(k.rot - 0.5, k.rot, q) };
    ctx.save(); ctx.translate(kk.x * W, kk.y * H); ctx.scale(1, 0.94); ctx.translate(-kk.x * W, -kk.y * H);
    drawPin(ctx, { ...kk, at: k.at - 0.45 }, t, i, false);
    ctx.restore();
  });
  // The lamp's pool of light on the papers, the room falling into the dark.
  const lx = ltr ? W * 0.84 : W * 0.16;
  const lg = ctx.createRadialGradient(lx - (ltr ? 1 : -1) * W * 0.2, H * 0.68, H * 0.05, lx - (ltr ? 1 : -1) * W * 0.2, H * 0.68, H * 0.75);
  lg.addColorStop(0, "rgba(255,226,160,.20)"); lg.addColorStop(0.55, "rgba(255,210,140,.05)"); lg.addColorStop(1, "rgba(0,0,0,.45)");
  ctx.fillStyle = lg; ctx.fillRect(-W * 0.1, -H * 0.1, W * 1.2, H * 1.2);
  ctx.restore();
  // Bands of light from the blinds across the room.
  ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.fillStyle = "rgba(140,170,200,.035)";
  for (let n = 0; n < 7; n++) { ctx.beginPath(); const x0 = (ltr ? W * 0.62 : W * 0.38) + (ltr ? -1 : 1) * n * W * 0.07; ctx.moveTo(x0, 0); ctx.lineTo(x0 + (ltr ? -1 : 1) * W * 0.03, 0); ctx.lineTo(x0 + (ltr ? -1 : 1) * W * 0.45, H); ctx.lineTo(x0 + (ltr ? -1 : 1) * W * 0.42, H); ctx.fill(); }
  ctx.restore();
  // His hand goes to the newest paper as it lands, then rests again.
  let target = null;
  if (recent && recent !== lay[0]) {
    const e = t - recent.at, p = { x: W / 2 + (recent.x * W - fx * W) * z, y: H / 2 + (recent.y * H + H * 0.06 - fy * H) * z };
    target = { ...p, q: Math.min(clamp(e / 0.45), clamp((2.4 - e) / 0.6)) };
  }
  drawSeatedHost(ctx, s, t, target);
}

/* ------------------------------------------------------------------ the two boards */
/*
 * The chalk slate and the investigation board on one wall, the host between them: he writes each line of the lesson on
 * the slate, crosses to the wall to point at each new pin, and comes back (compile: the "host" places, in time order).
 * Arabic: the wall on the left, the slate on the right; Latin letters: the mirror image. On a vertical frame the two
 * boards take the whole screen in turn and the picture slides from one to the other as he crosses.
 */
function duoGeo(s) {
  if (s._duo) return s._duo;
  const ltr = isLtr(s);
  const flip = b => (ltr ? { ...b, x0: 1 - b.x1, x1: 1 - b.x0 } : b);
  // The crime channel's wall ("wide"): the investigation board takes the larger part, the slate the rest.
  const cork = flip(s.wide ? { x0: 0.03, y0: 0.07, x1: 0.545, y1: 0.67 } : { x0: 0.035, y0: 0.075, x1: 0.425, y1: 0.665 });
  const slate = flip(s.wide ? { x0: 0.625, y0: 0.075, x1: 0.97, y1: 0.665 } : { x0: 0.515, y0: 0.075, x1: 0.965, y1: 0.665 });
  const f = 0.012;
  const inner = { x0: cork.x0 + f, y0: cork.y0 + f * 1.8, x1: cork.x1 - f, y1: cork.y1 - f * 1.8 };
  const iw = inner.x1 - inner.x0, ih = inner.y1 - inner.y0;
  // The polaroids lean away from the host, who stands at the board's inner edge.
  const ev = { ...inner, sc: s.wide ? 0.72 : 0.6, cx: inner.x0 + iw * (ltr ? 0.55 : 0.45), cy: inner.y0 + ih * 0.54, rx: iw * 0.34, ry: ih * 0.31, top: 0.045, bottom: 0.012, side: 0.006 };
  // evidenceLayout mirrors Latin walls itself: give it the Arabic-side centre.
  if (ltr) ev.cx = inner.x0 + iw * 0.45;
  const mid = (Math.max(cork.x0, slate.x0) + Math.min(cork.x1, slate.x1)) / 2;
  s._duo = {
    ltr, cork, slate, ev, mid,
    // Where he stands to point: at the wall's side of the gap.
    stand: ltr ? mid + 0.012 : mid - 0.012,
    chalk: { left: slate.x0 + 0.03, right: slate.x1 - 0.03, top: slate.y0 + 0.055, bottom: slate.y1 - 0.06, fs: s.wide ? 54 : 62 },
  };
  return s._duo;
}
const duoWalls = new Map();
/** The wall, both boards' frames, the felt and the slate: painted once (with a margin for the camera). */
function duoWall(s) {
  const g = duoGeo(s), key = `${W}x${H}:${g.ltr ? "l" : "r"}:${s.wide ? "w" : "e"}`;
  if (duoWalls.has(key)) return duoWalls.get(key);
  const mw = Math.round(W * 0.06), mh = Math.round(H * 0.06);
  const c = document.createElement("canvas");
  c.width = W + 2 * mw; c.height = H + 2 * mh;
  const k = c.getContext("2d");
  k.translate(mw, mh);
  const r = rng(913);
  // A dark plastered wall under one lamp, a skirting board, the floor.
  const wg = k.createLinearGradient(0, -mh, 0, H);
  wg.addColorStop(0, "#1f1d19"); wg.addColorStop(0.7, "#2e2a24"); wg.addColorStop(1, "#2a2620");
  k.fillStyle = wg; k.fillRect(-mw, -mh, W + 2 * mw, H + 2 * mh);
  for (let n = 0; n < 2400; n++) { k.fillStyle = r() < 0.5 ? "rgba(255,240,210,.025)" : "rgba(0,0,0,.09)"; const z = (1 + r() * 3) * U; k.fillRect(-mw + r() * (W + 2 * mw), -mh + r() * (H + 2 * mh), z, z); }
  const fy = H * 0.86;
  const fg = k.createLinearGradient(0, fy, 0, H + mh);
  fg.addColorStop(0, "#2b1e15"); fg.addColorStop(1, "#3f2b1d");
  k.fillStyle = fg; k.fillRect(-mw, fy, W + 2 * mw, H + mh - fy);
  k.strokeStyle = "rgba(0,0,0,.35)"; k.lineWidth = 2 * U;
  for (let n = 0; n < 9; n++) { const y = fy + (H + mh - fy) * (n / 9) ** 1.4; k.beginPath(); k.moveTo(-mw, y); k.lineTo(W + mw, y); k.stroke(); }
  k.fillStyle = "#17120d"; k.fillRect(-mw, fy - 16 * U, W + 2 * mw, 16 * U);
  k.strokeStyle = INK; k.lineWidth = 3 * U; k.beginPath(); k.moveTo(-mw, fy - 16 * U); k.lineTo(W + mw, fy - 16 * U); k.stroke();
  const frame = (b, wood, face) => {
    const x = b.x0 * W, y = b.y0 * H, w = (b.x1 - b.x0) * W, h = (b.y1 - b.y0) * H, f = 0.012 * W;
    k.save(); k.shadowColor = "rgba(0,0,0,.55)"; k.shadowBlur = 34 * U; k.shadowOffsetY = 14 * U;
    k.fillStyle = wood; k.fillRect(x, y, w, h); k.restore();
    // Grain on the frame.
    k.save(); k.beginPath(); k.rect(x, y, w, h); k.clip(); k.strokeStyle = "rgba(0,0,0,.18)"; k.lineWidth = 1.4 * U;
    for (let n = 0; n < 60; n++) { const yy = y + r() * h; k.beginPath(); k.moveTo(x, yy); k.lineTo(x + w, yy + (r() - 0.5) * 6 * U); k.stroke(); }
    k.restore();
    k.strokeStyle = INK; k.lineWidth = 3.4 * U; k.strokeRect(x, y, w, h);
    const ix = x + f, iy = y + f * 1.0, iw = w - 2 * f, ih = h - 2 * f;
    k.save(); k.beginPath(); k.rect(ix, iy, iw, ih); k.clip(); face(ix, iy, iw, ih); k.restore();
    k.strokeStyle = INK; k.lineWidth = 2.6 * U; k.strokeRect(ix, iy, iw, ih);
    return { ix, iy, iw, ih };
  };
  // The investigation board: very dark military olive felt.
  frame(g.cork, "#33261a", (x, y, w, h) => {
    k.fillStyle = "#1b2014"; k.fillRect(x, y, w, h);
    for (let n = 0; n < 1500; n++) { k.fillStyle = r() < 0.5 ? "rgba(58,66,40,.55)" : "rgba(6,8,4,.5)"; const z = (1 + r() * 2.6) * U; k.fillRect(x + r() * w, y + r() * h, z, z); }
    for (let n = 0; n < 22; n++) { k.fillStyle = "rgba(0,0,0,.6)"; k.beginPath(); k.arc(x + r() * w, y + r() * h, 1.6 * U, 0, 6.283); k.fill(); }
    for (let n = 0; n < 4; n++) { k.save(); k.translate(x + r() * w, y + r() * h); k.rotate((r() - 0.5) * 1.2); k.fillStyle = "rgba(200,205,170,.08)"; k.fillRect(-26 * U, -16 * U, 52 * U, 32 * U); k.restore(); }
  });
  // The slate, wiped many times, with its chalk tray.
  const sl = frame(g.slate, "#6a4126", (x, y, w, h) => {
    k.fillStyle = "#24332b"; k.fillRect(x, y, w, h);
    for (let n = 0; n < 7; n++) {
      const cx = x + r() * w, cy = y + r() * h, rw = (100 + r() * 200) * U;
      const gr = k.createRadialGradient(cx, cy, 0, cx, cy, rw);
      gr.addColorStop(0, "rgba(220,228,215,.09)"); gr.addColorStop(1, "rgba(220,228,215,0)");
      k.fillStyle = gr; k.fillRect(cx - rw, cy - rw, rw * 2, rw * 2);
    }
    k.strokeStyle = "rgba(225,232,220,.06)"; k.lineWidth = 26 * U; k.lineCap = "round";
    for (let n = 0; n < 4; n++) { const yy = y + r() * h; k.beginPath(); k.moveTo(x + r() * w * 0.3, yy); k.bezierCurveTo(x + w * 0.4, yy - 50 * U, x + w * 0.6, yy + 50 * U, x + w * (0.7 + r() * 0.3), yy + (r() - 0.5) * 70 * U); k.stroke(); }
  });
  const ty = g.slate.y1 * H;
  k.fillStyle = "#7a4b2a"; k.fillRect(g.slate.x0 * W - 8 * U, ty, (g.slate.x1 - g.slate.x0) * W + 16 * U, 20 * U);
  k.strokeStyle = INK; k.lineWidth = 3 * U; k.strokeRect(g.slate.x0 * W - 8 * U, ty, (g.slate.x1 - g.slate.x0) * W + 16 * U, 20 * U);
  for (let n = 0; n < 3; n++) { k.fillStyle = ["#f4f1e8", "#f2e6a0", "#f4f1e8"][n]; k.fillRect(sl.ix + sl.iw * (0.18 + n * 0.06), ty - 8 * U, 40 * U, 9 * U); }
  k.fillStyle = "#5a3820"; k.fillRect(sl.ix + sl.iw * 0.72, ty - 24 * U, 104 * U, 26 * U); k.fillStyle = "#8f8a80"; k.fillRect(sl.ix + sl.iw * 0.72, ty - 8 * U, 104 * U, 10 * U);
  duoWalls.set(key, c);
  while (duoWalls.size > 3) duoWalls.delete(duoWalls.keys().next().value);
  return c;
}
/** Where the host is at time t, and what his hand does: from the compiled places, walking between them. */
function duoHost(s, t, lay, ev, g) {
  const spots = s.host || [], ltr = isLtr(s), reach = 0.085 * W, board = s.board || [];
  const itemOf = i => {
    const b = board[i];
    if (!b) return null;
    if (b.kind === "strike") return { k: lay[b.target ?? 0], b };
    const k = lay[board.slice(0, i).filter(x => x.kind !== "strike").length];
    return k ? { k, b: k } : null;
  };
  // He keeps to the slate's side of the gap while he writes.
  const lo = (ltr ? g.slate.x0 + 0.05 : g.slate.x0 + 0.02) * W, hi = (ltr ? g.slate.x1 - 0.02 : g.slate.x1 - 0.05) * W;
  // To point at a pin he stands at the wall's inner edge, or steps along it toward a pin out of his reach.
  const standX = k => {
    if (!k) return g.stand * W;
    return ltr ? clamp(k.x * W - 0.17 * W, g.stand * W, (g.cork.x1 - 0.1) * W) : clamp(k.x * W + 0.17 * W, (g.cork.x0 + 0.1) * W, g.stand * W);
  };
  const xOf = (sp, tt) => {
    if (sp.at === "mid") return g.mid * W;
    if (sp.at === "pins") return standX(ev[sp.pin]);
    const it = itemOf(sp.item);
    if (!it || !it.k) return g.mid * W;
    const { k, b } = it, q = clamp((tt - b.at) / b.dur);
    const x = lerp(k.x + k.sg * reach, k.x + k.sg * (k.tw + reach * 0.6), q);
    return clamp(x, lo, hi);
  };
  if (!spots.length) return { x: g.mid * W, hand: null, walking: false, at: "mid" };
  let i = spots.findIndex(sp => t < sp.to);
  if (i < 0) i = spots.length - 1;
  const sp = spots[i];
  if (t >= sp.from || i === 0) {
    const tt = Math.max(t, sp.from);
    // From one pin to the next along the wall: a few steps first.
    const pv = spots[i - 1];
    if (pv && pv.at === "pins" && sp.at === "pins" && t >= sp.from && t < sp.from + 0.7) {
      const x0 = xOf(pv, pv.to), x1 = xOf(sp, sp.from);
      if (Math.abs(x1 - x0) > 4 * U) return { x: lerp(x0, x1, inOut((t - sp.from) / 0.7)), hand: null, walking: true, at: "walk" };
    }
    let hand = null;
    if (sp.at === "pins" && t >= sp.from && t <= sp.to + 0.05) {
      const k = ev[sp.pin];
      if (k && t >= k.at) {
        const p = evidencePoint(k);
        hand = { x: p.x, y: p.y + evSize(k.big, k.plain, k.sc).fh * 0.45, side: ltr ? undefined : "left", q: Math.min(clamp((t - k.at) / 0.4), clamp((sp.to + 0.05 - t) / 0.4)) };
      }
    }
    return { x: xOf(sp, tt), hand, walking: false, at: t >= sp.from ? sp.at : "wait" };
  }
  const pv = spots[i - 1], a = pv.to, b = sp.from;
  const q = inOut(clamp((t - a) / Math.max(0.01, b - a)));
  const x0 = xOf(pv, a), x1 = xOf(sp, b);
  return { x: lerp(x0, x1, q), hand: null, walking: Math.abs(x1 - x0) > 4 * U && q > 0 && q < 1, at: "walk" };
}
function drawDuo(ctx, s, t) {
  const g = duoGeo(s);
  const lay = lessonLayout(ctx, s);
  const ev = evidenceLayout(s, g.ev);
  const host = duoHost(s, t, lay, ev, g);
  // His speed from where he is a moment before and after: the walk blends in and out.
  const speed = Math.abs(duoHost(s, t + 0.06, lay, ev, g).x - duoHost(s, t - 0.06, lay, ev, g).x) / 0.12;
  // A gentle lean toward the board he is at (both boards stay whole in the frame).
  const lean = clamp((host.x / W - g.mid) / 0.42, -1, 1);
  const fx = 0.5 + lean * 0.014, z = 1.02 + Math.min(0.012, Math.max(0, t - s.start) * 0.0006);
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-fx * W, -H / 2);
  const wall = duoWall(s);
  ctx.drawImage(wall, -Math.round(W * 0.06), -Math.round(H * 0.06));
  drawPins(ctx, s, ev, t);
  caseTitle(ctx, s, t, 30 * U, () => [((g.cork.x0 + g.cork.x1) / 2) * W, g.cork.y0 * H + 4 * U], g.ltr ? 1 : -1);
  const chalkHand = chalkPass(ctx, s, t, lay);
  drawTeacher(ctx, s, t, lay, host.at === "chalk" ? chalkHand : host.hand, host.x, host.walking, speed);
  ctx.restore();
  // The lamp above the two boards, the dark around them.
  const lg = ctx.createRadialGradient(W * 0.5, H * 0.04, H * 0.05, W * 0.5, H * 0.42, H * 1.05);
  lg.addColorStop(0, "rgba(255,214,150,.17)"); lg.addColorStop(0.5, "rgba(255,200,130,.05)"); lg.addColorStop(1, "rgba(0,0,0,.5)");
  ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
}
/** Vertical frame: the slate and the wall in turn, sliding across as the host goes from one to the other. */
function drawDuoVertical(ctx, s, t) {
  const spots = (s.host || []).filter(sp => sp.at !== "mid");
  const view = (side, dx) => {
    ctx.save(); ctx.translate(dx, 0);
    if (side === "pins") drawEvidence(ctx, s, t);
    else {
      s.image = backdropOf(s);
      const v = viewOf(s, t);
      ctx.drawImage(s.image, v.sx, v.sy, v.sw, v.sh, 0, 0, W, H);
      drawLesson(ctx, s, t);
    }
    ctx.restore();
  };
  if (!spots.length) return view("chalk", 0);
  let j = 0;
  for (let k = 0; k < spots.length; k++) if (spots[k].from - 0.5 <= t) j = k;
  const cur = spots[j].at, prev = j > 0 ? spots[j - 1].at : cur;
  const q = prev !== cur ? inOut(clamp((t - (spots[j].from - 0.5)) / 0.5)) : 1;
  if (q >= 1) return view(cur, 0);
  // The slate sits on the reading side of the wall: the picture slides the way he walks.
  const dir = (cur === "chalk") !== isLtr(s) ? 1 : -1;
  view(prev, -dir * q * W);
  view(cur, dir * (1 - q) * W);
}

/* ------------------------------------------------------------------ one scene, whole */
export function drawScene(ctx, s, t, alpha = 1) {
  if (s.duo) { ctx.save(); ctx.globalAlpha = alpha; if (W > H) drawDuo(ctx, s, t); else drawDuoVertical(ctx, s, t); ctx.restore(); return; }
  if (s.evidence && s.desk) { ctx.save(); ctx.globalAlpha = alpha; drawDesk(ctx, s, t); ctx.restore(); return; }
  if (s.evidence) { ctx.save(); ctx.globalAlpha = alpha; drawEvidence(ctx, s, t); ctx.restore(); return; }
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
  drawMapMarks(ctx, s, t);
  (s.photos || []).forEach((p, n) => drawPhoto(ctx, p, n, t));
  const heads = (s.figures || []).map((f, i) => drawFigure(ctx, f, s, t, i));
  (s.labels || []).forEach((l, n) => drawLabel(ctx, l, n, s, t));
  if (s.lesson) drawLesson(ctx, s, t);
  (s.figures || []).forEach((f, i) => { if (heads[i]) drawBubble(ctx, f, heads[i], t, s); });
  ctx.restore();
}
