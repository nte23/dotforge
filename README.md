# dotforge

A browser tool that turns an image or a short video clip into a unicode-character rasterization, then exports a self-contained, infinitely looping HTML snippet you can paste straight into a hero section.

```
░▒▓▓▓██▓▓▓▒░          ░▒▓▓▒░
▒▓███████████▓▒     ░▓██████▓░
▓██████████████▓   ▒██████████▓
████████░░██████░ ▒███████████▓
██████░    ▒██████████████████░
█████░       ▒████████████████
▓████░         ░▓█████████████▒
░████▓░          ░▒▓██████████
  ▓███▓░             ░▒▓▓██▓░
```

## What it does

Drop in a JPG / PNG / GIF / MP4 / MOV. dotforge samples the source on a configurable grid, maps each cell's brightness to a glyph from your chosen ramp (block-shading, braille, geometric circles, classic ASCII, and more), and renders the result live on a canvas as you tune contrast, levels, color, and density.

When you are happy, click **Forge embed** — out drops a single HTML block that contains:

- the brightness data packed at 1 byte per cell, base64-inlined
- a 60-line vanilla-JS rasterizer that decodes the data and draws characters on a canvas at the browser's refresh rate
- responsive sizing through `aspect-ratio` and `devicePixelRatio`

No video file hosting. No build step. No dependencies. The animation loops natively, forever.

## Highlights

- **Ten glyph ramps + custom input** — block shade, fine blocks, braille mesh, dot orbit, ASCII classic, ASCII soft, diagonal weave, matrix, pearl, binary
- **Live preview** — every parameter updates the canvas in real time; video sources play through continuously
- **Background dropout** — dedicated sliders to suppress white or black backgrounds, plus a Photoshop-style levels range
- **Embed export** — copy the snippet or download it as a standalone `.html`; roughly 150–500 kB for a 4–6 second clip
- **Editorial-technical UI** — dark field with ember accent, Fraunces / JetBrains Mono pairing, instrument-panel sliders

## Quick start

```bash
git clone https://github.com/nte23/dotforge.git
cd dotforge
npm install
npm run dev
```

Open the URL Vite prints. Drop a source. Tune it. Forge it. Paste the snippet into any page on your site.

## Recipe: subject on a white background

1. Drop in the clip.
2. Pull **Drop brights** down to around 220 — the background dissolves to empty cells.
3. Drag the **Levels** white-point down to roughly 200 so the subject uses the full glyph range.
4. Optional: bump **Contrast** to 1.3.
5. Pick a ramp. Block Shade is closest to a classic dot-matrix look; Braille Mesh gives a finer weave; Dot Orbit goes very geometric.

## Project layout

```
src/
  engine/
    ramps.ts           glyph ramps + brightness -> char mapping
    sampler.ts         draw source into a grid and read brightness
    renderer.ts        paint a brightness grid onto a canvas as text
    videoProcessor.ts  seek a video and pre-bake all frames
    exporter.ts        produce a self-contained embed snippet
  App.tsx              UI: source, ramp, tuning, palette, export
  App.css              dark editorial-technical theme
  styles/tokens.css    design tokens (colors, fonts, scale)
```

## How the embed runs

The exported snippet is one `<div>` plus one `<script>`. On load, the script:

1. Decodes the base64 payload into a `Uint8Array` (brightness, 1 byte per cell).
2. Sets up a canvas inside the container, sized to `devicePixelRatio` for crisp text.
3. On every `requestAnimationFrame`, picks the current frame from the buffer based on elapsed time and the encoded fps, then walks the grid drawing one character per non-empty cell with `ctx.fillText`.
4. Loops forever — the modulo over `frameCount` handles the wrap.

No video element, no media events, no asset URLs.

## Build

```bash
npm run build     # produces dist/
npm run preview   # serves the build locally
```

## Stack

Vite · React · TypeScript · Canvas 2D · pure vanilla JS in the export.

## License

MIT — do whatever you like.
