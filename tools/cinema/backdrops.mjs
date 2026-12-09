/**
 * The studio's own drawn backgrounds for illustrated scenes: inked comic-style places built in code (SVG), seeded so
 * the same name always draws the same picture. No generated assets, no credits.
 *   node tools/cinema/backdrops.mjs <out-folder> [name…]   → <out-folder>/<name>.svg
 * Render to JPG with scripts/render-backdrops.ts (or load the SVG directly as a scene background).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1920, H = 1080, INK = "#1c1915";
function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const f = n => n.toFixed(1);
const ink = (w = 4) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
/** A wobbly hand-inked polygon. */
function poly(pts, fill, r, w = 4, extra = "") {
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${f(x + (r() - 0.5) * 2)} ${f(y + (r() - 0.5) * 2)}`).join(" ") + " Z";
  return `<path d="${d}" fill="${fill}" ${ink(w)} ${extra}/>`;
}
function rect(x, y, w, h, fill, r, sw = 4, extra = "") { return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, r, sw, extra); }
const hatch = (x, y, w, h, extra = "") => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="url(#hatch)" ${extra}/>`;
function defs(extra = "") {
  return `<defs>
<pattern id="hatch" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="14" stroke="${INK}" stroke-width="2" opacity=".35"/></pattern>
<pattern id="hatch2" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)"><line x1="0" y1="0" x2="0" y2="9" stroke="${INK}" stroke-width="1.6" opacity=".3"/></pattern>
<filter id="paper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .38  0 0 0 0 .28  0 0 0 .5 0"/></filter>
<radialGradient id="vig" cx="50%" cy="48%" r="75%"><stop offset="60%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".35"/></radialGradient>
${extra}</defs>`;
}
const finish = () => `<rect width="${W}" height="${H}" filter="url(#paper)" opacity=".35" style="mix-blend-mode:multiply"/><rect width="${W}" height="${H}" fill="url(#vig)"/>`;
const svg = (body, extraDefs = "") => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs(extraDefs)}${body}${finish()}</svg>`;
function sky(id, stops) { return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`; }
function mountains(r, y0, amp, fill, n = 9, sw = 3.5) {
  const pts = [[0, H]];
  for (let i = 0; i <= n; i++) pts.push([(W * i) / n + (r() - 0.5) * 80, y0 - r() * amp]);
  pts.push([W, H]);
  return poly(pts, fill, r, sw);
}
function cloud(x, y, s, fill, r) {
  let d = "";
  for (let i = 0; i < 5; i++) d += `<ellipse cx="${f(x + (i - 2) * 46 * s)}" cy="${f(y - Math.sin((i / 4) * Math.PI) * 26 * s)}" rx="${f((52 + r() * 20) * s)}" ry="${f((30 + r() * 10) * s)}" fill="${fill}"/>`;
  return `<g opacity=".85">${d}</g>`;
}

/* ------------------------------------------------------------------ the places */
const SCENES = {
  port(r) {
    let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
    b += cloud(420, 170, 1.4, "#f6e7cb", r) + cloud(1350, 120, 1.1, "#f6e7cb", r);
    b += `<circle cx="1520" cy="250" r="70" fill="#fff3d6" opacity=".8"/>`;
    // Sea.
    b += `<rect x="0" y="520" width="${W}" height="200" fill="#6f9a98"/>`;
    for (let i = 0; i < 40; i++) { const x = r() * W, y = 535 + r() * 170; b += `<path d="M${f(x)} ${f(y)} q 18 -8 36 0" fill="none" stroke="#e8efe6" stroke-width="2.5" opacity=".6"/>`; }
    // Ships waiting offshore, a warship on the horizon.
    for (const [x, s] of [[260, 0.8], [700, 1], [1150, 0.7], [1600, 0.9]]) {
      const y = 535, w = 260 * s, h = 34 * s;
      b += poly([[x, y], [x + w, y], [x + w - 24 * s, y + h], [x + 20 * s, y + h]], "#3f4a55", r, 3);
      const cols = ["#b5532c", "#2f6b8f", "#c9a227", "#5d6b3f", "#8a3b2e"];
      for (let k = 0; k < 6; k++) b += rect(x + 30 * s + k * 30 * s, y - 22 * s, 28 * s, 22 * s, cols[(k + Math.floor(x)) % cols.length], r, 2);
      b += rect(x + w - 60 * s, y - 50 * s, 34 * s, 50 * s, "#e9e2d0", r, 2.5);
    }
    b += poly([[1780, 522], [1900, 522], [1890, 534], [1790, 534]], "#6b7480", r, 2.5) + poly([[1820, 522], [1850, 505], [1862, 522]], "#6b7480", r, 2.5);
    // Quay.
    b += poly([[0, 700], [W, 680], [W, H], [0, H]], "#b9a68a", r, 4);
    b += hatch(0, 880, W, 200, `opacity=".7"`);
    for (let x = 0; x < W; x += 160) b += `<line x1="${x}" y1="${700 - (x / W) * 20}" x2="${x - 120}" y2="${H}" ${ink(2)} opacity=".35"/>`;
    // Cranes.
    for (const [x, s] of [[250, 1], [1400, 1.15]]) {
      const c = "#b5532c";
      b += rect(x, 300 / s + 120, 24 * s, 590 - 300 / s, c, r, 4) + rect(x + 140 * s, 300 / s + 120, 24 * s, 590 - 300 / s, c, r, 4);
      b += rect(x - 60 * s, 300 / s + 90, 420 * s, 34 * s, c, r, 4);
      for (let k = 0; k < 8; k++) b += `<line x1="${f(x - 50 * s + k * 50 * s)}" y1="${f(300 / s + 90)}" x2="${f(x - 25 * s + k * 50 * s)}" y2="${f(300 / s + 124)}" ${ink(2.5)}/>`;
      b += rect(x + 40 * s, 300 / s + 124, 80 * s, 60 * s, "#d8cbb0", r, 3);
      b += `<line x1="${f(x + 300 * s)}" y1="${f(300 / s + 124)}" x2="${f(x + 300 * s)}" y2="${f(300 / s + 260)}" ${ink(2.5)}/>`;
      for (let k = 0; k < 6; k++) b += `<line x1="${x}" y1="${f(300 / s + 150 + k * 80)}" x2="${f(x + 164 * s)}" y2="${f(300 / s + 190 + k * 80)}" ${ink(2.5)}/>`;
    }
    // Container stacks.
    const cc = ["#b5532c", "#2f6b8f", "#c9a227", "#5d6b3f", "#8a3b2e", "#4c6e6a"];
    for (const [x0, rows] of [[620, 3], [980, 2], [1700, 3]]) {
      for (let row = 0; row < rows; row++) for (let k = 0; k < 2; k++) {
        const x = x0 + k * 150 + (row % 2) * 20, y = 760 - row * 62;
        b += rect(x, y, 150, 62, cc[Math.floor(r() * cc.length)], r, 3.5);
        for (let q = 1; q < 8; q++) b += `<line x1="${x + q * 18.7}" y1="${y + 6}" x2="${x + q * 18.7}" y2="${y + 56}" stroke="${INK}" stroke-width="1.5" opacity=".45"/>`;
      }
    }
    // A closed iron gate.
    b += rect(80, 760, 18, 170, "#3a3a3a", r, 3) + rect(420, 760, 18, 170, "#3a3a3a", r, 3);
    for (let x = 110; x < 420; x += 26) b += `<line x1="${x}" y1="780" x2="${x}" y2="930" ${ink(5)}/>`;
    b += `<line x1="98" y1="800" x2="420" y2="800" ${ink(6)}/><line x1="98" y1="900" x2="420" y2="900" ${ink(6)}/>`;
    b += `<circle cx="259" cy="850" r="16" fill="#8a7a5a" ${ink(3)}/>`;
    for (const x of [560, 900, 1250, 1600]) b += `<ellipse cx="${x}" cy="960" rx="22" ry="10" fill="#2b2b2b" ${ink(3)}/><rect x="${x - 16}" y="930" width="32" height="30" fill="#2b2b2b" ${ink(3)}/>`;
    return svg(b, sky("sky", [[0, "#e8c99a"], [0.6, "#f2dfbd"], [1, "#f6e9cf"]]));
  },

  oil(r) {
    let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
    for (let i = 0; i < 90; i++) b += `<circle cx="${f(r() * W)}" cy="${f(r() * 420)}" r="${f(1 + r() * 2)}" fill="#f4ecd8" opacity="${f(0.3 + r() * 0.6)}"/>`;
    b += `<ellipse cx="960" cy="700" rx="900" ry="260" fill="url(#fire)"/>`;
    // Smoke plumes.
    for (const [x, s] of [[700, 1.2], [1180, 1.5], [1500, 0.9]]) {
      for (let k = 0; k < 9; k++) b += `<ellipse cx="${f(x + k * 40 * s + (r() - 0.5) * 60)}" cy="${f(520 - k * 55 * s)}" rx="${f((70 + k * 14) * s)}" ry="${f((45 + k * 8) * s)}" fill="#201a1c" opacity="${f(0.55 - k * 0.04)}"/>`;
    }
    // Plant: columns, tanks, pipes.
    const steel = "#5a5d66", lit = "#a8673a";
    for (const [x, w, h] of [[300, 60, 330], [400, 44, 260], [900, 70, 380], [1010, 50, 300], [1560, 64, 340]]) {
      b += rect(x, 700 - h, w, h, steel, r, 4) + hatch(x + w * 0.55, 700 - h, w * 0.45, h);
      for (let y = 700 - h + 40; y < 700; y += 55) b += `<line x1="${x - 8}" y1="${y}" x2="${x + w + 8}" y2="${y}" ${ink(3)}/>`;
      b += `<line x1="${x + w * 0.3}" y1="${700 - h}" x2="${x + w * 0.3}" y2="${700 - h - 40}" ${ink(4)}/>`;
    }
    for (const [x, rr] of [[600, 80], [760, 66], [1250, 90], [1420, 70], [1760, 60]]) {
      b += `<line x1="${x - rr * 0.6}" y1="${700 - rr}" x2="${x - rr * 0.7}" y2="700" ${ink(5)}/><line x1="${x + rr * 0.6}" y1="${700 - rr}" x2="${x + rr * 0.7}" y2="700" ${ink(5)}/>`;
      b += `<circle cx="${x}" cy="${700 - rr * 1.3}" r="${rr}" fill="${lit}" ${ink(4)}/><path d="M${x - rr * 0.2} ${700 - rr * 2.2} a ${rr} ${rr} 0 0 1 ${rr * 0.9} ${rr * 1.2}" fill="none" stroke="#f2c38a" stroke-width="6" opacity=".7"/>`;
    }
    for (let k = 0; k < 4; k++) b += `<path d="M150 ${640 + k * 14} H1820" fill="none" ${ink(6)}/><path d="M150 ${640 + k * 14} H1820" fill="none" stroke="#7c5a40" stroke-width="3"/>`;
    // Flares.
    for (const x of [960, 1590]) b += `<path d="M${x} 300 q -20 -60 0 -110 q 30 50 0 110 z" fill="#ffb347" ${ink(3)}/><path d="M${x} 300 q -8 -30 0 -55 q 12 25 0 55 z" fill="#fff0b0"/>`;
    // Sand lit by fire.
    b += poly([[0, 700], [W, 690], [W, H], [0, H]], "#8a5332", r, 4);
    for (let i = 0; i < 30; i++) { const x = r() * W, y = 740 + r() * 320; b += `<path d="M${f(x)} ${f(y)} q 40 -12 80 0" fill="none" ${ink(2)} opacity=".4"/>`; }
    b += hatch(0, 900, W, 180, `opacity=".8"`);
    return svg(b, sky("sky", [[0, "#0d1626"], [0.55, "#2a1f3a"], [0.85, "#6b2f22"], [1, "#a0461f"]]) + `<radialGradient id="fire" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff8a2a" stop-opacity=".55"/><stop offset="1" stop-color="#ff8a2a" stop-opacity="0"/></radialGradient>`);
  },

  camp(r) {
    let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
    b += `<circle cx="1500" cy="200" r="80" fill="#fff6e0" opacity=".85"/>`;
    b += mountains(r, 430, 140, "#cfae84", 8) + hatch(0, 420, W, 120, `opacity=".25"`);
    b += mountains(r, 520, 90, "#bb9568", 11);
    b += poly([[0, 600], [W, 590], [W, H], [0, H]], "#d9c09a", r, 4);
    for (let i = 0; i < 40; i++) { const x = r() * W, y = 640 + r() * 420; b += `<path d="M${f(x)} ${f(y)} l 10 -14 l 8 14" fill="none" ${ink(2)} opacity=".45"/>`; }
    // Rows of tents, the far ones smaller.
    const tent = (x, y, s, fill = "#f3efe4") => {
      let t = poly([[x, y], [x + 70 * s, y - 70 * s], [x + 200 * s, y - 70 * s], [x + 270 * s, y], [x + 270 * s, y + 6 * s], [x, y + 6 * s]], fill, r, 3.5 * Math.max(s, 0.6));
      t += poly([[x + 110 * s, y], [x + 135 * s, y - 52 * s], [x + 160 * s, y]], "#5b4a3a", r, 2.5);
      t += `<line x1="${x + 70 * s}" y1="${y - 70 * s}" x2="${x + 70 * s}" y2="${y}" stroke="${INK}" stroke-width="1.6" opacity=".5"/>`;
      return t;
    };
    for (let k = 0; k < 7; k++) b += tent(60 + k * 270, 640, 0.75);
    for (let k = 0; k < 5; k++) b += tent(-40 + k * 420, 760, 1.1);
    // Clinic tent with a red crescent.
    b += tent(1250, 900, 1.45, "#fbfaf5");
    b += `<path d="M1440 820 a 30 30 0 1 0 22 50 a 24 24 0 1 1 -22 -50 z" fill="#c1121f" ${ink(2)}/>`;
    // Flour sacks and water cans.
    for (let k = 0; k < 9; k++) { const x = 280 + (k % 5) * 64 + (k > 4 ? 30 : 0), y = 960 - (k > 4 ? 52 : 0); b += `<rect x="${x}" y="${y}" width="62" height="54" rx="16" fill="#e8dcc0" ${ink(3)}/><line x1="${x + 12}" y1="${y + 14}" x2="${x + 50}" y2="${y + 14}" ${ink(2)}/>`; }
    for (let k = 0; k < 6; k++) b += `<rect x="${760 + k * 46}" y="980" width="38" height="56" rx="5" fill="#e1b82f" ${ink(3)}/><rect x="${772 + k * 46}" y="972" width="14" height="10" fill="#2b2b2b" ${ink(2)}/>`;
    return svg(b, sky("sky", [[0, "#e9dcc0"], [1, "#f4ead6"]]));
  },

  talks(r) {
    let b = `<rect width="${W}" height="${H}" fill="#efe3cc"/>`;
    b += hatch(0, 0, W, 90, `opacity=".25"`);
    // Three tall arched windows onto the sea.
    for (const x of [300, 820, 1340]) {
      const w = 280, top = 150, bot = 640;
      b += `<path d="M${x} ${bot} V${top + w / 2} a ${w / 2} ${w / 2} 0 0 1 ${w} 0 V${bot} Z" fill="url(#sea)" ${ink(5)}/>`;
      b += `<path d="M${x} ${bot - 140} q ${w * 0.3} -40 ${w * 0.55} -10 t ${w * 0.45} -30 V${bot} H${x} Z" fill="#8a7a62" ${ink(3)}/>`;
      b += `<line x1="${x + w / 2}" y1="${top}" x2="${x + w / 2}" y2="${bot}" ${ink(4)}/>`;
      for (const side of [0, 1]) b += `<path d="M${x - 50 + side * (w + 50)} ${top - 20} q ${side ? -30 : 30} 240 ${side ? 10 : -10} ${bot - top + 30} l ${side ? 60 : -60} 0 q ${side ? 20 : -20} -260 0 ${-(bot - top + 30)} z" fill="#fbf8f0" ${ink(3)}/>`;
    }
    b += poly([[0, 640], [W, 640], [W, H], [0, H]], "#d8c3a0", r, 4);
    for (let x = -400; x < W + 400; x += 160) b += `<line x1="${x}" y1="640" x2="${x * 1.7 - 650}" y2="${H}" stroke="${INK}" stroke-width="2" opacity=".3"/>`;
    for (let y = 680; y < H; y += 70) b += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${INK}" stroke-width="2" opacity=".25"/>`;
    // Round table and chairs.
    b += `<ellipse cx="960" cy="800" rx="420" ry="110" fill="#8a5a34" ${ink(5)}/><ellipse cx="960" cy="790" rx="380" ry="90" fill="#9c6a40"/>`;
    b += `<rect x="930" y="860" width="60" height="140" fill="#6e4528" ${ink(4)}/><ellipse cx="960" cy="1000" rx="140" ry="24" fill="#6e4528" ${ink(4)}/>`;
    for (const [x, y, s] of [[560, 760, 1], [1360, 760, 1], [720, 700, 0.8], [1200, 700, 0.8], [960, 690, 0.75]]) b += `<rect x="${x - 40 * s}" y="${y - 120 * s}" width="${80 * s}" height="${110 * s}" rx="${12 * s}" fill="#5d3b23" ${ink(4)}/>`;
    for (let k = 0; k < 5; k++) b += `<rect x="${760 + k * 80}" y="770" width="46" height="30" fill="#fbf8f0" ${ink(2)} transform="rotate(${(r() - 0.5) * 10} ${783 + k * 80} 785)"/>`;
    b += `<path d="M940 760 l 20 -46 l 20 46 z" fill="#3a8a5a" ${ink(2.5)}/>`;
    return svg(b, sky("sea", [[0, "#9fd6e0"], [0.55, "#bfe6ea"], [0.56, "#2f9fa0"], [1, "#1f7f86"]]));
  },

  gulf(r) {
    let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
    b += `<circle cx="1450" cy="430" r="110" fill="#ffd08a" opacity=".9"/>`;
    b += mountains(r, 560, 60, "#7b5a6a", 7, 3);
    // Skyscrapers.
    const glass = ["#3d5a80", "#4a6f8a", "#2f4b6b", "#5c7d96", "#3b4f6e"];
    const towers = [[120, 150, 340], [300, 110, 250], [440, 170, 420], [650, 120, 300], [800, 90, 520], [930, 160, 360], [1130, 110, 260], [1280, 190, 460], [1500, 120, 330], [1650, 150, 400], [1820, 110, 280]];
    for (const [x, w, h] of towers) {
      const top = 640 - h, c = glass[Math.floor(r() * glass.length)];
      if (r() > 0.6) b += poly([[x, top + 40], [x + w / 2, top - 30], [x + w, top + 40], [x + w, 640], [x, 640]], c, r, 4);
      else b += rect(x, top, w, h, c, r, 4);
      b += hatch(x + w * 0.62, top, w * 0.38, h, `opacity=".8"`);
      for (let y = top + 50; y < 630; y += 34) for (let xx = x + 12; xx < x + w - 16; xx += 26) if (r() > 0.45) b += `<rect x="${xx}" y="${y}" width="14" height="18" fill="#ffd98f" opacity="${f(0.55 + r() * 0.45)}"/>`;
    }
    b += `<line x1="890" y1="120" x2="890" y2="60" ${ink(4)}/>`;
    // Boulevard and palms.
    b += poly([[0, 640], [W, 640], [W, H], [0, H]], "#c9b08a", r, 4);
    b += poly([[760, 640], [1160, 640], [1700, H], [220, H]], "#8d8172", r, 3);
    for (let k = 0; k < 6; k++) b += `<line x1="${960}" y1="${660 + k * 70}" x2="${960}" y2="${690 + k * 70}" stroke="#f3ead6" stroke-width="${6 + k * 2}"/>`;
    const palm = (x, y, s) => {
      let p = `<path d="M${x} ${y} q ${10 * s} ${-120 * s} ${-6 * s} ${-240 * s}" fill="none" stroke="#6b4a2a" stroke-width="${16 * s}"/><path d="M${x} ${y} q ${10 * s} ${-120 * s} ${-6 * s} ${-240 * s}" fill="none" ${ink(3)} opacity=".6"/>`;
      for (let k = 0; k < 7; k++) { const a = (k / 6) * Math.PI - Math.PI, ex = x - 6 * s + Math.cos(a) * 120 * s, ey = y - 240 * s + Math.sin(a) * 50 * s + 40 * s; p += `<path d="M${x - 6 * s} ${y - 240 * s} Q ${f((x - 6 * s + ex) / 2)} ${f(y - 300 * s)} ${f(ex)} ${f(ey)}" fill="none" stroke="#3f6b3a" stroke-width="${14 * s}" stroke-linecap="round"/>`; }
      return p;
    };
    for (const [x, s] of [[200, 0.9], [560, 0.7], [1380, 0.7], [1740, 0.9]]) b += palm(x, 700 + 120 * s, s);
    return svg(b, sky("sky", [[0, "#2c2350"], [0.45, "#7c4a7a"], [0.75, "#e08a5a"], [1, "#f4c27a"]]));
  },

  dome(r) {
    let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
    for (let i = 0; i < 120; i++) b += `<circle cx="${f(r() * W)}" cy="${f(r() * 460)}" r="${f(0.8 + r() * 2)}" fill="#f6f1e2" opacity="${f(0.3 + r() * 0.7)}"/>`;
    const stone = "#e9e4d6", shade = "#c9c2b0";
    // Wings with columns.
    for (const [x, w] of [[140, 560], [1220, 560]]) {
      b += rect(x, 470, w, 230, stone, r, 4) + rect(x - 20, 440, w + 40, 34, shade, r, 4);
      for (let k = 0; k < 9; k++) b += rect(x + 24 + k * ((w - 60) / 8), 490, 22, 200, "#f7f3e8", r, 3);
      b += hatch(x, 470, w, 40, `opacity=".5"`);
    }
    // Centre: portico, drum, dome, lantern.
    b += rect(700, 430, 520, 270, stone, r, 4);
    b += poly([[680, 440], [960, 330], [1240, 440]], "#f3eee0", r, 4);
    for (let k = 0; k < 8; k++) b += rect(720 + k * 64, 450, 26, 240, "#f7f3e8", r, 3);
    b += rect(780, 250, 360, 90, stone, r, 4);
    for (let k = 0; k < 12; k++) b += `<line x1="${795 + k * 30}" y1="258" x2="${795 + k * 30}" y2="334" ${ink(3)}/>`;
    b += `<path d="M770 252 Q 960 20 1150 252 Z" fill="#f3eee0" ${ink(5)}/>`;
    b += `<path d="M960 60 Q 1080 120 1130 248" fill="none" stroke="${shade}" stroke-width="40" opacity=".7"/>`;
    for (let k = 1; k < 6; k++) b += `<path d="M${770 + k * 63} 252 Q ${960 + (k - 3) * 25} 60 960 60" fill="none" ${ink(2)} opacity=".5"/>`;
    b += rect(935, 30, 50, 46, "#f7f3e8", r, 3) + `<circle cx="960" cy="22" r="10" fill="#f7f3e8" ${ink(3)}/>`;
    // Warm windows.
    for (let k = 0; k < 7; k++) b += `<rect x="${178 + k * 70}" y="520" width="20" height="40" fill="#ffd98f" opacity=".85"/><rect x="${1258 + k * 70}" y="520" width="20" height="40" fill="#ffd98f" opacity=".85"/>`;
    // Steps and lawn.
    for (let k = 0; k < 6; k++) b += rect(620 - k * 40, 700 + k * 22, 680 + k * 80, 22, k % 2 ? "#ddd6c4" : "#e9e3d3", r, 3);
    b += poly([[0, 700], [600 - 200, 700], [380, 832], [0, 840]], "#4f6b3e", r, 4) + poly([[1520, 700], [W, 700], [W, 840], [1540, 832]], "#4f6b3e", r, 4);
    b += poly([[0, 832], [W, 832], [W, H], [0, H]], "#c9c0aa", r, 4) + hatch(0, 940, W, 140, `opacity=".6"`);
    return svg(b, sky("sky", [[0, "#0f1b36"], [0.6, "#2a3d66"], [1, "#6a6f8f"]]));
  },

  persia(r) {
    let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
    b += poly([[0, 560], [260, 300], [420, 380], [640, 220], [900, 400], [1180, 250], [1420, 380], [1680, 260], [W, 420], [W, 700], [0, 700]], "#7d879c", r, 4);
    for (const [x, y] of [[260, 300], [640, 220], [1180, 250], [1680, 260]]) b += poly([[x - 70, y + 70], [x, y], [x + 70, y + 70], [x + 30, y + 55], [x, y + 75], [x - 30, y + 55]], "#f5f3ee", r, 3);
    b += hatch(0, 420, W, 280, `opacity=".25"`);
    // Dense flat rooftops.
    for (let k = 0; k < 26; k++) {
      const x = -40 + k * 78 + (r() - 0.5) * 20, h = 90 + r() * 120, w = 90 + r() * 50;
      if (x > 640 && x < 1220) continue;
      b += rect(x, 700 - h, w, h + 10, ["#d8b98c", "#cfae80", "#e2c79c"][k % 3], r, 3.5);
      for (let q = 0; q < 3; q++) if (r() > 0.4) b += `<rect x="${f(x + 14 + q * 26)}" y="${f(720 - h + 20)}" width="14" height="20" fill="#3b2a1e"/>`;
    }
    // Mosque: walls, iwan, turquoise dome, two minarets.
    b += rect(660, 500, 600, 210, "#e2c79c", r, 4);
    b += `<path d="M860 710 V560 a 100 100 0 0 1 200 0 V710 Z" fill="#2a8f9a" ${ink(4)}/><path d="M890 710 V575 a 70 70 0 0 1 140 0 V710 Z" fill="#14495a" ${ink(3)}/>`;
    for (let k = 0; k < 9; k++) b += `<rect x="${672 + k * 66}" y="512" width="18" height="18" fill="#2a8f9a" ${ink(1.5)}/>`;
    b += rect(820, 430, 280, 72, "#e2c79c", r, 4);
    b += `<path d="M800 432 C 780 300 900 230 960 170 C 1020 230 1140 300 1120 432 Z" fill="#2aa6a0" ${ink(5)}/>`;
    for (let k = 0; k < 7; k++) b += `<path d="M${830 + k * 44} 432 C ${840 + k * 40} 330 ${930 + k * 5} 250 960 175" fill="none" stroke="#e8f4f0" stroke-width="2" opacity=".55"/>`;
    b += `<line x1="960" y1="172" x2="960" y2="120" ${ink(4)}/><circle cx="960" cy="114" r="8" fill="#e0b84a" ${ink(2.5)}/>`;
    for (const x of [690, 1200]) {
      b += rect(x, 230, 34, 480, "#e2c79c", r, 4) + rect(x - 8, 300, 50, 22, "#2a8f9a", r, 3) + rect(x - 8, 420, 50, 18, "#2a8f9a", r, 3);
      b += `<path d="M${x - 4} 232 Q ${x + 17} 170 ${x + 38} 232 Z" fill="#2aa6a0" ${ink(3.5)}/>`;
    }
    // Courtyard and pool.
    b += poly([[0, 700], [W, 700], [W, H], [0, H]], "#d7c2a0", r, 4);
    for (let x = -300; x < W + 300; x += 120) b += `<line x1="${x}" y1="700" x2="${x * 1.6 - 580}" y2="${H}" stroke="${INK}" stroke-width="1.8" opacity=".25"/>`;
    b += poly([[620, 780], [1300, 780], [1400, 900], [520, 900]], "#3a9aa6", r, 4) + `<path d="M700 820 H1220" stroke="#d8f1f2" stroke-width="3" opacity=".7"/>`;
    return svg(b, sky("sky", [[0, "#4a3b5c"], [0.5, "#c97b52"], [1, "#f2c27a"]]));
  },
};

const out = process.argv[2] ?? "backdrops";
const names = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(SCENES);
mkdirSync(out, { recursive: true });
for (const n of names) {
  if (!SCENES[n]) { console.log("unknown", n); continue; }
  let seed = 0; for (const ch of n) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  writeFileSync(join(out, `${n}.svg`), SCENES[n](rng(seed)));
  console.log("drew", n);
}
