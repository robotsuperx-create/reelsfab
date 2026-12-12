/**
 * The studio's drawn places, painted in code: no generated pictures. Each backdrop is a spec
 * ({kind, time, style, …, seed}) painted once into a canvas in the house ink style — flat fills, wobbly ink lines,
 * cross-hatched shadows, paper grain — so every episode can have as many places as it needs, all of one hand.
 * Kinds: city, street, desert, mountains, sea, port, oilfield, camp, market, office, warroom, hall, courtroom,
 * study, lab, chess, scales, crossroads, map.
 */
const INK = "#1c1915";
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hashOf(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mix(c1, c2, k) {
  const p = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1), b = p(c2);
  return "#" + a.map((v, i) => Math.round(lerp(v, b[i], k)).toString(16).padStart(2, "0")).join("");
}

/* ------------------------------------------------------------------ light by time of day */
const TIMES = {
  day: { sky: ["#86bfe0", "#cfe6ef", "#f4e7c8"], sun: "#fff4d0", light: 1, shade: 0.22, glow: null, lit: 0 },
  dawn: { sky: ["#7d8fb8", "#f0b58e", "#fbe2c2"], sun: "#ffd9a0", light: 0.92, shade: 0.25, glow: "#ffb070", lit: 0.25 },
  dusk: { sky: ["#3a2d5c", "#b8607a", "#f3b571"], sun: "#ffc27a", light: 0.8, shade: 0.3, glow: "#ff9a50", lit: 0.6 },
  night: { sky: ["#0b1528", "#1d2d52", "#3b4a72"], sun: "#f4efd8", light: 0.55, shade: 0.38, glow: "#ffb45a", lit: 1 },
};
const timeOf = spec => TIMES[spec.time] || TIMES.day;
/** Darken a fill colour for the time of day (night is cool and dim, dusk warm). */
function tone(c, T) {
  if (T.light >= 1) return c;
  const target = T === TIMES.night ? "#1a2238" : T === TIMES.dusk ? "#4a2f3a" : "#6a5040";
  return mix(c, target, (1 - T.light) * 0.9);
}

/* ------------------------------------------------------------------ the pen */
let ctx, W, H, U, R;
function wob(pts, amp = 1.6) { return pts.map(([x, y]) => [x + (R() - 0.5) * amp * U, y + (R() - 0.5) * amp * U]); }
function path(pts, close = true) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}
function shape(pts, fill, sw = 4, amp = 1.6) {
  const p = wob(pts, amp);
  path(p);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (sw) { ctx.strokeStyle = INK; ctx.lineWidth = sw * U; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke(); }
  return p;
}
const rect = (x, y, w, h, fill, sw = 4) => shape([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, sw);
function line(x1, y1, x2, y2, sw = 3, color = INK, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = sw * U; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x1 + (R() - 0.5) * U, y1 + (R() - 0.5) * U); ctx.lineTo(x2 + (R() - 0.5) * U, y2 + (R() - 0.5) * U); ctx.stroke(); ctx.restore();
}
function ellipse(x, y, rx, ry, fill, sw = 4) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (sw) { ctx.strokeStyle = INK; ctx.lineWidth = sw * U; ctx.stroke(); }
}
/** Cross-hatching inside the last path (or a rectangle): the ink shadow of the house style. */
function hatch(pts, angle = 35, gap = 9, alpha = 0.32, sw = 1.6) {
  ctx.save();
  path(pts); ctx.clip();
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const d = Math.hypot(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = angle * Math.PI / 180;
  ctx.strokeStyle = INK; ctx.globalAlpha = alpha; ctx.lineWidth = sw * U;
  for (let k = -d; k < d; k += gap * U) {
    const ox = Math.cos(a + Math.PI / 2) * k, oy = Math.sin(a + Math.PI / 2) * k;
    ctx.beginPath(); ctx.moveTo(cx + ox - Math.cos(a) * d, cy + oy - Math.sin(a) * d); ctx.lineTo(cx + ox + Math.cos(a) * d, cy + oy + Math.sin(a) * d); ctx.stroke();
  }
  ctx.restore();
}
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
function glowAt(x, y, r, color, alpha = 0.5) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save(); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = "screen"; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.restore();
}

/* ------------------------------------------------------------------ sky, ground, finish */
function sky(T, horizon = 0.62) {
  const g = ctx.createLinearGradient(0, 0, 0, H * horizon);
  g.addColorStop(0, T.sky[0]); g.addColorStop(0.6, T.sky[1]); g.addColorStop(1, T.sky[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (T === TIMES.night) {
    for (let i = 0; i < 140; i++) { ctx.fillStyle = `rgba(245,240,220,${0.3 + R() * 0.7})`; ctx.beginPath(); ctx.arc(R() * W, R() * H * horizon * 0.8, (0.6 + R() * 1.6) * U, 0, 7); ctx.fill(); }
    const mx = W * (0.72 + R() * 0.15);
    glowAt(mx, H * 0.16, 160 * U, "#e8e4d0", 0.35);
    ellipse(mx, H * 0.16, 34 * U, 34 * U, T.sun, 3);
  } else {
    const sx = W * (T === TIMES.dawn ? 0.2 : T === TIMES.dusk ? 0.78 : 0.7), sy = H * (T === TIMES.day ? 0.15 : horizon * 0.75);
    glowAt(sx, sy, 260 * U, T.sun, 0.7);
    ellipse(sx, sy, 42 * U, 42 * U, T.sun, 0);
    for (let i = 0; i < 4; i++) cloud(R() * W, H * (0.08 + R() * 0.25), 0.7 + R() * 0.8, T);
  }
}
function cloud(x, y, s, T) {
  ctx.save(); ctx.globalAlpha = 0.85;
  ctx.fillStyle = T === TIMES.dusk ? "#f3c3a8" : T === TIMES.dawn ? "#fbe0cf" : "#fbf6ea";
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(x + (i - 2) * 46 * s * U, y - Math.sin((i / 4) * Math.PI) * 24 * s * U, (52 + R() * 18) * s * U, (26 + R() * 8) * s * U, 0, 0, 7); ctx.fill(); }
  ctx.restore();
}
function ground(y, color, T, lines = true) {
  const p = shape([[-20, y], [W + 20, y - 6 * U], [W + 20, H + 20], [-20, H + 20]], tone(color, T), 4);
  if (lines) for (let i = 0; i < 30; i++) { const x = R() * W, yy = y + 20 * U + R() * (H - y); line(x, yy, x + (20 + R() * 40) * U, yy - R() * 4 * U, 1.8, INK, 0.25); }
  hatch(box(0, lerp(y, H, 0.65), W, H), 30, 10, 0.18);
  return p;
}
let grainCanvas = null;
function finish(T) {
  if (!grainCanvas) {
    grainCanvas = document.createElement("canvas"); grainCanvas.width = grainCanvas.height = 256;
    const g = grainCanvas.getContext("2d"), d = g.createImageData(256, 256), r = rng(7);
    for (let i = 0; i < d.data.length; i += 4) { const v = 120 + r() * 100; d.data[i] = v; d.data[i + 1] = v * 0.93; d.data[i + 2] = v * 0.8; d.data[i + 3] = 40; }
    g.putImageData(d, 0, 0);
  }
  ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.fillStyle = ctx.createPattern(grainCanvas, "repeat"); ctx.fillRect(0, 0, W, H); ctx.restore();
  if (T === TIMES.night) { ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.fillStyle = "rgba(70,90,150,.25)"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  if (T === TIMES.dusk) { ctx.save(); ctx.globalCompositeOperation = "soft-light"; ctx.fillStyle = "rgba(255,140,80,.25)"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  const v = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.4, W / 2, H * 0.48, W * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.35)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

/* ------------------------------------------------------------------ buildings */
const PAL = {
  "old-arab": ["#b9875a", "#a87548", "#c4946a", "#9c6a42"],
  gulf: ["#5d7f9c", "#6f93ad", "#48698a", "#7fa3b8"],
  western: ["#b7a58f", "#9e8a76", "#c9b9a2", "#8f7f6c"],
  persian: ["#d8b98c", "#cfae80", "#e2c79c", "#c4a174"],
  levant: ["#d9cdb4", "#cdbf9f", "#e4d9c2", "#bfb08f"],
  ruins: ["#9b8a78", "#8a7968", "#a99886", "#7c6c5c"],
};
function windowsGrid(x, y, w, h, T, cols, rows, kind = "rect") {
  const cw = w / cols, rh = h / rows;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const wx = x + c * cw + cw * 0.25, wy = y + r * rh + rh * 0.22, ww = cw * 0.5, wh = rh * 0.56;
    const on = R() < T.lit * 0.75;
    const fill = on ? "#ffd27a" : kind === "glass" ? "#9ec3d8" : "#3b2e26";
    if (kind === "arch") { ctx.beginPath(); ctx.moveTo(wx, wy + wh); ctx.lineTo(wx, wy + ww / 2); ctx.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0); ctx.lineTo(wx + ww, wy + wh); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2 * U; ctx.stroke(); }
    else { ctx.fillStyle = fill; ctx.fillRect(wx, wy, ww, wh); ctx.strokeStyle = INK; ctx.lineWidth = (kind === "glass" ? 1.2 : 2) * U; ctx.strokeRect(wx, wy, ww, wh); }
    if (on) glowAt(wx + ww / 2, wy + wh / 2, ww * 2.5, "#ffb45a", 0.25 * T.lit);
  }
}
function building(style, x, base, w, h, T, opts = {}) {
  const pal = PAL[style] || PAL["old-arab"];
  const c = tone(pal[Math.floor(R() * pal.length)], T);
  const top = base - h;
  if (style === "gulf") {
    const crown = R();
    const pts = crown < 0.33 ? [[x, top + 30 * U], [x + w / 2, top - 40 * U], [x + w, top + 30 * U], [x + w, base], [x, base]] : crown < 0.6 ? [[x, top], [x + w * 0.8, top - 30 * U], [x + w, top + 10 * U], [x + w, base], [x, base]] : box(x, top, w, h);
    shape(pts, c, 4);
    ctx.save(); path(pts); ctx.clip(); windowsGrid(x + 4 * U, top + 30 * U, w - 8 * U, h - 40 * U, T, Math.max(3, Math.round(w / (26 * U))), Math.max(5, Math.round(h / (30 * U))), "glass"); ctx.restore();
    hatch(box(x + w * 0.62, top, w * 0.38, h), 35, 9, 0.3);
    return;
  }
  const pts = box(x, top, w, h);
  if (style === "ruins") {
    const broken = [[x, top + R() * 30 * U]];
    for (let k = 1; k < 6; k++) broken.push([x + (w * k) / 6, top + R() * h * 0.35]);
    broken.push([x + w, top + R() * 40 * U], [x + w, base], [x, base]);
    shape(broken, c, 4);
    ctx.save(); path(broken); ctx.clip(); windowsGrid(x, top + h * 0.2, w, h * 0.7, { ...T, lit: 0 }, Math.max(2, Math.round(w / (40 * U))), Math.max(2, Math.round(h / (55 * U))), "rect"); ctx.restore();
    hatch(broken, 35, 8, 0.28);
    return;
  }
  shape(pts, c, 4);
  const cols = Math.max(2, Math.round(w / (38 * U))), rows = Math.max(2, Math.round(h / (52 * U)));
  if (style === "old-arab") {
    // Yemeni tower houses: white gypsum bands and arched windows, a parapet.
    for (let k = 1; k < rows; k++) { const yy = top + (h * k) / rows - 6 * U; rect(x, yy, w, 6 * U, "#f2ece0", 2); }
    windowsGrid(x, top + 8 * U, w, h - 16 * U, T, cols, rows, "arch");
    for (let k = 0; k < Math.round(w / (14 * U)); k++) rect(x + k * 14 * U, top - 10 * U, 8 * U, 10 * U, c, 2.5);
  } else if (style === "persian") {
    windowsGrid(x, top + 10 * U, w, h - 20 * U, T, cols, Math.max(1, rows - 1), "arch");
    rect(x - 4 * U, top - 8 * U, w + 8 * U, 10 * U, tone("#c9aa7c", T), 2.5);
  } else if (style === "western") {
    rect(x - 6 * U, top - 12 * U, w + 12 * U, 14 * U, tone("#d8cdb8", T), 3);
    windowsGrid(x, top + 6 * U, w, h - 12 * U, T, cols, rows, "rect");
  } else {
    windowsGrid(x, top + 6 * U, w, h - 12 * U, T, cols, rows, R() < 0.5 ? "arch" : "rect");
    rect(x - 3 * U, top - 6 * U, w + 6 * U, 8 * U, tone("#efe6d2", T), 2.5);
  }
  if (!opts.flat) hatch(box(x + w * 0.66, top, w * 0.34, h), 35, 9, 0.3);
}
function dome(cx, base, r, color, T, minarets = true) {
  rect(cx - r * 1.3, base - r * 0.9, r * 2.6, r * 0.9, tone("#e2c79c", T), 3.5);
  ctx.beginPath(); ctx.moveTo(cx - r, base - r * 0.9); ctx.bezierCurveTo(cx - r * 1.1, base - r * 2.2, cx - r * 0.2, base - r * 2.4, cx, base - r * 2.9); ctx.bezierCurveTo(cx + r * 0.2, base - r * 2.4, cx + r * 1.1, base - r * 2.2, cx + r, base - r * 0.9); ctx.closePath();
  ctx.fillStyle = tone(color, T); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4 * U; ctx.stroke();
  ctx.save(); ctx.clip(); for (let k = 0; k < 7; k++) line(cx - r + k * r / 3, base - r * 0.9, cx, base - r * 2.8, 1.6, "#e8f4f0", 0.5); ctx.restore();
  line(cx, base - r * 2.9, cx, base - r * 3.3, 3);
  ellipse(cx, base - r * 3.35, 5 * U, 5 * U, "#e0b84a", 2);
  if (minarets) for (const side of [-1, 1]) {
    const mx = cx + side * r * 1.7;
    rect(mx - 9 * U, base - r * 3.4, 18 * U, r * 3.4, tone("#e2c79c", T), 3);
    rect(mx - 13 * U, base - r * 2.6, 26 * U, 8 * U, tone(color, T), 2.5);
    ctx.beginPath(); ctx.moveTo(mx - 10 * U, base - r * 3.4); ctx.quadraticCurveTo(mx, base - r * 3.9, mx + 10 * U, base - r * 3.4); ctx.closePath(); ctx.fillStyle = tone(color, T); ctx.fill(); ctx.lineWidth = 3 * U; ctx.stroke();
  }
}
function palm(x, base, s, T) {
  ctx.save();
  ctx.strokeStyle = tone("#6b4a2a", T); ctx.lineWidth = 14 * s * U; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x, base); ctx.quadraticCurveTo(x + 14 * s * U, base - 120 * s * U, x - 6 * s * U, base - 240 * s * U); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * U; ctx.stroke();
  for (let k = 0; k < 7; k++) {
    const a = (k / 6) * Math.PI - Math.PI, ex = x - 6 * s * U + Math.cos(a) * 120 * s * U, ey = base - 200 * s * U + Math.sin(a) * 50 * s * U;
    ctx.strokeStyle = tone("#3f6b3a", T); ctx.lineWidth = 13 * s * U;
    ctx.beginPath(); ctx.moveTo(x - 6 * s * U, base - 240 * s * U); ctx.quadraticCurveTo((x + ex) / 2, base - 300 * s * U, ex, ey); ctx.stroke();
  }
  ctx.restore();
}
function lamp(x, base, h, T) {
  line(x, base, x, base - h, 5);
  rect(x - 10 * U, base - h - 22 * U, 20 * U, 22 * U, T.lit ? "#ffd27a" : "#e9dcc0", 3);
  if (T.lit) glowAt(x, base - h - 10 * U, 120 * U, "#ffb45a", 0.45 * T.lit);
}

/* ------------------------------------------------------------------ outdoor places */
function city(spec, T) {
  const style = spec.style || "old-arab";
  sky(T, 0.6);
  // Far skyline: soft silhouettes.
  ctx.save(); ctx.globalAlpha = 0.55;
  for (let x = -40 * U; x < W; x += (60 + R() * 80) * U) { const h = (80 + R() * 160) * (style === "gulf" ? 2 : 1) * U; ctx.fillStyle = tone(style === "gulf" ? "#7d93ad" : "#b9a58a", T); ctx.fillRect(x, H * 0.6 - h, (50 + R() * 60) * U, h); }
  ctx.restore();
  // Near row of buildings (lower in a Persian city, so its mosque rises above them).
  const domeX = W * (0.35 + R() * 0.3);
  let x = -30 * U;
  while (x < W) {
    const w = (style === "gulf" ? 110 + R() * 90 : 90 + R() * 110) * U;
    const h = (style === "gulf" ? 260 + R() * 330 : style === "western" ? 200 + R() * 160 : style === "persian" ? 90 + R() * 90 : 170 + R() * 200) * U;
    if (!(style === "persian" && Math.abs(x + w / 2 - domeX) < 200 * U)) building(style, x, H * 0.66, w, h, T);
    x += w + (R() < 0.3 ? 30 * U : 2 * U);
  }
  if (style === "persian") dome(domeX, H * 0.66, 90 * U, "#2aa6a0", T);
  ground(H * 0.66, style === "gulf" ? "#b9b0a0" : style === "western" ? "#9e9a90" : "#c9a87a", T);
  if (style === "gulf") { for (let k = 0; k < 4; k++) palm(W * (0.1 + k * 0.27), H * 0.8, 0.8, T); }
  else for (let k = 0; k < 3; k++) lamp(W * (0.15 + k * 0.35), H * 0.86, 150 * U, T);
  if (style === "ruins") rubble(T);
}
function rubble(T) {
  for (let i = 0; i < 40; i++) { const x = R() * W, y = H * (0.78 + R() * 0.2), s = (14 + R() * 30) * U; shape([[x, y], [x + s, y - s * 0.6], [x + s * 1.6, y], [x + s * 0.8, y + s * 0.3]], tone(["#a68f75", "#8c7a66", "#b9a184"][i % 3], T), 2.5); }
  for (let i = 0; i < 5; i++) { const x = R() * W; line(x, H * 0.7, x + (R() - 0.5) * 160 * U, H * 0.85, 6, "#5b4636"); }
  for (let k = 0; k < 3; k++) smokeColumn(W * (0.2 + k * 0.3), H * 0.6, T);
}
function smokeColumn(x, y, T) {
  for (let k = 0; k < 9; k++) { ctx.save(); ctx.globalAlpha = 0.42 - k * 0.035; ctx.fillStyle = T === TIMES.night ? "#1a1a22" : "#4a443e"; ctx.beginPath(); ctx.ellipse(x + k * 22 * U + (R() - 0.5) * 30 * U, y - k * 46 * U, (40 + k * 12) * U, (28 + k * 7) * U, 0, 0, 7); ctx.fill(); ctx.restore(); }
}
function street(spec, T) {
  const style = spec.style || "old-arab";
  sky(T, 0.5);
  const vx = W * 0.5, vy = H * 0.55;
  // Buildings on both sides, getting smaller toward the vanishing point.
  for (const side of [-1, 1]) {
    let x = side < 0 ? 0 : W;
    for (let k = 0; k < 5; k++) {
      const depth = k / 5, w = lerp(330, 70, depth) * U, h = lerp(700, 180, depth) * U, base = lerp(H * 0.92, vy + 20 * U, depth);
      const bx = side < 0 ? x : x - w;
      building(style, bx, base, w, h, T);
      x += side * w * 0.92;
      if (Math.abs(x - vx) < 80 * U) break;
    }
  }
  shape([[W * 0.28, H], [vx - 40 * U, vy + 30 * U], [vx + 40 * U, vy + 30 * U], [W * 0.72, H]], tone("#bfae92", T), 4);
  for (let k = 1; k < 9; k++) { const y = lerp(vy + 30 * U, H, (k / 9) ** 1.6); line(lerp(vx - 40 * U, W * 0.28, (y - vy) / (H - vy)), y, lerp(vx + 40 * U, W * 0.72, (y - vy) / (H - vy)), y, 1.6, INK, 0.3); }
  lamp(W * 0.27, H * 0.9, 220 * U, T); lamp(W * 0.74, H * 0.9, 220 * U, T);
  if (style === "ruins") rubble(T);
}
function desert(spec, T) {
  sky(T, 0.55);
  for (let k = 0; k < 4; k++) {
    const y = H * (0.55 + k * 0.1), c = tone(mix("#e3c08c", "#c9955a", k / 3), T);
    const pts = [[-20, H + 20], [-20, y]];
    for (let x = 0; x <= W + 40; x += 80 * U) pts.push([x, y - Math.sin(x / (240 + k * 60) / U + k) * (30 + k * 10) * U]);
    pts.push([W + 20, H + 20]);
    shape(pts, c, 3.5);
    if (k === 3) hatch(box(0, H * 0.86, W, H), 25, 11, 0.2);
  }
  const props = spec.props || [];
  if (props.includes("road")) { shape([[W * 0.42, H], [W * 0.49, H * 0.58], [W * 0.51, H * 0.58], [W * 0.58, H]], tone("#6d6a66", T), 3); for (let k = 0; k < 6; k++) { const y = lerp(H * 0.6, H, k / 6); line(W / 2, y, W / 2, y + 16 * U * (1 + k), 4, "#f2e6c8"); } }
  if (props.includes("border")) { for (let k = 0; k < 7; k++) { const x = W * (0.05 + k * 0.15); line(x, H * 0.74, x, H * 0.66, 5); } line(0, H * 0.68, W, H * 0.68, 3); line(0, H * 0.71, W, H * 0.71, 3); rect(W * 0.62, H * 0.58, 120 * U, 100 * U, tone("#d8cdb4", T), 4); }
  if (props.includes("oil")) for (let k = 0; k < 3; k++) pumpjack(W * (0.15 + k * 0.32), H * 0.78, 0.8, T);
}
function pumpjack(x, base, s, T) {
  shape([[x - 50 * s * U, base], [x - 10 * s * U, base - 110 * s * U], [x + 30 * s * U, base]], tone("#5a5d66", T), 4);
  shape([[x - 110 * s * U, base - 120 * s * U], [x + 80 * s * U, base - 100 * s * U], [x + 80 * s * U, base - 88 * s * U], [x - 110 * s * U, base - 108 * s * U]], tone("#b5532c", T), 3.5);
  shape([[x - 130 * s * U, base - 140 * s * U], [x - 100 * s * U, base - 135 * s * U], [x - 100 * s * U, base - 80 * s * U], [x - 130 * s * U, base - 90 * s * U]], tone("#b5532c", T), 3);
}
function mountains(spec, T) {
  sky(T, 0.6);
  const snowy = spec.style === "snowy";
  for (let k = 0; k < 3; k++) {
    const y = H * (0.42 + k * 0.1), amp = (160 - k * 40) * U;
    const pts = [[-20, H + 20]];
    for (let x = -20; x <= W + 60; x += (90 + R() * 70) * U) pts.push([x, y - R() * amp]);
    pts.push([W + 20, H + 20]);
    const p = shape(pts, tone(snowy ? mix("#7d879c", "#a7a08f", k / 2) : mix("#a88a6c", "#8a6a4c", k / 2), T), 4);
    hatch(p, 40, 12, 0.18);
    if (snowy && k === 0) for (let i = 1; i < pts.length - 1; i++) { const [px, py] = p[i]; if (py < y - amp * 0.5) shape([[px - 40 * U, py + 34 * U], [px, py], [px + 40 * U, py + 34 * U], [px + 12 * U, py + 26 * U], [px, py + 38 * U], [px - 14 * U, py + 26 * U]], "#f5f3ee", 2.5); }
  }
  if (spec.style === "terraces" || !spec.style) {
    // Yemeni terraces: stepped green bands up the near slope, a tower village on the ridge.
    for (let k = 0; k < 8; k++) { const y = H * (0.62 + k * 0.045), w = W * (0.55 - k * 0.03); shape([[-10, y], [w, y - 10 * U], [w + 30 * U, y + 22 * U], [-10, y + 26 * U]], tone(k % 2 ? "#7d9b5a" : "#94ad6a", T), 3); }
    for (let k = 0; k < 6; k++) building("old-arab", W * (0.56 + k * 0.055), H * 0.5, 60 * U, (80 + R() * 70) * U, T, { flat: true });
  }
  ground(H * 0.86, "#c9a87a", T);
}
function sea(spec, T, port = false) {
  sky(T, 0.5);
  const hz = H * 0.5;
  const g = ctx.createLinearGradient(0, hz, 0, H);
  g.addColorStop(0, tone("#6f9a98", T)); g.addColorStop(1, tone("#3f6f78", T));
  ctx.fillStyle = g; ctx.fillRect(0, hz, W, H - hz);
  for (let i = 0; i < 80; i++) { const x = R() * W, y = hz + 10 * U + R() * (H - hz); ctx.strokeStyle = "rgba(235,242,236,.55)"; ctx.lineWidth = 2.2 * U; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 18 * U, y - 7 * U, x + 36 * U, y); ctx.stroke(); }
  const ships = spec.ships ?? 4;
  for (let k = 0; k < ships; k++) ship(W * (0.08 + k * (0.85 / Math.max(1, ships))), hz + 14 * U, 0.6 + R() * 0.5, T);
  if (spec.warship !== false) warship(W * 0.86, hz + 6 * U, 0.6, T);
  if (port) {
    shape([[-20, H * 0.7], [W + 20, H * 0.66], [W + 20, H + 20], [-20, H + 20]], tone("#b9a68a", T), 4);
    hatch(box(0, H * 0.85, W, H), 30, 10, 0.2);
    for (const x of [W * 0.12, W * 0.7]) crane(x, H * 0.69, 1, T);
    const cols = ["#b5532c", "#2f6b8f", "#c9a227", "#5d6b3f", "#8a3b2e", "#4c6e6a"];
    for (let row = 0; row < 3; row++) for (let k = 0; k < 5; k++) { const x = W * 0.3 + k * 130 * U + (row % 2) * 20 * U, y = H * 0.66 - row * 52 * U; rect(x, y, 128 * U, 52 * U, tone(cols[Math.floor(R() * cols.length)], T), 3); for (let q = 1; q < 7; q++) line(x + q * 18 * U, y + 6 * U, x + q * 18 * U, y + 46 * U, 1.4, INK, 0.45); }
  } else {
    shape([[-20, H * 0.82], [W * 0.4, H * 0.78], [W * 0.7, H * 0.84], [W + 20, H * 0.8], [W + 20, H + 20], [-20, H + 20]], tone("#d9c09a", T), 4);
  }
}
function ship(x, y, s, T) {
  const w = 260 * s * U, h = 34 * s * U;
  shape([[x, y], [x + w, y], [x + w - 24 * s * U, y + h], [x + 20 * s * U, y + h]], tone("#3f4a55", T), 3);
  const cols = ["#b5532c", "#2f6b8f", "#c9a227", "#5d6b3f"];
  for (let k = 0; k < 6; k++) rect(x + 30 * s * U + k * 30 * s * U, y - 22 * s * U, 28 * s * U, 22 * s * U, tone(cols[k % 4], T), 2);
  rect(x + w - 60 * s * U, y - 50 * s * U, 34 * s * U, 50 * s * U, tone("#e9e2d0", T), 2.5);
}
function warship(x, y, s, T) {
  shape([[x - 120 * s * U, y], [x + 130 * s * U, y], [x + 110 * s * U, y + 22 * s * U], [x - 100 * s * U, y + 22 * s * U]], tone("#6b7480", T), 3);
  shape([[x - 30 * s * U, y], [x, y - 40 * s * U], [x + 30 * s * U, y]], tone("#6b7480", T), 3);
  line(x, y - 40 * s * U, x, y - 70 * s * U, 3);
}
function crane(x, base, s, T) {
  const c = tone("#b5532c", T), h = 420 * s * U;
  rect(x, base - h, 22 * U, h, c, 4); rect(x + 130 * U, base - h, 22 * U, h, c, 4);
  rect(x - 60 * U, base - h - 30 * U, 400 * U, 32 * U, c, 4);
  for (let k = 0; k < 8; k++) line(x - 50 * U + k * 48 * U, base - h - 30 * U, x - 26 * U + k * 48 * U, base - h + 2 * U, 2.4);
  for (let k = 0; k < 6; k++) line(x, base - h + 30 * U + k * 70 * U, x + 152 * U, base - h + 66 * U + k * 70 * U, 2.4);
  line(x + 300 * U, base - h, x + 300 * U, base - h + 140 * U, 2.2);
}
function oilfield(spec, T) {
  sky(T, 0.62);
  glowAt(W / 2, H * 0.68, 700 * U, "#ff8a2a", T === TIMES.night ? 0.5 : 0.2);
  for (const [x, s] of [[W * 0.35, 1.2], [W * 0.6, 1.5], [W * 0.82, 0.9]]) smokeColumn(x, H * 0.4, T);
  for (const [x, w, h] of [[0.15, 60, 330], [0.22, 44, 260], [0.46, 70, 380], [0.52, 50, 300], [0.8, 64, 340]]) {
    const px = W * x, top = H * 0.68 - h * U;
    rect(px, top, w * U, h * U, tone("#5a5d66", T), 4);
    hatch(box(px + w * U * 0.55, top, w * U * 0.45, h * U), 35, 8, 0.35);
    for (let y = top + 40 * U; y < H * 0.68; y += 55 * U) line(px - 8 * U, y, px + w * U + 8 * U, y, 3);
  }
  for (const [x, r] of [[0.32, 80], [0.4, 66], [0.65, 90], [0.73, 70], [0.92, 60]]) {
    const cx = W * x, rr = r * U;
    line(cx - rr * 0.6, H * 0.68 - rr, cx - rr * 0.7, H * 0.68, 5); line(cx + rr * 0.6, H * 0.68 - rr, cx + rr * 0.7, H * 0.68, 5);
    ellipse(cx, H * 0.68 - rr * 1.3, rr, rr, tone("#a8673a", T), 4);
  }
  for (const x of [W * 0.5, W * 0.83]) { ctx.beginPath(); ctx.moveTo(x, H * 0.2); ctx.quadraticCurveTo(x - 20 * U, H * 0.14, x, H * 0.08); ctx.quadraticCurveTo(x + 30 * U, H * 0.14, x, H * 0.2); ctx.fillStyle = "#ffb347"; ctx.fill(); ctx.lineWidth = 3 * U; ctx.stroke(); glowAt(x, H * 0.15, 140 * U, "#ff9a3a", 0.6); }
  ground(H * 0.68, "#8a5332", T);
}
function tent(x, y, s, T, fill = "#f3efe4") {
  shape([[x, y], [x + 70 * s * U, y - 70 * s * U], [x + 200 * s * U, y - 70 * s * U], [x + 270 * s * U, y], [x + 270 * s * U, y + 6 * s * U], [x, y + 6 * s * U]], tone(fill, T), 3.5 * Math.max(s, 0.6));
  shape([[x + 110 * s * U, y], [x + 135 * s * U, y - 52 * s * U], [x + 160 * s * U, y]], tone("#5b4a3a", T), 2.5);
}
function camp(spec, T) {
  sky(T, 0.55);
  for (let k = 0; k < 2; k++) { const pts = [[-20, H + 20]]; for (let x = -20; x <= W + 60; x += 120 * U) pts.push([x, H * (0.46 + k * 0.06) - R() * 90 * U]); pts.push([W + 20, H + 20]); shape(pts, tone(k ? "#bb9568" : "#cfae84", T), 3.5); }
  ground(H * 0.62, "#d9c09a", T);
  for (let k = 0; k < 7; k++) tent(W * (0.03 + k * 0.14), H * 0.66, 0.75, T);
  for (let k = 0; k < 4; k++) tent(W * (-0.02 + k * 0.27), H * 0.78, 1.1, T);
  for (let k = 0; k < 8; k++) { const x = W * 0.12 + (k % 4) * 64 * U, y = H * 0.9 - Math.floor(k / 4) * 52 * U; rect(x, y, 62 * U, 52 * U, tone("#e8dcc0", T), 3); }
  for (let k = 0; k < 6; k++) rect(W * 0.62 + k * 46 * U, H * 0.9, 38 * U, 56 * U, tone("#e1b82f", T), 3);
}
function market(spec, T) {
  sky(T, 0.4);
  street({ ...spec, style: spec.style || "old-arab" }, T);
  const cols = ["#b5532c", "#2f6b8f", "#c9a227", "#7b2d26", "#3f6b3a"];
  for (let k = 0; k < 4; k++) {
    const x = k < 2 ? W * (0.02 + k * 0.13) : W * (0.62 + (k - 2) * 0.17), w = 260 * U, y = H * 0.62;
    shape([[x, y], [x + w, y], [x + w + 20 * U, y + 60 * U], [x - 20 * U, y + 60 * U]], tone(cols[k % 5], T), 3.5);
    for (let q = 1; q < 6; q++) line(x + q * w / 6, y, x + q * (w + 40 * U) / 6 - 20 * U, y + 60 * U, 2, INK, 0.5);
    rect(x, y + 120 * U, w, 110 * U, tone("#8a5a34", T), 3.5);
    for (let q = 0; q < 5; q++) ellipse(x + 30 * U + q * 50 * U, y + 115 * U, 22 * U, 16 * U, tone(["#c9a227", "#b5532c", "#e8dcc0", "#7b2d26", "#d98b2b"][q], T), 2.5);
  }
  for (let k = 0; k < 5; k++) { const x = W * (0.2 + k * 0.15); line(x, 0, x, H * 0.18, 2); ellipse(x, H * 0.21, 16 * U, 24 * U, T.lit ? "#ffd27a" : "#e0b84a", 3); if (T.lit) glowAt(x, H * 0.21, 100 * U, "#ffb45a", 0.5); }
}

/* ------------------------------------------------------------------ rooms */
function room(wallTop, wallColor, floorColor, T, opts = {}) {
  const floorY = H * (opts.floor ?? 0.66);
  ctx.fillStyle = tone(wallColor, T); ctx.fillRect(0, 0, W, floorY);
  hatch(box(0, 0, W, H * 0.08), 30, 10, 0.25);
  if (opts.panel) { rect(-10, floorY - H * 0.2, W + 20, H * 0.2, tone(opts.panel, T), 3.5); for (let x = 60 * U; x < W; x += 180 * U) rect(x, floorY - H * 0.17, 140 * U, H * 0.14, null, 2); }
  shape([[-20, floorY], [W + 20, floorY], [W + 20, H + 20], [-20, H + 20]], tone(floorColor, T), 4);
  const vx = W / 2;
  for (let k = -8; k <= 8; k++) line(vx + k * 120 * U, floorY, vx + k * 420 * U, H, 1.8, INK, 0.28);
  for (let k = 1; k < 6; k++) { const y = lerp(floorY, H, (k / 6) ** 1.5); line(0, y, W, y, 1.6, INK, 0.22); }
  return floorY;
}
function windowView(x, y, w, h, T, style = "old-arab") {
  ctx.save(); path(box(x, y, w, h)); ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, T.sky[0]); g.addColorStop(1, T.sky[2]); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  let bx = x; while (bx < x + w) { const bw = (40 + R() * 50) * U, bh = (60 + R() * 120) * (style === "gulf" ? 1.8 : 1) * U; ctx.fillStyle = tone(PAL[style]?.[0] || "#b9a58a", T); ctx.fillRect(bx, y + h - bh, bw, bh); ctx.strokeStyle = INK; ctx.lineWidth = 2 * U; ctx.strokeRect(bx, y + h - bh, bw, bh); if (T.lit) for (let q = 0; q < 4; q++) { ctx.fillStyle = "#ffd27a"; ctx.fillRect(bx + 6 * U + R() * (bw - 16 * U), y + h - bh + 8 * U + R() * (bh - 20 * U), 7 * U, 9 * U); } bx += bw + 4 * U; }
  ctx.restore();
  rect(x, y, w, h, null, 6); line(x + w / 2, y, x + w / 2, y + h, 5); line(x, y + h / 2, x + w, y + h / 2, 4);
}
function flagStand(x, base, colors, T) {
  line(x, base, x, base - 330 * U, 5);
  ellipse(x, base - 334 * U, 7 * U, 7 * U, "#e0b84a", 2);
  const c = colors || ["#2f6b8f", "#f2ece0", "#3f6b3a"];
  ctx.save(); ctx.beginPath(); ctx.moveTo(x, base - 320 * U); ctx.quadraticCurveTo(x + 70 * U, base - 300 * U, x + 40 * U, base - 200 * U); ctx.lineTo(x, base - 210 * U); ctx.closePath(); ctx.clip();
  c.forEach((col, i) => { ctx.fillStyle = tone(col, T); ctx.fillRect(x, base - 320 * U + i * 40 * U, 90 * U, 40 * U); });
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(x, base - 320 * U); ctx.quadraticCurveTo(x + 70 * U, base - 300 * U, x + 40 * U, base - 200 * U); ctx.lineTo(x, base - 210 * U); ctx.closePath(); ctx.lineWidth = 3 * U; ctx.strokeStyle = INK; ctx.stroke();
}
function bookshelf(x, y, w, h, T) {
  rect(x, y, w, h, tone("#6e4528", T), 4);
  const rows = Math.round(h / (70 * U));
  for (let r = 0; r < rows; r++) {
    const sy = y + (r + 1) * h / rows;
    line(x, sy, x + w, sy, 3);
    let bx = x + 6 * U;
    while (bx < x + w - 12 * U) { const bw = (10 + R() * 14) * U, bh = (h / rows) * (0.6 + R() * 0.3); rect(bx, sy - bh, bw, bh, tone(["#8a3b2e", "#2f6b8f", "#c9a227", "#3f6b3a", "#5b4a3a", "#e8dcc0"][Math.floor(R() * 6)], T), 1.6); bx += bw + 1.5 * U; }
  }
}
function desk(x, y, w, T) {
  rect(x, y, w, 26 * U, tone("#8a5a34", T), 4);
  rect(x + 12 * U, y + 26 * U, 30 * U, 140 * U, tone("#6e4528", T), 3.5); rect(x + w - 42 * U, y + 26 * U, 30 * U, 140 * U, tone("#6e4528", T), 3.5);
  for (let k = 0; k < 3; k++) { ctx.save(); ctx.translate(x + w * 0.3 + k * 50 * U, y - 4 * U); ctx.rotate((R() - 0.5) * 0.3); rect(-30 * U, -6 * U, 60 * U, 8 * U, "#fbf8f0", 1.6); ctx.restore(); }
}
function lampDesk(x, y, T) {
  line(x, y, x - 30 * U, y - 90 * U, 4); line(x - 30 * U, y - 90 * U, x + 20 * U, y - 140 * U, 4);
  shape([[x + 5 * U, y - 150 * U], [x + 50 * U, y - 140 * U], [x + 40 * U, y - 115 * U]], tone("#3f6b3a", T), 3);
  glowAt(x + 40 * U, y - 110 * U, 260 * U, "#ffcf80", 0.55);
}
function chalkboard(x, y, w, h, T, kind = "logic") {
  rect(x - 12 * U, y - 12 * U, w + 24 * U, h + 24 * U, tone("#8a5a34", T), 4);
  rect(x, y, w, h, "#2c3b33", 3);
  ctx.save(); ctx.strokeStyle = "rgba(235,240,230,.85)"; ctx.lineWidth = 3 * U; ctx.lineCap = "round";
  // Diagrams with no words: boxes joined by arrows, a Venn, a balance — "thinking" drawn in chalk.
  const bx = (cx, cy) => { ctx.strokeRect(cx - 40 * U, cy - 24 * U, 80 * U, 48 * U); };
  const arrow = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); const a = Math.atan2(y2 - y1, x2 - x1); ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - Math.cos(a - 0.5) * 14 * U, y2 - Math.sin(a - 0.5) * 14 * U); ctx.moveTo(x2, y2); ctx.lineTo(x2 - Math.cos(a + 0.5) * 14 * U, y2 - Math.sin(a + 0.5) * 14 * U); ctx.stroke(); };
  bx(x + w * 0.18, y + h * 0.3); bx(x + w * 0.18, y + h * 0.72); bx(x + w * 0.45, y + h * 0.5);
  arrow(x + w * 0.18 + 42 * U, y + h * 0.3, x + w * 0.45 - 44 * U, y + h * 0.46); arrow(x + w * 0.18 + 42 * U, y + h * 0.72, x + w * 0.45 - 44 * U, y + h * 0.54);
  if (kind === "logic") { ctx.beginPath(); ctx.arc(x + w * 0.74, y + h * 0.42, h * 0.22, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(x + w * 0.84, y + h * 0.42, h * 0.22, 0, 7); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(x + w * 0.66, y + h * 0.82); ctx.lineTo(x + w * 0.92, y + h * 0.82); ctx.stroke();
  ctx.restore();
}
function office(spec, T) {
  const fy = room(0, "#d8c7a8", "#8a6a4c", T, { panel: "#8a5a34" });
  windowView(W * 0.36, H * 0.12, W * 0.28, H * 0.36, T, spec.style || "old-arab");
  bookshelf(W * 0.04, H * 0.1, W * 0.2, fy - H * 0.1, T);
  flagStand(W * 0.78, fy + 10 * U, spec.flag, T);
  ellipse(W * 0.9, H * 0.2, 40 * U, 40 * U, "#fbf8f0", 4); line(W * 0.9, H * 0.2, W * 0.9, H * 0.2 - 26 * U, 3); line(W * 0.9, H * 0.2, W * 0.9 + 18 * U, H * 0.2 + 6 * U, 3);
  desk(W * 0.3, fy + 60 * U, W * 0.4, T);
}
function warroom(spec, T) {
  const D = { ...T, light: Math.min(T.light, 0.6) };
  const fy = room(0, "#3a4050", "#2a2e38", D, {});
  for (let k = 0; k < 4; k++) {
    const x = W * (0.08 + k * 0.22), y = H * 0.12, w = W * 0.19, h = H * 0.24;
    rect(x, y, w, h, "#0f2a3a", 4);
    ctx.save(); ctx.strokeStyle = "rgba(90,230,200,.8)"; ctx.lineWidth = 2 * U;
    if (k % 2) { for (let r = 1; r < 4; r++) { ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, (h / 2.4) * r / 3, 0, 7); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(x + w / 2, y + h / 2); ctx.lineTo(x + w / 2 + h * 0.4 * Math.cos(k), y + h / 2 - h * 0.4 * Math.sin(k)); ctx.stroke(); }
    else { ctx.beginPath(); for (let q = 0; q <= 12; q++) ctx.lineTo(x + 10 * U + q * (w - 20 * U) / 12, y + h * 0.8 - R() * h * 0.6); ctx.stroke(); }
    ctx.restore();
    glowAt(x + w / 2, y + h / 2, w * 0.8, "#3fd0c0", 0.25);
  }
  shape([[W * 0.22, fy + 40 * U], [W * 0.78, fy + 40 * U], [W * 0.86, fy + 150 * U], [W * 0.14, fy + 150 * U]], "#2e3442", 4);
  shape([[W * 0.28, fy + 50 * U], [W * 0.72, fy + 50 * U], [W * 0.77, fy + 130 * U], [W * 0.23, fy + 130 * U]], "#d8c49a", 3);
  for (let k = 0; k < 6; k++) { const x = W * (0.32 + R() * 0.36), y = fy + (60 + R() * 60) * U; ctx.fillStyle = ["#c1121f", "#2f6b8f"][k % 2]; ctx.beginPath(); ctx.arc(x, y, 6 * U, 0, 7); ctx.fill(); }
  glowAt(W / 2, fy + 90 * U, W * 0.3, "#ffd98f", 0.35);
  for (let k = 0; k < 3; k++) { const x = W * (0.3 + k * 0.2); line(x, 0, x, H * 0.06, 2); shape([[x - 40 * U, H * 0.06], [x + 40 * U, H * 0.06], [x + 26 * U, H * 0.09], [x - 26 * U, H * 0.09]], "#2e3442", 2.5); }
}
function hall(spec, T) {
  const fy = room(0, "#e4d9c2", "#7b2d26", T, {});
  // Tiered rows of seats in a curve, a podium, a round emblem and flags.
  ellipse(W / 2, H * 0.2, 90 * U, 90 * U, tone("#2f6b8f", T), 5);
  ctx.save(); ctx.strokeStyle = "rgba(240,236,224,.9)"; ctx.lineWidth = 3 * U; ctx.beginPath(); ctx.arc(W / 2, H * 0.2, 60 * U, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(W / 2 - 60 * U, H * 0.2); ctx.lineTo(W / 2 + 60 * U, H * 0.2); ctx.moveTo(W / 2, H * 0.2 - 60 * U); ctx.lineTo(W / 2, H * 0.2 + 60 * U); ctx.stroke(); ctx.restore();
  for (let k = 0; k < 6; k++) flagStand(W * (0.08 + k * 0.035), fy - 40 * U, [["#2f6b8f", "#f2ece0"], ["#3f6b3a", "#f2ece0", "#c1121f"], ["#c9a227", "#2c2c2c"], ["#c1121f", "#f2ece0"], ["#3f6b3a", "#f2ece0"], ["#2f6b8f", "#c9a227"]][k], T);
  for (let r = 0; r < 4; r++) {
    const y = fy + (40 + r * 70) * U, n = 10 + r * 2, span = W * (0.6 + r * 0.12);
    for (let k = 0; k < n; k++) { const x = W / 2 - span / 2 + (k + 0.5) * span / n, yy = y + Math.abs(k - n / 2) ** 2 * -1.2 * U; rect(x - 30 * U, yy, 60 * U, 44 * U, tone("#8a3b2e", T), 2.5); }
  }
  rect(W * 0.44, fy - 80 * U, W * 0.12, 120 * U, tone("#6e4528", T), 4);
}
function courtroom(spec, T) {
  const fy = room(0, "#c9b28c", "#6e4528", T, { panel: "#6e4528" });
  rect(W * 0.2, H * 0.3, W * 0.6, fy - H * 0.3 + 30 * U, tone("#5d3b23", T), 5);
  hatch(box(W * 0.2, H * 0.3, W * 0.6, fy - H * 0.3), 30, 9, 0.3);
  rect(W * 0.18, H * 0.28, W * 0.64, 26 * U, tone("#8a5a34", T), 4);
  scaleEmblem(W / 2, H * 0.14, 1, T);
  for (let k = 0; k < 3; k++) rect(W * (0.32 + k * 0.13), H * 0.34, W * 0.08, 90 * U, tone("#3b2a1e", T), 3);
  for (let r = 0; r < 2; r++) rect(r ? W * 0.62 : W * 0.06, fy + 80 * U, W * 0.32, 70 * U, tone("#8a5a34", T), 4);
  rect(W * 0.04, fy - 60 * U, W * 0.12, 120 * U, tone("#6e4528", T), 4);
}
function scaleEmblem(x, y, s, T) {
  line(x, y - 60 * s * U, x, y + 60 * s * U, 6);
  line(x - 90 * s * U, y - 40 * s * U, x + 90 * s * U, y - 40 * s * U, 6);
  for (const side of [-1, 1]) {
    const px = x + side * 90 * s * U;
    line(px, y - 40 * s * U, px - 30 * s * U, y + 20 * s * U, 2); line(px, y - 40 * s * U, px + 30 * s * U, y + 20 * s * U, 2);
    ctx.beginPath(); ctx.ellipse(px, y + 20 * s * U, 36 * s * U, 12 * s * U, 0, 0, Math.PI); ctx.closePath(); ctx.fillStyle = tone("#e0b84a", T); ctx.fill(); ctx.lineWidth = 3 * U; ctx.strokeStyle = INK; ctx.stroke();
  }
  ellipse(x, y - 64 * s * U, 10 * s * U, 10 * s * U, tone("#e0b84a", T), 3);
  rect(x - 50 * s * U, y + 60 * s * U, 100 * s * U, 16 * s * U, tone("#e0b84a", T), 3);
}
function study(spec, T) {
  const fy = room(0, "#b98f5e", "#7a5232", T, {});
  bookshelf(W * 0.02, H * 0.06, W * 0.22, fy - H * 0.06, T);
  bookshelf(W * 0.76, H * 0.06, W * 0.22, fy - H * 0.06, T);
  chalkboard(W * 0.32, H * 0.1, W * 0.36, H * 0.34, T);
  // A globe on a stand and a desk lamp: the thinker's room.
  ellipse(W * 0.7, fy - 20 * U, 46 * U, 46 * U, tone("#4c8fa8", T), 4);
  ctx.save(); ctx.beginPath(); ctx.arc(W * 0.7, fy - 20 * U, 46 * U, 0, 7); ctx.clip(); for (let k = 0; k < 4; k++) shape([[W * 0.7 - 40 * U + k * 22 * U, fy - 50 * U + R() * 20 * U], [W * 0.7 - 20 * U + k * 22 * U, fy - 40 * U], [W * 0.7 - 30 * U + k * 22 * U, fy - 10 * U]], tone("#8fae6a", T), 1.5); ctx.restore();
  line(W * 0.7, fy + 26 * U, W * 0.7, fy + 90 * U, 5);
  desk(W * 0.3, fy + 70 * U, W * 0.36, T);
  lampDesk(W * 0.34, fy + 70 * U, T);
}
/** A big empty blackboard filling the frame — the narrator writes dates, names and equations on it in chalk. */
function classroom(spec, T) {
  const fy = room(0, "#c9b896", "#7a5232", T, { panel: "#6e4528" });
  const x = W * 0.06, y = H * 0.07, w = W * 0.88, h = fy - H * 0.07 + 40 * U;
  rect(x - 22 * U, y - 22 * U, w + 44 * U, h + 44 * U, tone("#7a4b2a", T), 5);
  hatch(box(x - 22 * U, y - 22 * U, w + 44 * U, h + 44 * U), 60, 6, 0.18);
  rect(x, y, w, h, "#24332b", 3);
  // Old lessons wiped with a cloth: faint swirls of dust that make the slate feel used.
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (let k = 0; k < 9; k++) {
    const cx = x + R() * w, cy = y + R() * h, rw = (120 + R() * 260) * U;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rw);
    g.addColorStop(0, "rgba(220,228,215,.09)"); g.addColorStop(1, "rgba(220,228,215,0)");
    ctx.fillStyle = g; ctx.fillRect(cx - rw, cy - rw, rw * 2, rw * 2);
  }
  ctx.strokeStyle = "rgba(225,232,220,.07)"; ctx.lineWidth = 30 * U; ctx.lineCap = "round";
  for (let k = 0; k < 5; k++) { const yy = y + R() * h; ctx.beginPath(); ctx.moveTo(x + R() * w * 0.3, yy); ctx.bezierCurveTo(x + w * 0.4, yy - 60 * U, x + w * 0.6, yy + 60 * U, x + w * (0.7 + R() * 0.3), yy + (R() - 0.5) * 80 * U); ctx.stroke(); }
  ctx.restore();
  // The chalk tray with sticks and a felt eraser.
  rect(x - 10 * U, y + h, w + 20 * U, 26 * U, tone("#8a5a34", T), 4);
  for (let k = 0; k < 3; k++) rect(x + w * (0.2 + k * 0.05), y + h - 9 * U, 46 * U, 10 * U, ["#f4f1e8", "#f2e6a0", "#f4f1e8"][k], 1.5);
  rect(x + w * 0.72, y + h - 26 * U, 120 * U, 30 * U, tone("#6e4528", T), 3); rect(x + w * 0.72, y + h - 8 * U, 120 * U, 12 * U, "#8f8a80", 2);
}
function lab(spec, T) {
  const fy = room(0, "#cfd6cf", "#8a8f86", T, {});
  chalkboard(W * 0.18, H * 0.08, W * 0.64, H * 0.36, T, "logic");
  shape([[W * 0.12, fy + 50 * U], [W * 0.88, fy + 50 * U], [W * 0.9, fy + 80 * U], [W * 0.1, fy + 80 * U]], tone("#5d6b74", T), 4);
  scaleEmblem(W * 0.5, fy - 40 * U, 0.8, T);
  // A magnifier and glass beakers on the table.
  ellipse(W * 0.25, fy + 20 * U, 34 * U, 34 * U, "rgba(200,230,240,.5)", 5); line(W * 0.25 + 24 * U, fy + 44 * U, W * 0.25 + 70 * U, fy + 80 * U, 8, "#5b3a22");
  for (let k = 0; k < 3; k++) { const x = W * (0.68 + k * 0.06), h = (60 + k * 20) * U; shape([[x - 18 * U, fy + 50 * U], [x - 14 * U, fy + 50 * U - h], [x + 14 * U, fy + 50 * U - h], [x + 18 * U, fy + 50 * U]], "rgba(220,240,245,.6)", 3); rect(x - 16 * U, fy + 50 * U - h * 0.4, 32 * U, h * 0.4, ["rgba(90,200,140,.7)", "rgba(230,120,80,.7)", "rgba(90,140,230,.7)"][k], 0); }
}

/* ------------------------------------------------------------------ symbols */
function chess(spec, T) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#2a2238"); g.addColorStop(1, "#5a3a3a"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const hz = H * 0.42, n = 8;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const y0 = lerp(hz, H * 1.05, (r / n) ** 1.3), y1 = lerp(hz, H * 1.05, ((r + 1) / n) ** 1.3);
    const w0 = lerp(W * 0.4, W * 1.6, (r / n) ** 1.3), w1 = lerp(W * 0.4, W * 1.6, ((r + 1) / n) ** 1.3);
    const x00 = W / 2 - w0 / 2 + c * w0 / n, x01 = x00 + w0 / n, x10 = W / 2 - w1 / 2 + c * w1 / n, x11 = x10 + w1 / n;
    path([[x00, y0], [x01, y0], [x11, y1], [x10, y1]]); ctx.fillStyle = (r + c) % 2 ? "#e9dcc0" : "#5d3b23"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2 * U; ctx.stroke();
  }
  const piece = (x, y, s, dark, kind) => {
    const c = dark ? "#2b2b2b" : "#f3eee0";
    ellipse(x, y, 40 * s * U, 12 * s * U, c, 3.5);
    shape([[x - 30 * s * U, y], [x - 16 * s * U, y - 90 * s * U], [x + 16 * s * U, y - 90 * s * U], [x + 30 * s * U, y]], c, 3.5);
    if (kind === "king") { rect(x - 22 * s * U, y - 110 * s * U, 44 * s * U, 20 * s * U, c, 3); line(x, y - 110 * s * U, x, y - 150 * s * U, 5, INK); line(x - 14 * s * U, y - 136 * s * U, x + 14 * s * U, y - 136 * s * U, 5, INK); }
    else if (kind === "pawn") ellipse(x, y - 104 * s * U, 22 * s * U, 22 * s * U, c, 3.5);
    else { shape([[x - 24 * s * U, y - 90 * s * U], [x - 28 * s * U, y - 130 * s * U], [x - 10 * s * U, y - 120 * s * U], [x, y - 140 * s * U], [x + 10 * s * U, y - 120 * s * U], [x + 28 * s * U, y - 130 * s * U], [x + 24 * s * U, y - 90 * s * U]], c, 3.5); }
  };
  piece(W * 0.3, H * 0.58, 0.9, true, "king"); piece(W * 0.42, H * 0.54, 0.7, true, "pawn"); piece(W * 0.62, H * 0.56, 0.8, false, "queen"); piece(W * 0.74, H * 0.6, 1, false, "king"); piece(W * 0.53, H * 0.66, 0.9, false, "pawn");
  glowAt(W / 2, H * 0.3, W * 0.4, "#ffcf80", 0.3);
}
function scales(spec, T) {
  const fy = room(0, "#2f2a35", "#4a3b32", { ...T, light: 0.7 }, {});
  glowAt(W / 2, H * 0.3, W * 0.35, "#ffd98f", 0.5);
  rect(W * 0.44, fy - 20 * U, W * 0.12, 140 * U, "#8a7a66", 4);
  scaleEmblem(W / 2, H * 0.34, 2.6, T);
}
function crossroads(spec, T) {
  sky(T, 0.5);
  ground(H * 0.5, "#c9a87a", T, false);
  shape([[W * 0.42, H], [W * 0.49, H * 0.62], [W * 0.51, H * 0.62], [W * 0.58, H]], tone("#8d8172", T), 3.5);
  shape([[W * 0.49, H * 0.62], [W * 0.2, H * 0.5], [W * 0.24, H * 0.5], [W * 0.505, H * 0.6]], tone("#8d8172", T), 3);
  shape([[W * 0.51, H * 0.62], [W * 0.8, H * 0.5], [W * 0.76, H * 0.5], [W * 0.495, H * 0.6]], tone("#8d8172", T), 3);
  line(W * 0.5, H * 0.66, W * 0.5, H * 0.38, 7, "#6b4a2a");
  shape([[W * 0.5, H * 0.42], [W * 0.38, H * 0.42], [W * 0.35, H * 0.45], [W * 0.38, H * 0.48], [W * 0.5, H * 0.48]], tone("#e9d6ad", T), 3.5);
  shape([[W * 0.5, H * 0.5], [W * 0.62, H * 0.5], [W * 0.65, H * 0.53], [W * 0.62, H * 0.56], [W * 0.5, H * 0.56]], tone("#e9d6ad", T), 3.5);
}

/* ------------------------------------------------------------------ the map (the politics style, inked) */
const REGIONS = {
  "middle-east": [24, 10, 64, 42], mena: [-18, 8, 64, 43], gulf: [43, 21, 60, 31.5], levant: [32.5, 28.5, 40.5, 37.8],
  yemen: [41, 11.5, 54.5, 19.5], "red-sea": [31, 11, 46, 30.5], iran: [42, 24, 64, 40.5], arabia: [33, 11, 60, 33],
  "north-africa": [-18, 15, 37, 38], europe: [-12, 34, 42, 71], world: [-170, -58, 190, 84], "hormuz": [52, 24, 60, 28.5],
};
export const MAP_REGIONS = Object.keys(REGIONS);
/** The map's projection on a w×h picture: Mercator fitted to the region with a margin. [lon, lat] → [x, y]. */
export function mapProjection(spec, w, h) {
  const [lo0, la0, lo1, la1] = Array.isArray(spec.bbox) && spec.bbox.length === 4 ? spec.bbox : REGIONS[spec.region] || REGIONS["middle-east"];
  const merc = la => Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360));
  const mx0 = lo0, mx1 = lo1, my0 = merc(la0), my1 = merc(la1);
  const sx = (w * 0.86) / (mx1 - mx0), sy = (h * 0.8) / (((my1 - my0) * 180) / Math.PI);
  const s = Math.min(sx, sy), cx = w / 2, cy = h * 0.5, mlo = (mx0 + mx1) / 2, mla = (my0 + my1) / 2;
  return ([lo, la]) => [cx + (lo - mlo) * s, cy - ((merc(Math.max(-85, Math.min(85, la))) - mla) * 180) / Math.PI * s];
}
/** Centre of a ring (area-weighted), and whether a point lies inside it. */
function ringCentroid(pts) {
  let a = 0, x = 0, y = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    a += f; x += (pts[j][0] + pts[i][0]) * f; y += (pts[j][1] + pts[i][1]) * f;
  }
  return Math.abs(a) < 1e-6 ? null : { x: x / (3 * a), y: y / (3 * a), area: Math.abs(a / 2) };
}
function insideRing(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > y) !== (pts[j][1] > y) && x < ((pts[j][0] - pts[i][0]) * (y - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c;
  return c;
}
function map(spec, T, geo) {
  const P = mapProjection(spec, W, H);
  // Where the story's cities will be pinned: country names keep clear of them.
  const cityPts = (spec.cities || []).filter(c => c.lat != null).map(c => P([c.lon, c.lat]));
  ctx.fillStyle = "#e9dcc0"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#a9c7c0"; ctx.fillRect(W * 0.03, H * 0.04, W * 0.94, H * 0.92);
  for (let i = 0; i < 120; i++) { const x = W * 0.03 + R() * W * 0.94, y = H * 0.04 + R() * H * 0.92; ctx.strokeStyle = "rgba(40,90,100,.25)"; ctx.lineWidth = 1.4 * U; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 12 * U, y - 4 * U, x + 24 * U, y); ctx.stroke(); }
  ctx.save(); path(box(W * 0.03, H * 0.04, W * 0.94, H * 0.92)); ctx.clip();
  const hi = new Map((spec.highlight || []).map(h => [String(h.id).padStart(3, "0"), h]));
  const drawn = [];
  for (const f of geo.countries) {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [];
    let any = false, sxm = 0, sym = 0, n = 0, area = 0;
    ctx.beginPath();
    for (const poly of polys) for (const ring of poly) {
      let inside = false;
      ring.forEach((pt, i) => { const [x, y] = P(pt); if (x > -W && x < 2 * W && y > -H && y < 2 * H) inside = true; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.closePath();
      if (inside) any = true;
    }
    if (!any) continue;
    const h = hi.get(String(f.id).padStart(3, "0"));
    ctx.fillStyle = h ? h.color || "#c1121f" : "#efe3c6";
    ctx.fill("evenodd");
    ctx.strokeStyle = INK; ctx.lineWidth = (h ? 3.2 : 2) * U; ctx.lineJoin = "round"; ctx.stroke();
    if (h) { ctx.save(); ctx.clip("evenodd"); hatch(box(0, 0, W, H), 35, 10, 0.22); ctx.restore(); }
    // Label point: the centre of the country's biggest body, inside its own border and on the paper (the middle of a
    // bounding box can fall in a neighbour: a curved coast, a long thin country).
    for (const poly of polys) {
      const pts = poly[0].map(P), c = ringCentroid(pts);
      if (!c || c.area <= area) continue;
      let x = c.x, y = c.y;
      const nearCity = (px, py) => cityPts.some(([cx2, cy2]) => Math.hypot(px - cx2, py - cy2) < 150 * U);
      if (!insideRing(pts, x, y) || x < W * 0.08 || x > W * 0.92 || y < H * 0.1 || y > H * 0.9 || nearCity(x, y)) {
        // Search the ring's own inside, nearest the paper's middle.
        let best = null;
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const x0 = Math.max(W * 0.08, Math.min(...xs)), x1 = Math.min(W * 0.92, Math.max(...xs)), y0 = Math.max(H * 0.1, Math.min(...ys)), y1 = Math.min(H * 0.9, Math.max(...ys));
        for (let gx = 0; gx <= 12; gx++) for (let gy = 0; gy <= 12; gy++) {
          const px = lerp(x0, x1, gx / 12), py = lerp(y0, y1, gy / 12);
          if (!insideRing(pts, px, py)) continue;
          const d = Math.hypot(px - c.x, py - c.y) + (nearCity(px, py) ? W : 0);
          if (!best || d < best.d) best = { x: px, y: py, d };
        }
        if (!best) continue;
        x = best.x; y = best.y;
      }
      // A small country whose every inside point is next to a pinned city keeps no name: the city's name says it.
      if (nearCity(x, y)) continue;
      area = c.area; sxm = x; sym = y; n = 1;
    }
    if (n) drawn.push({ id: String(f.id).padStart(3, "0"), x: sxm, y: sym, area, hl: !!h });
  }
  ctx.restore();
  // Names in hand lettering: highlighted countries always, others when big enough.
  if (spec.labels !== false && geo.names) {
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.direction = "rtl";
    for (const d of drawn.sort((a, b) => b.area - a.area)) {
      const name = geo.names[d.id];
      if (!name || d.x < W * 0.06 || d.x > W * 0.94 || d.y < H * 0.08 || d.y > H * 0.92) continue;
      if (!d.hl && d.area < W * H * 0.006) continue;
      const fs = (d.hl ? 46 : 32) * U;
      ctx.font = `700 ${fs}px "Marhey", Cairo, sans-serif`;
      ctx.lineWidth = 7 * U; ctx.strokeStyle = "rgba(245,236,214,.95)"; ctx.strokeText(name, d.x, d.y);
      ctx.fillStyle = d.hl ? "#1c1915" : "#4a3d2e"; ctx.fillText(name, d.x, d.y);
    }
  }
  // Paper frame, compass, burnt edges.
  ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 6 * U; ctx.strokeRect(W * 0.03, H * 0.04, W * 0.94, H * 0.92); ctx.lineWidth = 2 * U; ctx.strokeRect(W * 0.04, H * 0.055, W * 0.92, H * 0.89); ctx.restore();
  const cxp = W * 0.9, cyp = H * 0.16;
  ellipse(cxp, cyp, 46 * U, 46 * U, "rgba(245,236,214,.9)", 3);
  shape([[cxp, cyp - 44 * U], [cxp + 10 * U, cyp], [cxp, cyp + 44 * U], [cxp - 10 * U, cyp]], "#c1121f", 2.5);
  const e = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.7);
  e.addColorStop(0, "rgba(120,80,30,0)"); e.addColorStop(1, "rgba(120,80,30,.35)");
  ctx.fillStyle = e; ctx.fillRect(0, 0, W, H);
}

/* ------------------------------------------------------------------ custom places: drawing code written for one picture */
/**
 * The pen handed to custom drawing code (written by the studio's painter from a description). The code draws on a
 * 1920×1080 page, back to front, with the same ink, hatching, palettes and pieces as every built-in place.
 */
function kit(T) {
  return {
    W: 1920, H: 1080, R: () => R(), ctx, T, INK, time: T === TIMES.night ? "night" : T === TIMES.dusk ? "dusk" : T === TIMES.dawn ? "dawn" : "day",
    tone: c => tone(c, T), mix, lerp, clamp,
    sky: (horizon = 0.62) => sky(T, horizon), ground: (y, color = "#c9a87a", lines = true) => ground(y, color, T, lines),
    shape: (pts, fill, sw = 4) => shape(pts, fill, sw), rect: (x, y, w, h, fill, sw = 4) => rect(x, y, w, h, fill, sw), box,
    line: (x1, y1, x2, y2, sw = 3, color = INK, alpha = 1) => line(x1, y1, x2, y2, sw, color, alpha),
    ellipse: (x, y, rx, ry, fill, sw = 4) => ellipse(x, y, rx, ry, fill, sw),
    hatch: (pts, angle = 35, gap = 9, alpha = 0.32) => hatch(pts, angle, gap, alpha), glow: (x, y, r, color = "#ffcf80", alpha = 0.5) => glowAt(x, y, r, color, alpha),
    cloud: (x, y, s = 1) => cloud(x, y, s, T), smoke: (x, y) => smokeColumn(x, y, T), rubble: () => rubble(T),
    building: (style, x, base, w, h) => building(style, x, base, w, h, T), dome: (cx, base, r, color = "#2aa6a0", minarets = true) => dome(cx, base, r, color, T, minarets),
    palm: (x, base, s = 1) => palm(x, base, s, T), lamp: (x, base, h = 160) => lamp(x, base, h, T), tent: (x, y, s = 1, fill) => tent(x, y, s, T, fill),
    ship: (x, y, s = 1) => ship(x, y, s, T), warship: (x, y, s = 1) => warship(x, y, s, T), crane: (x, base, s = 1) => crane(x, base, s, T), pumpjack: (x, base, s = 1) => pumpjack(x, base, s, T),
    room: (wall = "#d8c7a8", floor = "#8a6a4c", opts = {}) => room(0, wall, floor, T, opts), windowView: (x, y, w, h, style) => windowView(x, y, w, h, T, style),
    flag: (x, base, colors) => flagStand(x, base, colors, T), bookshelf: (x, y, w, h) => bookshelf(x, y, w, h, T), desk: (x, y, w) => desk(x, y, w, T),
    deskLamp: (x, y) => lampDesk(x, y, T), chalkboard: (x, y, w, h) => chalkboard(x, y, w, h, T), scales: (x, y, s = 1) => scaleEmblem(x, y, s, T),
  };
}
function custom(spec, T) {
  const saved = { W, H, U };
  ctx.save();
  // Places are painted on a 1920×1080 page; a vertical reel shows its centre, never a squeezed copy.
  const k = Math.max(W / 1920, H / 1080);
  ctx.translate((W - 1920 * k) / 2, (H - 1080 * k) / 2);
  ctx.scale(k, k);
  W = 1920; H = 1080; U = 1;
  try {
    // eslint-disable-next-line no-new-func
    new Function("k", String(spec.code || ""))(kit(T));
  } catch (e) {
    ctx.restore(); ({ W, H, U } = saved); ctx.save();
    lastError = e instanceof Error ? e.message : String(e);
    study(spec, T);
  }
  ctx.restore();
  ({ W, H, U } = saved);
}
let lastError = null;
/** The error of the last custom drawing that failed (null when it drew). */
export const lastPaintError = () => lastError;

/* ------------------------------------------------------------------ entry */
export const BACKDROP_KINDS = ["city", "street", "desert", "mountains", "sea", "port", "oilfield", "camp", "market", "office", "warroom", "hall", "courtroom", "study", "lab", "classroom", "chess", "scales", "crossroads", "map", "custom"];
/**
 * Paints one backdrop into a new canvas of w×h. `geo` carries the world's countries and their names for maps.
 */
export function paintBackdrop(spec, w, h, geo = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w); canvas.height = Math.round(h);
  ctx = canvas.getContext("2d");
  W = canvas.width; H = canvas.height; U = Math.min(W, H) / 1080;
  R = rng(spec.seed ?? hashOf(JSON.stringify(spec)));
  const T = timeOf(spec);
  const kinds = { city, street, desert, mountains, sea: s => sea(s, T, false), port: s => sea(s, T, true), oilfield, camp, market, office, warroom, hall, courtroom, study, lab, classroom, chess, scales, crossroads, custom };
  lastError = null;
  if (spec.kind === "map") map(spec, T, geo);
  else (kinds[spec.kind] || city)(spec, T);
  finish(spec.kind === "map" ? TIMES.day : T);
  return canvas;
}
