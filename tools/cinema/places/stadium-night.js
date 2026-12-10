const { W, H, ctx } = k;
k.sky(0.5);
// far stands: a curved bowl behind the pitch
const bowlTop = 300, bowlBase = 610;
const stand = (y0, y1, color, rows) => {
  const pts = [];
  for (let x = -40; x <= W + 40; x += 40) pts.push([x, y0 + Math.pow((x - W / 2) / (W / 2), 2) * -60]);
  for (let x = W + 40; x >= -40; x -= 40) pts.push([x, y1]);
  k.shape(pts, k.tone(color), 4);
  for (let r = 1; r < rows; r++) {
    const t = r / rows;
    ctx.save(); ctx.globalAlpha = 0.35; ctx.strokeStyle = k.INK; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let x = -40; x <= W + 40; x += 40) { const y = k.lerp(y0 + Math.pow((x - W / 2) / (W / 2), 2) * -60, y1, t); x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke(); ctx.restore();
  }
};
stand(bowlTop, 470, "#6f7f99", 7);
// seats as small dots of colour blocks
for (let i = 0; i < 260; i++) { const x = k.R() * W, t = k.R(); const top = bowlTop + Math.pow((x - W / 2) / (W / 2), 2) * -60; const y = k.lerp(top + 10, 460, t); ctx.fillStyle = k.tone(["#b04a3a", "#d8cfa8", "#3d6f8f"][i % 3]); ctx.fillRect(x, y, 10, 6); }
stand(470, bowlBase, "#7a6a58", 5);
k.hatch(k.box(0, 540, W, 70), 30, 9, 0.3);
// roof edge
k.shape([[-40, bowlTop - 70], [W / 2, bowlTop - 20], [W + 40, bowlTop - 70], [W + 40, bowlTop - 40], [W / 2, bowlTop + 8], [-40, bowlTop - 40]], k.tone("#4a4f5c"), 4);
// scoreboard frame (empty)
k.rect(W / 2 - 200, 120, 400, 150, k.tone("#2a2d33"), 5);
k.rect(W / 2 - 180, 138, 360, 114, "#1b2a3a", 3);
k.line(W / 2 - 120, 270, W / 2 - 120, 300, 6); k.line(W / 2 + 120, 270, W / 2 + 120, 300, 6);
k.glow(W / 2, 195, 240, "#7fb7ff", 0.25);
// floodlight towers
for (const [x, lean] of [[170, 1], [620, 1], [1300, -1], [1750, -1]]) {
  k.line(x, 610, x + lean * 30, 90, 9); k.line(x - 14, 610, x + lean * 30 - 4, 140, 4);
  for (let y = 180; y < 600; y += 60) k.line(x + lean * 30 * (1 - (y - 90) / 520) - 10, y, x + lean * 30 * (1 - (y - 120) / 520) + 10, y + 40, 2.5);
  const hx = x + lean * 30;
  k.rect(hx - 70, 40, 140, 70, k.tone("#3a3d45"), 4);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { k.ellipse(hx - 52 + c * 35, 58 + r * 32, 13, 11, "#fff6d8", 2); }
  k.glow(hx, 75, 520, "#fff2c0", 0.55);
}
// pitch
k.shape([[-40, 610], [W + 40, 610], [W + 40, H + 40], [-40, H + 40]], k.tone("#4f8a46"), 4);
for (let i = 0; i < 9; i++) { const y0 = 610 + i * 54; ctx.fillStyle = i % 2 ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.05)"; ctx.fillRect(0, y0, W, 54); }
// pitch markings in perspective
k.line(-40, 660, W + 40, 660, 4, "#f2f2e8", 0.9);
k.line(W / 2, 660, W / 2 + 40, H + 40, 4, "#f2f2e8", 0.85);
ctx.save(); ctx.strokeStyle = "rgba(242,242,232,0.85)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(W / 2 + 25, 900, 360, 110, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
// pools of light on the grass
k.glow(W * 0.3, 760, 500, "#fff6d0", 0.18); k.glow(W * 0.72, 760, 500, "#fff6d0", 0.18);
