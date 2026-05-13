import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./App.css";
import { DEFAULT_STYLE, type RenderStyle, renderGridToCanvas } from "./engine/renderer";
import { RAMP_PRESETS } from "./engine/ramps";
import { computeRows, sampleSource } from "./engine/sampler";
import { processVideo, type ProcessedVideo } from "./engine/videoProcessor";
import { generateEmbed, type ExportPayload } from "./engine/exporter";

type SourceKind = "image" | "video";

type LoadedSource = {
  kind: SourceKind;
  file: File;
  url: string;
  image?: HTMLImageElement;
  video?: HTMLVideoElement;
  width: number;
  height: number;
};

const ACCENT_PRESETS = [
  "#ff5b1f",
  "#f4ead8",
  "#ffd166",
  "#7fdbff",
  "#06d6a0",
  "#ef476f",
];

const BG_PRESETS = [
  "#0a0806",
  "#000000",
  "#1a1612",
  "#f4ead8",
  "#1e2a3a",
];

export default function App() {
  const [source, setSource] = useState<LoadedSource | null>(null);
  const [style, setStyle] = useState<RenderStyle>(DEFAULT_STYLE);
  const [cols, setCols] = useState(110);
  const [contrast, setContrast] = useState(1.15);
  const [brightnessOffset, setBrightnessOffset] = useState(0);
  const [blackPoint, setBlackPoint] = useState(0);
  const [whitePoint, setWhitePoint] = useState(255);
  const [suppressAbove, setSuppressAbove] = useState(255);
  const [suppressBelow, setSuppressBelow] = useState(0);
  const [fps, setFps] = useState(15);
  const [maxDuration, setMaxDuration] = useState(6);
  const [, setProcessed] = useState<ProcessedVideo | null>(null);
  const [processing, setProcessing] = useState<{ current: number; total: number } | null>(null);
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  const [embed, setEmbed] = useState<string>("");
  const [copyState, setCopyState] = useState<"idle" | "copied">("idle");

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const animationRef = useRef<number | null>(null);

  const levels = useMemo(
    () => ({
      contrast,
      brightness: brightnessOffset,
      blackPoint,
      whitePoint,
      suppressAbove,
      suppressBelow,
    }),
    [contrast, brightnessOffset, blackPoint, whitePoint, suppressAbove, suppressBelow]
  );

  const rows = useMemo(() => {
    if (!source) return 40;
    return computeRows(cols, source.width, source.height);
  }, [cols, source]);

  const loadFile = useCallback(
    (file: File) => {
      if (source) URL.revokeObjectURL(source.url);
      setProcessed(null);
      setEmbed("");
      const url = URL.createObjectURL(file);
      const isVideo = file.type.startsWith("video/");

      if (isVideo) {
        const v = document.createElement("video");
        v.src = url;
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.crossOrigin = "anonymous";
        v.addEventListener(
          "loadedmetadata",
          () => {
            setSource({
              kind: "video",
              file,
              url,
              video: v,
              width: v.videoWidth,
              height: v.videoHeight,
            });
            v.play().catch(() => undefined);
          },
          { once: true }
        );
      } else {
        const img = new Image();
        img.onload = () => {
          setSource({
            kind: "image",
            file,
            url,
            image: img,
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
        };
        img.src = url;
      }
    },
    [source]
  );

  useEffect(() => {
    return () => {
      if (source) URL.revokeObjectURL(source.url);
      if (animationRef.current !== null)
        cancelAnimationFrame(animationRef.current);
    };
  }, [source]);

  useEffect(() => {
    if (!source) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;

    let stopped = false;

    const renderFrame = () => {
      if (stopped) return;
      const srcEl = source.kind === "image" ? source.image! : source.video!;
      if (source.kind === "video" && source.video!.readyState < 2) {
        animationRef.current = requestAnimationFrame(renderFrame);
        return;
      }
      const data = sampleSource(srcEl, cols, rows, levels);
      renderGridToCanvas(canvas, data, cols, rows, style);
      if (source.kind === "video") {
        animationRef.current = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      stopped = true;
      if (animationRef.current !== null)
        cancelAnimationFrame(animationRef.current);
    };
  }, [source, cols, rows, levels, style]);

  const runExport = useCallback(async () => {
    if (!source) return;
    let payload: ExportPayload;
    if (source.kind === "image") {
      const data = sampleSource(source.image!, cols, rows, levels);
      payload = { kind: "image", cols, rows, frame: data };
    } else {
      setProcessing({ current: 0, total: 0 });
      const v = source.video!;
      v.pause();
      const pv = await processVideo(
        v,
        cols,
        rows,
        fps,
        levels,
        (p) => setProcessing(p),
        maxDuration
      );
      setProcessed(pv);
      setProcessing(null);
      v.currentTime = 0;
      v.play().catch(() => undefined);
      payload = {
        kind: "video",
        cols: pv.cols,
        rows: pv.rows,
        fps: pv.fps,
        frameCount: pv.frameCount,
        frames: pv.frames,
      };
    }
    const code = generateEmbed({
      payload,
      style,
      containerId: "dotforge-hero",
      fit,
    });
    setEmbed(code);
  }, [source, cols, rows, levels, fps, maxDuration, style, fit]);

  const copyEmbed = useCallback(async () => {
    if (!embed) return;
    await navigator.clipboard.writeText(embed);
    setCopyState("copied");
    setTimeout(() => setCopyState("idle"), 1500);
  }, [embed]);

  const downloadEmbed = useCallback(() => {
    if (!embed) return;
    const blob = new Blob(
      [
        `<!doctype html><html><head><meta charset="utf-8"><title>dotforge embed</title>` +
          `<style>body{margin:0;background:${style.background};display:flex;align-items:center;justify-content:center;min-height:100vh;}</style>` +
          `</head><body>${embed}</body></html>`,
      ],
      { type: "text/html" }
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "dotforge-embed.html";
    a.click();
  }, [embed, style.background]);

  const [drag, setDrag] = useState(false);
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files[0];
    if (f) loadFile(f);
  };

  const activeRamp = useMemo(
    () => RAMP_PRESETS.find((r) => r.chars === style.ramp)?.id ?? "custom",
    [style.ramp]
  );

  const embedSizeKB = embed ? Math.round(new Blob([embed]).size / 1024) : 0;

  return (
    <div className="app">
      <header className="head">
        <div className="head__brand">
          <h1 className="head__mark">
            dot<em>forge</em>
          </h1>
          <span className="head__tag">unicode rasterizer · v01</span>
        </div>
        <div className="head__meta">
          <span className="head__pill">Live</span>
          <span className="head__tag">{new Date().getFullYear()} · niels</span>
        </div>
      </header>

      <main className="main">
        <aside className="col">
          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Source</h2>
              <span className="section__num">01 / Input</span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) loadFile(f);
                e.target.value = "";
              }}
            />

            {!source ? (
              <div
                className={`upload${drag ? " upload--drag" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={onDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
              >
                <svg
                  className="upload__icon"
                  viewBox="0 0 32 32"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M16 4v18M9 11l7-7 7 7M5 24v3a1 1 0 0 0 1 1h20a1 1 0 0 0 1-1v-3"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <p className="upload__title">Drop a still or clip</p>
                <p className="upload__hint">
                  JPG · PNG · GIF · MP4 · MOV
                  <br />
                  <span className="muted">or click to browse</span>
                </p>
              </div>
            ) : (
              <div className="upload__file">
                <div>
                  <strong>{source.file.name}</strong>
                  <br />
                  <small>
                    {source.kind} · {source.width}×{source.height}
                  </small>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    className="btn"
                    style={{ padding: "6px 10px" }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Replace
                  </button>
                  <button
                    className="btn"
                    style={{ padding: "6px 10px" }}
                    onClick={() => {
                      URL.revokeObjectURL(source.url);
                      setSource(null);
                      setEmbed("");
                      setProcessed(null);
                    }}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Character Ramp</h2>
              <span className="section__num">02 / Glyphs</span>
            </div>
            <div className="ramps">
              {RAMP_PRESETS.map((r) => (
                <button
                  key={r.id}
                  className="ramp"
                  aria-pressed={activeRamp === r.id}
                  onClick={() => setStyle({ ...style, ramp: r.chars })}
                >
                  <div className="ramp__top">
                    <span className="ramp__name">{r.name}</span>
                  </div>
                  <div className="ramp__sample">
                    {r.chars.split("").join(" ")}
                  </div>
                  <div className="ramp__desc">{r.description}</div>
                </button>
              ))}
            </div>

            <div className="field" style={{ marginTop: 14 }}>
              <label className="label">Custom Ramp · darkest → brightest</label>
              <input
                type="text"
                value={style.ramp}
                onChange={(e) =>
                  setStyle({ ...style, ramp: e.target.value || " █" })
                }
                placeholder=" .:-=+*#%@"
              />
            </div>

            <label className="checkbox">
              <input
                type="checkbox"
                checked={style.invert}
                onChange={(e) => setStyle({ ...style, invert: e.target.checked })}
              />
              <span className="checkbox__box" />
              <span className="checkbox__label">Invert brightness</span>
            </label>
          </section>
        </aside>

        <section className="col col--center">
          <Viewport
            hasSource={!!source}
            cols={cols}
            rows={rows}
            kind={source?.kind ?? null}
            processing={processing}
            canvasRef={previewCanvasRef}
          />

          <div className="callout">
            <strong>How to use</strong>
            <br />
            Drop an image or video on the left, pick a glyph ramp, tune the
            grid &amp; contrast, then <span className="kbd">Forge embed</span>{" "}
            to produce a self-contained snippet you can paste into your hero
            section. The animation loops natively in the browser — no
            dependencies, no asset hosting.
          </div>
        </section>

        <aside className="col col--export">
          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Grid &amp; Tone</h2>
              <span className="section__num">03 / Tuning</span>
            </div>

            <div className="field">
              <div className="label__row">
                <span className="label">Columns</span>
                <span className="label__value">
                  {cols} × {rows}
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={240}
                value={cols}
                onChange={(e) => setCols(parseInt(e.target.value, 10))}
              />
            </div>

            <div className="field">
              <div className="label__row">
                <span className="label">Contrast</span>
                <span className="label__value">{contrast.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.4}
                step={0.05}
                value={contrast}
                onChange={(e) => setContrast(parseFloat(e.target.value))}
              />
            </div>

            <div className="field">
              <div className="label__row">
                <span className="label">Brightness</span>
                <span className="label__value">
                  {brightnessOffset >= 0 ? "+" : ""}
                  {brightnessOffset}
                </span>
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                value={brightnessOffset}
                onChange={(e) =>
                  setBrightnessOffset(parseInt(e.target.value, 10))
                }
              />
            </div>

            <div className="field">
              <div className="label__row">
                <span className="label">Drop brights (white BG)</span>
                <span className="label__value">
                  {suppressAbove === 255 ? "off" : `> ${suppressAbove}`}
                </span>
              </div>
              <input
                type="range"
                min={80}
                max={255}
                value={suppressAbove}
                onChange={(e) =>
                  setSuppressAbove(parseInt(e.target.value, 10))
                }
              />
            </div>

            <div className="field">
              <div className="label__row">
                <span className="label">Drop darks (black BG)</span>
                <span className="label__value">
                  {suppressBelow === 0 ? "off" : `< ${suppressBelow}`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={180}
                value={suppressBelow}
                onChange={(e) =>
                  setSuppressBelow(parseInt(e.target.value, 10))
                }
              />
            </div>

            <div className="field">
              <div className="label__row">
                <span className="label">Levels (black → white)</span>
                <span className="label__value">
                  {blackPoint} → {whitePoint}
                </span>
              </div>
              <div className="dual-slider">
                <input
                  type="range"
                  min={0}
                  max={254}
                  value={blackPoint}
                  onChange={(e) =>
                    setBlackPoint(
                      Math.min(parseInt(e.target.value, 10), whitePoint - 1)
                    )
                  }
                />
                <input
                  type="range"
                  min={1}
                  max={255}
                  value={whitePoint}
                  onChange={(e) =>
                    setWhitePoint(
                      Math.max(parseInt(e.target.value, 10), blackPoint + 1)
                    )
                  }
                />
              </div>
            </div>

            <div className="field">
              <div className="label__row">
                <span className="label">Cell density</span>
                <span className="label__value">{style.cellSize}px</span>
              </div>
              <input
                type="range"
                min={6}
                max={24}
                value={style.cellSize}
                onChange={(e) =>
                  setStyle({ ...style, cellSize: parseInt(e.target.value, 10) })
                }
              />
            </div>

            <div className="field">
              <div className="label__row">
                <span className="label">Glow</span>
                <span className="label__value">{style.glow}</span>
              </div>
              <input
                type="range"
                min={0}
                max={28}
                value={style.glow}
                onChange={(e) =>
                  setStyle({ ...style, glow: parseInt(e.target.value, 10) })
                }
              />
            </div>

            <div className="field">
              <span className="label">Weight</span>
              <div className="segmented">
                {[300, 400, 500, 700].map((w) => (
                  <button
                    key={w}
                    aria-pressed={style.weight === w}
                    onClick={() => setStyle({ ...style, weight: w })}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Palette</h2>
              <span className="section__num">04 / Color</span>
            </div>
            <div className="color-row">
              <div>
                <span className="label">Glyph</span>
                <input
                  type="color"
                  value={style.color}
                  onChange={(e) => setStyle({ ...style, color: e.target.value })}
                />
                <div className="swatches">
                  {ACCENT_PRESETS.map((c) => (
                    <button
                      key={c}
                      className="swatch"
                      style={{ background: c }}
                      aria-pressed={style.color.toLowerCase() === c.toLowerCase()}
                      onClick={() => setStyle({ ...style, color: c })}
                    />
                  ))}
                </div>
              </div>
              <div>
                <span className="label">Field</span>
                <input
                  type="color"
                  value={style.background}
                  onChange={(e) =>
                    setStyle({ ...style, background: e.target.value })
                  }
                />
                <div className="swatches">
                  {BG_PRESETS.map((c) => (
                    <button
                      key={c}
                      className="swatch"
                      style={{ background: c }}
                      aria-pressed={
                        style.background.toLowerCase() === c.toLowerCase()
                      }
                      onClick={() => setStyle({ ...style, background: c })}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Export</h2>
              <span className="section__num">05 / Embed</span>
            </div>

            {source?.kind === "video" && (
              <>
                <div className="field">
                  <div className="label__row">
                    <span className="label">Capture FPS</span>
                    <span className="label__value">{fps} fps</span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={30}
                    value={fps}
                    onChange={(e) => setFps(parseInt(e.target.value, 10))}
                  />
                </div>
                <div className="field">
                  <div className="label__row">
                    <span className="label">Max duration</span>
                    <span className="label__value">{maxDuration}s</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    value={maxDuration}
                    onChange={(e) =>
                      setMaxDuration(parseInt(e.target.value, 10))
                    }
                  />
                </div>
              </>
            )}

            <div className="field">
              <span className="label">Hero fit</span>
              <div className="segmented">
                <button
                  aria-pressed={fit === "cover"}
                  onClick={() => setFit("cover")}
                >
                  Cover
                </button>
                <button
                  aria-pressed={fit === "contain"}
                  onClick={() => setFit("contain")}
                >
                  Contain
                </button>
              </div>
            </div>

            <button
              className="btn btn--primary btn--block"
              disabled={!source || !!processing}
              onClick={runExport}
            >
              {processing
                ? `Forging frame ${processing.current}/${processing.total}`
                : "Forge embed"}
            </button>

            {embed && (
              <>
                <div style={{ marginTop: 18 }}>
                  <div className="label__row">
                    <span className="label">Snippet</span>
                    <span className="label__value">{embedSizeKB} kb</span>
                  </div>
                  <textarea className="code" readOnly value={embed} />
                </div>
                <div className="export-actions">
                  <button className="btn" onClick={copyEmbed}>
                    {copyState === "copied" ? "Copied" : "Copy"}
                  </button>
                  <button className="btn" onClick={downloadEmbed}>
                    Download .html
                  </button>
                </div>
              </>
            )}
          </section>
        </aside>
      </main>
    </div>
  );
}

type ViewportProps = {
  hasSource: boolean;
  cols: number;
  rows: number;
  kind: SourceKind | null;
  processing: { current: number; total: number } | null;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
};

function Viewport({
  hasSource,
  cols,
  rows,
  kind,
  processing,
  canvasRef,
}: ViewportProps) {
  return (
    <div className="viewport">
      <span className="viewport__corner viewport__corner--tl" />
      <span className="viewport__corner viewport__corner--tr" />
      <span className="viewport__corner viewport__corner--bl" />
      <span className="viewport__corner viewport__corner--br" />

      <div className="viewport__inner">
        {!hasSource && (
          <div className="viewport__empty">
            <div className="viewport__empty-title">awaiting source</div>
            <div className="viewport__empty-sub">
              drop a still or clip to begin
            </div>
          </div>
        )}
        <canvas
          ref={canvasRef}
          style={{ display: hasSource ? "block" : "none" }}
        />
      </div>

      {hasSource && (
        <div className="viewport__readout">
          <span>
            Type<strong>{kind}</strong>
          </span>
          <span>
            Grid
            <strong>
              {cols}×{rows}
            </strong>
          </span>
          <span>
            Cells<strong>{(cols * rows).toLocaleString()}</strong>
          </span>
        </div>
      )}

      {processing && (
        <div className="viewport__progress">
          <div className="viewport__progress-text">
            Forging · frame {processing.current} of {processing.total}
          </div>
          <div className="viewport__progress-bar">
            <div
              className="viewport__progress-fill"
              style={{
                width:
                  processing.total > 0
                    ? `${(processing.current / processing.total) * 100}%`
                    : "0%",
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
