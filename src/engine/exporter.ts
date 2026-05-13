import type { RenderStyle } from "./renderer";

// Base64 helpers for binary brightness data.
const bytesToBase64 = (bytes: Uint8Array): string => {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(
      null,
      Array.from(bytes.subarray(i, i + chunk))
    );
  }
  return btoa(bin);
};

export type ExportPayload =
  | {
      kind: "image";
      cols: number;
      rows: number;
      frame: Uint8Array;
    }
  | {
      kind: "video";
      cols: number;
      rows: number;
      fps: number;
      frames: Uint8Array; // packed frames, length = cols*rows*frameCount
      frameCount: number;
    };

export type ExportOptions = {
  payload: ExportPayload;
  style: RenderStyle;
  containerId: string;
  fit: "cover" | "contain";
};

const escapeForScript = (s: string): string =>
  s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

export const generateEmbed = (opts: ExportOptions): string => {
  const { payload, style, containerId, fit } = opts;
  const cols = payload.cols;
  const rows = payload.rows;
  const fps = payload.kind === "video" ? payload.fps : 0;
  const frameCount = payload.kind === "video" ? payload.frameCount : 1;
  const bytes =
    payload.kind === "video" ? payload.frames : payload.frame;
  const b64 = bytesToBase64(bytes);

  const config = {
    cols,
    rows,
    fps,
    frameCount,
    ramp: style.ramp,
    invert: style.invert,
    color: style.color,
    background: style.background,
    fontFamily: style.fontFamily,
    weight: style.weight,
    cellSize: style.cellSize,
    lineHeight: style.lineHeightRatio,
    glow: style.glow,
    fit,
  };

  // Self-contained snippet. The script decodes the base64 once, then on every
  // animation frame chooses which frame to draw based on elapsed time and fps,
  // and writes characters into a canvas sized responsively to its container.
  return `<!-- dotforge embed -->
<div id="${containerId}" style="position:relative;width:100%;aspect-ratio:${cols}/${Math.round(
    (rows * style.cellSize * style.lineHeightRatio) / (style.cellSize * 0.5)
  )};overflow:hidden;background:${style.background};">
  <canvas data-dotforge="${containerId}" style="position:absolute;inset:0;width:100%;height:100%;display:block;"></canvas>
</div>
<script>
(function(){
  var CFG = ${JSON.stringify(config)};
  var B64 = '${escapeForScript(b64)}';
  var bin = atob(B64);
  var data = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);

  var canvas = document.querySelector('canvas[data-dotforge="${containerId}"]');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  var ramp = CFG.ramp;

  function charFor(b){
    var v = CFG.invert ? 255 - b : b;
    var idx = Math.min(ramp.length - 1, Math.max(0, Math.floor((v/255)*(ramp.length-1)+0.0001)));
    return ramp.charAt(idx);
  }

  function resize(){
    var dpr = window.devicePixelRatio || 1;
    var rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }
  resize();
  window.addEventListener('resize', resize);

  var start = performance.now();
  var perFrame = CFG.cols * CFG.rows;

  function draw(now){
    var t = (now - start) / 1000;
    var fIdx = CFG.fps > 0 ? Math.floor(t * CFG.fps) % CFG.frameCount : 0;
    var off = fIdx * perFrame;

    var W = canvas.width, H = canvas.height;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle = CFG.background;
    ctx.fillRect(0,0,W,H);

    // Fit math.
    var cellW, cellH, originX, originY;
    // Visual aspect ratio of the content: each cell is half as wide as tall (×lineHeight).
    var contentAR = CFG.cols / (CFG.rows * 2 * CFG.lineHeight);
    var canvasAR = W / H;
    if (CFG.fit === 'cover' ? canvasAR > contentAR : canvasAR < contentAR) {
      cellW = W / CFG.cols;
      cellH = cellW * (CFG.cellSize * CFG.lineHeight) / (CFG.cellSize * 0.5);
      originX = 0;
      originY = (H - cellH * CFG.rows) / 2;
    } else {
      cellH = H / CFG.rows;
      cellW = cellH * (CFG.cellSize * 0.5) / (CFG.cellSize * CFG.lineHeight);
      originY = 0;
      originX = (W - cellW * CFG.cols) / 2;
    }

    var fontPx = Math.min(cellW * 2.0, cellH / CFG.lineHeight);
    ctx.fillStyle = CFG.color;
    ctx.font = CFG.weight + ' ' + fontPx + 'px ' + CFG.fontFamily;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    if (CFG.glow > 0){ ctx.shadowColor = CFG.color; ctx.shadowBlur = CFG.glow; }

    for (var r = 0; r < CFG.rows; r++){
      var y = originY + r * cellH + cellH / 2;
      for (var c = 0; c < CFG.cols; c++){
        var b = data[off + r * CFG.cols + c];
        var ch = charFor(b);
        if (ch === ' ' || ch === '') continue;
        var x = originX + c * cellW + cellW / 2;
        ctx.fillText(ch, x, y);
      }
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();
</script>
<!-- /dotforge embed -->`;
};
