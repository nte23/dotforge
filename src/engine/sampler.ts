// Samples an image or video into a brightness grid (Uint8Array, 1 byte per cell).
// Uses an offscreen canvas to read pixel data and average each grid cell.

export type GridSize = { cols: number; rows: number };

// Compute rows so that the displayed character grid keeps the source aspect ratio.
// Monospace cells are taller than wide — typical ratio ~0.55. We bake that in.
const CELL_ASPECT = 0.5; // width / height of a rendered cell
export const computeRows = (
  cols: number,
  sourceWidth: number,
  sourceHeight: number
): number => {
  const ratio = sourceHeight / sourceWidth;
  return Math.max(4, Math.round(cols * ratio * CELL_ASPECT));
};

type Sampleable = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

const offCanvas =
  typeof document !== "undefined" ? document.createElement("canvas") : null;
const offCtx = offCanvas ? offCanvas.getContext("2d", { willReadFrequently: true }) : null;

export type LevelOptions = {
  contrast?: number;
  brightness?: number;
  // Map the input range [blackPoint..whitePoint] across [0..255].
  // Anything outside is clamped.
  blackPoint?: number; // 0..255
  whitePoint?: number; // 0..255
  // After level mapping, hard-zero anything strictly brighter than this
  // (useful for dropping pure-white backgrounds to empty cells).
  suppressAbove?: number; // 0..255, 255 = off
  // ...or below.
  suppressBelow?: number; // 0..255, 0 = off
};

export const sampleSource = (
  source: Sampleable,
  cols: number,
  rows: number,
  levels: LevelOptions = {}
): Uint8Array => {
  const contrast = levels.contrast ?? 1;
  const brightness = levels.brightness ?? 0;
  const blackPoint = levels.blackPoint ?? 0;
  const whitePoint = levels.whitePoint ?? 255;
  const suppressAbove = levels.suppressAbove ?? 255;
  const suppressBelow = levels.suppressBelow ?? 0;
  const range = Math.max(1, whitePoint - blackPoint);
  if (!offCanvas || !offCtx) {
    throw new Error("Canvas API unavailable");
  }
  // Render the source at the grid resolution, then read it back.
  offCanvas.width = cols;
  offCanvas.height = rows;
  offCtx.fillStyle = "#000";
  offCtx.fillRect(0, 0, cols, rows);

  let sw: number;
  let sh: number;
  if (source instanceof HTMLVideoElement) {
    sw = source.videoWidth;
    sh = source.videoHeight;
  } else if (source instanceof HTMLImageElement) {
    sw = source.naturalWidth || source.width;
    sh = source.naturalHeight || source.height;
  } else {
    sw = source.width;
    sh = source.height;
  }
  if (!sw || !sh) return new Uint8Array(cols * rows);

  offCtx.drawImage(source, 0, 0, sw, sh, 0, 0, cols, rows);

  const pixels = offCtx.getImageData(0, 0, cols, rows).data;
  const out = new Uint8Array(cols * rows);
  // ITU-R BT.601 luma for perceived brightness.
  for (let i = 0, j = 0; i < pixels.length; i += 4, j += 1) {
    const luma = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    // Cutoff: hard suppress before mapping so the user controls anchor on the raw image.
    if (luma > suppressAbove) {
      out[j] = 0;
      continue;
    }
    if (luma < suppressBelow) {
      out[j] = 0;
      continue;
    }
    // Stretch [blackPoint..whitePoint] to [0..255].
    let v = ((luma - blackPoint) / range) * 255;
    // Then contrast around mid and brightness offset.
    v = (v - 128) * contrast + 128 + brightness;
    out[j] = Math.max(0, Math.min(255, Math.round(v)));
  }
  return out;
};
