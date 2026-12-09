/**
 * Illustrated scenes: a drawn background (re-framed per shot with a slow camera), the studio's own characters drawn
 * in ink and acting on it (poses, blinking, talking, walking), hand-lettered signs and speech bubbles inside the
 * picture, and living air (smoke, dust, fire, rain…). Everything is a pure function of time, like the rest of the
 * runtime, so any frame can be drawn on its own.
 */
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
const POSES = {
  // [upper arm, forearm] in degrees from hanging straight down; positive swings outward (the front arm: toward the
  // face; the back arm: away behind).
  stand: { a: [[8, 6], [8, 6]] },
  talk: { a: [[8, 6], [35, 70]] },
  point: { a: [[8, 6], [88, 4]] },
  think: { a: [[8, 6], [-20, -155]] },
  shock: { a: [[150, 25], [150, 25]] },
  walk: { a: [[0, 10], [0, 10]] },
  run: { a: [[0, 60], [0, 60]] },
  sad: { a: [[3, 2], [3, 2]] },
  cheer: { a: [[165, 15], [165, 15]] },
  arms: { a: [[-25, -100], [-25, -100]] },
  shrug: { a: [[30, 100], [30, 100]] },
  sit: { a: [[15, 40], [15, 40]] },
};
function limb(ctx, x, y, a1, a2, l1, l2, w) {
  const x1 = x + Math.sin(a1 * D) * l1, y1 = y + Math.cos(a1 * D) * l1;
  const x2 = x1 + Math.sin((a1 + a2) * D) * l2, y2 = y1 + Math.cos((a1 + a2) * D) * l2;
  ctx.lineWidth = w; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  return [x2, y2];
}
function hand(ctx, x, y, u) {
  ctx.fillStyle = SKIN; ctx.strokeStyle = INK; ctx.lineWidth = 2.2 * u;
  ctx.beginPath(); ctx.arc(x, y, 3.6 * u, 0, 6.283); ctx.fill(); ctx.stroke();
}
function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function figureX(f, s, t) {
  if (f.walkTo == null) return f.x;
  const k = inOut(clamp((t - f.at) / Math.max(0.8, s.end - f.at - 0.3)));
  return lerp(f.x, f.walkTo, k);
}
function drawFigure(ctx, f, s, t, idx) {
  if (t < f.at - 0.01) return;
  const e = t - f.at;
  const size = f.h * H, u = size / 100;
  const pop = e < 0.45 ? back(e / 0.45) : 1;
  const walking = f.pose === "walk" || f.pose === "run" || (f.walkTo != null && Math.abs(f.walkTo - f.x) > 0.01);
  const dir = f.face === "left" ? -1 : f.face === "right" ? 1 : f.walkTo != null ? Math.sign(f.walkTo - f.x) || 0 : 0;
  const fwd = dir || 1;
  const x = figureX(f, s, t) * W;
  let y = f.y * H;
  const speedy = f.pose === "run" ? 13 : 8;
  const ph = (t + idx * 0.37) * (walking ? speedy : 2.1);
  const bob = walking ? Math.abs(Math.sin(ph)) * -3 * u : Math.sin(ph) * 0.9 * u;
  if (f.pose === "shock" && e < 0.5) y -= Math.sin(clamp(e / 0.5) * Math.PI) * 14 * u;
  if (f.pose === "cheer") y -= Math.abs(Math.sin(t * 5 + idx)) * 4 * u;
  ctx.save();
  ctx.globalAlpha *= clamp(e / 0.18);
  ctx.translate(x, y);
  ctx.scale(pop, pop);
  // Ground shadow.
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath(); ctx.ellipse(0, 0, 22 * u, 4.5 * u, 0, 0, 6.283); ctx.fill();
  const lean = f.pose === "run" ? 10 * fwd : f.pose === "sad" ? -2 * fwd : 0;
  ctx.rotate(lean * D * 0.6);
  ctx.translate(0, bob);
  const ink = Math.max(2.4, 3.4 * u);
  const sit = f.pose === "sit";
  // Legs.
  const hipY = sit ? -24 * u : -36 * u;
  for (const side of [-1, 1]) {
    const sw = walking ? Math.sin(ph + (side > 0 ? 0 : Math.PI)) * (f.pose === "run" ? 34 : 24) : 0;
    const [fx, fy] = sit
      ? limb(ctx, side * 5 * u, hipY, 90 * fwd, -90 * fwd, 14 * u, 22 * u, ink)
      : limb(ctx, side * 6 * u, hipY, sw * fwd + side * 4, walking ? Math.max(0, -sw) * 0.8 * fwd : 0, 18 * u, 18 * u, ink);
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(fx + 3 * u * fwd, fy + 0.5 * u, 5.5 * u, 2.6 * u, 0, 0, 6.283); ctx.fill();
  }
  // Torso: a rounded tunic in the character's colour (a suit is dark with a shirt and tie).
  const suit = f.wear === "suit";
  const body = f.color || (suit ? "#2b3550" : "#6d8a52");
  const top = sit ? -62 * u : -74 * u, bot = hipY + 3 * u;
  ctx.fillStyle = body; ctx.strokeStyle = INK; ctx.lineWidth = ink;
  ctx.beginPath();
  ctx.moveTo(-12 * u, top + 3 * u); ctx.quadraticCurveTo(0, top - 2 * u, 12 * u, top + 3 * u);
  ctx.lineTo(14 * u, bot); ctx.quadraticCurveTo(0, bot + 4 * u, -14 * u, bot); ctx.closePath();
  ctx.fill(); ctx.stroke();
  if (suit) {
    ctx.fillStyle = "#f2efe6"; ctx.beginPath(); ctx.moveTo(-5 * u, top + 1 * u); ctx.lineTo(0, top + 14 * u); ctx.lineTo(5 * u, top + 1 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#b3261e"; ctx.beginPath(); ctx.moveTo(-1.6 * u, top + 3 * u); ctx.lineTo(1.6 * u, top + 3 * u); ctx.lineTo(2.4 * u, top + 17 * u); ctx.lineTo(0, top + 20 * u); ctx.lineTo(-2.4 * u, top + 17 * u); ctx.closePath(); ctx.fill();
  } else {
    // A belt line and a fold give the tunic weight.
    ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = ink * 0.6;
    ctx.beginPath(); ctx.moveTo(-13 * u, bot - 10 * u); ctx.quadraticCurveTo(0, bot - 7 * u, 13 * u, bot - 10 * u); ctx.stroke();
  }
  // Arms.
  const pose = POSES[f.pose] || POSES.stand;
  const arms = pose.a.map(a => [...a]);
  if (walking) { const sw = Math.sin(ph) * (f.pose === "run" ? 40 : 26); arms[0] = [sw, 16]; arms[1] = [sw, 16]; }
  if (f.pose === "talk" || (f.sayAt != null && t >= f.sayAt && t < f.sayAt + 2.4)) { arms[1] = [35 + 18 * Math.sin(t * 5.2 + idx), 60 + 25 * Math.sin(t * 3.7)]; }
  if (f.pose === "cheer") { arms[0][0] += 10 * Math.sin(t * 7); arms[1][0] -= 10 * Math.sin(t * 7 + 1); }
  if (f.pose === "point") { const k = out3(e / 0.4); arms[1] = [lerp(8, 88, k), 4]; }
  const shoulderY = top + 5 * u;
  const handsAt = [];
  for (const n of [0, 1]) {
    // Arm 1 is the one toward the face; angles swing toward the face direction.
    const sg = n === 1 ? fwd : -fwd;
    const [a1, a2] = arms[n];
    const p = limb(ctx, sg * 11 * u, shoulderY, a1 * sg, a2 * sg, 17 * u, 16 * u, ink);
    handsAt.push(p);
  }
  for (const [hx, hy] of handsAt) hand(ctx, hx, hy, u);
  // Head.
  const tilt = f.pose === "sad" ? 10 * fwd : f.pose === "think" ? -8 * fwd : Math.sin(t * 1.3 + idx) * 2;
  const hx = 0, hy = top - 13 * u;
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(tilt * D);
  if (f.wear === "ghutra" || f.wear === "shemagh") {
    // Head cloth falling to the shoulders, behind the face.
    ctx.fillStyle = f.wear === "ghutra" ? "#f7f5ef" : "#f1ece2"; ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.9;
    ctx.beginPath(); ctx.moveTo(-15 * u, -4 * u); ctx.quadraticCurveTo(-17 * u, 12 * u, -13 * u, 20 * u); ctx.lineTo(13 * u, 20 * u); ctx.quadraticCurveTo(17 * u, 12 * u, 15 * u, -4 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = SKIN; ctx.strokeStyle = INK; ctx.lineWidth = ink;
  ctx.beginPath(); ctx.arc(0, 0, 13 * u, 0, 6.283); ctx.fill(); ctx.stroke();
  // Face.
  const ex = dir * 3.6 * u, shock = f.pose === "shock" && e < 2.5;
  const blink = ((t + idx * 1.7) % 3.8) < 0.11;
  ctx.fillStyle = INK;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(ex + side * 4.6 * u, -1.5 * u, (shock ? 2.6 : 2.1) * u, blink ? 0.35 * u : (shock ? 3.6 : 3) * u, 0, 0, 6.283); ctx.fill();
    if (!blink) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex + side * 4.6 * u + 0.7 * u, -2.6 * u, 0.75 * u, 0, 6.283); ctx.fill(); ctx.fillStyle = INK; }
  }
  // Brows.
  ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.7;
  const brow = f.pose === "sad" ? 1 : f.pose === "arms" ? -1 : shock ? 0 : f.pose === "think" ? 0.5 : 0;
  for (const side of [-1, 1]) {
    const bx = ex + side * 4.6 * u, by = (shock ? -8.5 : -7) * u;
    ctx.beginPath(); ctx.moveTo(bx - 2.6 * u, by + side * brow * 1.4 * u); ctx.lineTo(bx + 2.6 * u, by - side * brow * 1.4 * u); ctx.stroke();
  }
  // Mouth.
  const talking = f.pose === "talk" || (f.sayAt != null && t >= f.sayAt && t < f.sayAt + 2.4);
  const my = 5.5 * u, mx = ex * 0.8;
  if (shock) { ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(mx, my + 0.6 * u, 2.2 * u, 3 * u, 0, 0, 6.283); ctx.fill(); }
  else if (talking) { const o = 0.4 + 0.6 * Math.abs(Math.sin(t * 13 + idx)); ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(mx, my, 2.8 * u, 2.2 * u * o + 0.3 * u, 0, 0, 6.283); ctx.fill(); }
  else {
    ctx.beginPath();
    if (f.pose === "sad") ctx.arc(mx, my + 3 * u, 3 * u, 1.15 * Math.PI, 1.85 * Math.PI);
    else if (f.pose === "cheer") { ctx.fillStyle = INK; ctx.arc(mx, my - 0.5 * u, 3.6 * u, 0.05 * Math.PI, 0.95 * Math.PI); ctx.fill(); }
    else if (f.pose === "arms") { ctx.moveTo(mx - 2.6 * u, my); ctx.lineTo(mx + 2.6 * u, my); }
    else ctx.arc(mx, my - 1.5 * u, 3 * u, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }
  // Headwear on top of the head.
  ctx.lineWidth = ink * 0.9; ctx.strokeStyle = INK;
  if (f.wear === "ghutra" || f.wear === "shemagh") {
    ctx.fillStyle = f.wear === "ghutra" ? "#f7f5ef" : "#f1ece2";
    ctx.beginPath(); ctx.ellipse(0, -6.5 * u, 15 * u, 9.5 * u, 0, Math.PI, 2 * Math.PI); ctx.quadraticCurveTo(0, -9.5 * u, -15 * u, -6.5 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (f.wear === "shemagh") {
      ctx.fillStyle = "#b3261e";
      for (let gx = -12; gx <= 12; gx += 4) for (let gy = -13; gy <= -4; gy += 4) if ((gx + gy) % 8 === 0) { ctx.beginPath(); ctx.arc(gx * u, gy * u, 1 * u, 0, 6.283); ctx.fill(); }
    }
    ctx.lineWidth = ink * 1.1; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.ellipse(0, -13.5 * u, 11.5 * u, 2.6 * u, 0, Math.PI, 2 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -11.2 * u, 12.4 * u, 2.6 * u, 0, Math.PI, 2 * Math.PI); ctx.stroke();
  } else if (f.wear === "turban" || f.wear === "scarf") {
    ctx.fillStyle = f.wear === "turban" ? "#f3f0e6" : "#c9a227";
    ctx.beginPath(); ctx.ellipse(0, -9.5 * u, 14.5 * u, 7 * u, 0, Math.PI * 0.95, Math.PI * 2.05); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,.4)"; ctx.lineWidth = ink * 0.5;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(0, (-12 + k * 2.4) * u, (13 - k) * u, 3 * u, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
    if (f.wear === "scarf") { ctx.fillStyle = "#7b2d26"; for (let k = -10; k <= 10; k += 5) { ctx.beginPath(); ctx.arc(k * u, -10 * u, 1.1 * u, 0, 6.283); ctx.fill(); } }
  } else if (f.wear === "helmet") {
    ctx.fillStyle = "#5d6b3f";
    ctx.beginPath(); ctx.arc(0, -6 * u, 14.6 * u, Math.PI, 2 * Math.PI); ctx.lineTo(17 * u, -6 * u); ctx.lineTo(-17 * u, -6 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (f.wear === "cap") {
    ctx.fillStyle = "#33415c";
    ctx.beginPath(); ctx.arc(0, -4 * u, 13.4 * u, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(fwd * 4 * u, -4 * u); ctx.lineTo(fwd * 20 * u, -3 * u); ctx.stroke();
  }
  if (f.wear === "glasses" || (suit && f.glasses)) {
    ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.6;
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(ex + side * 4.6 * u, -1.5 * u, 3.8 * u, 0, 6.283); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(ex - 0.8 * u, -1.8 * u); ctx.lineTo(ex + 0.8 * u, -1.8 * u); ctx.stroke();
  }
  ctx.restore();
  // Marks of feeling.
  if (shock && e < 1.4) {
    ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.8;
    for (const a of [-40, -20, 0, 20, 40]) {
      const r0 = 20 * u, r1 = (26 + 4 * Math.sin(e * 18)) * u;
      ctx.beginPath(); ctx.moveTo(hx + Math.sin(a * D) * r0, hy - Math.cos(a * D) * r0); ctx.lineTo(hx + Math.sin(a * D) * r1, hy - Math.cos(a * D) * r1); ctx.stroke();
    }
  }
  if (f.pose === "think") {
    ctx.fillStyle = INK; ctx.font = `700 ${18 * u}px ${HAND}`; ctx.textAlign = "center";
    ctx.globalAlpha *= 0.6 + 0.4 * Math.sin(t * 3);
    ctx.fillText("؟", hx + fwd * 16 * u, hy - 18 * u);
  }
  ctx.restore();
  return { x, top: y + (top - 26 * u) * pop, u };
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

/* ------------------------------------------------------------------ one scene, whole */
export function drawScene(ctx, s, t, alpha = 1) {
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
  const heads = (s.figures || []).map((f, i) => drawFigure(ctx, f, s, t, i));
  (s.labels || []).forEach((l, n) => drawLabel(ctx, l, n, s, t));
  (s.figures || []).forEach((f, i) => { if (heads[i]) drawBubble(ctx, f, heads[i], t, s); });
  ctx.restore();
}
