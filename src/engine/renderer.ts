import { charForBrightness } from "./ramps";

export type RenderStyle = {
  ramp: string;
  invert: boolean;
  color: string;
  background: string;
  fontFamily: string;
  cellSize: number; // px height per cell
  letterSpacing: number; // 0..1, fraction of cellSize
  lineHeightRatio: number; // 0.9..1.2
  weight: number; // 100..900
  glow: number; // 0..30, blur radius for character glow
};

export const DEFAULT_STYLE: RenderStyle = {
  ramp: " ░▒▓█",
  invert: false,
  color: "#ff5b1f",
  background: "#0a0806",
  fontFamily:
    "ui-monospace, 'JetBrains Mono', 'IBM Plex Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
  cellSize: 12,
  letterSpacing: 0,
  lineHeightRatio: 1.0,
  weight: 700,
  glow: 0,
};

// Draws a brightness grid to a canvas as text characters.
// The canvas is sized to accommodate cols x rows at the requested cellSize.
export const renderGridToCanvas = (
  canvas: HTMLCanvasElement,
  brightness: Uint8Array,
  cols: number,
  rows: number,
  style: RenderStyle
): void => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  // Cell width is half of height for monospace (matches sampler's CELL_ASPECT).
  const cellW = style.cellSize * 0.5;
  const cellH = style.cellSize * style.lineHeightRatio;
  const width = cols * cellW;
  const height = rows * cellH;

  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = style.background;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = style.color;
  ctx.font = `${style.weight} ${style.cellSize}px ${style.fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  if (style.glow > 0) {
    ctx.shadowColor = style.color;
    ctx.shadowBlur = style.glow;
  } else {
    ctx.shadowBlur = 0;
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const b = brightness[r * cols + c];
      const ch = charForBrightness(b, style.ramp, style.invert);
      if (ch === " " || ch === "") continue;
      const x = c * cellW + cellW / 2;
      const y = r * cellH + cellH / 2;
      ctx.fillText(ch, x, y);
    }
  }
};
