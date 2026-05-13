// Generates a synthetic animation (a sweeping highlight across a gradient)
// and produces an embed HTML via the same exporter the React app uses.
// Open dist-test.html in your browser — if it animates, the embed pipeline works.

import { writeFileSync } from "node:fs";
import { generateEmbed } from "../src/engine/exporter.ts";
// Note: this script is for manual verification — run via `node --experimental-strip-types`.

const cols = 90;
const rows = 36;
const fps = 18;
const frameCount = 54;

const stride = cols * rows;
const frames = new Uint8Array(stride * frameCount);

for (let f = 0; f < frameCount; f++) {
  const t = f / frameCount;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Base radial gradient
      const cx = cols / 2;
      const cy = rows / 2;
      const dx = (c - cx) / cx;
      const dy = (r - cy) / cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      let v = (1 - Math.min(1, dist)) * 200;
      // Sweep highlight from left to right
      const sweep = (c / cols - t + 1) % 1;
      const highlight = Math.exp(-Math.pow((sweep - 0.5) * 6, 2)) * 80;
      v = Math.min(255, v + highlight);
      frames[f * stride + r * cols + c] = Math.round(v);
    }
  }
}

const style = {
  ramp: " ░▒▓█",
  invert: false,
  color: "#ff5b1f",
  background: "#0a0806",
  fontFamily:
    "ui-monospace, 'JetBrains Mono', 'IBM Plex Mono', Menlo, monospace",
  cellSize: 12,
  letterSpacing: 0,
  lineHeightRatio: 1.0,
  weight: 700,
  glow: 8,
};

const embed = generateEmbed({
  payload: {
    kind: "video",
    cols,
    rows,
    fps,
    frameCount,
    frames,
  },
  style,
  containerId: "test-hero",
  fit: "cover",
});

const html = `<!doctype html><html><head><meta charset="utf-8"><title>dotforge test</title>
<style>body{margin:0;background:#0a0806;color:#f4ead8;font-family:system-ui;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;gap:24px;}
.frame{width:min(900px, 90vw);}
h1{font-style:italic;font-weight:300;letter-spacing:-0.02em;}
.note{font-size:12px;opacity:0.6;}</style>
</head><body>
<h1>dotforge embed test</h1>
<div class="frame">${embed}</div>
<p class="note">If the animation sweeps left → right and loops, the embed works.</p>
</body></html>`;

writeFileSync(new URL("../dist-test.html", import.meta.url), html);
console.log("Wrote dist-test.html (" + Math.round(html.length / 1024) + " kb)");
