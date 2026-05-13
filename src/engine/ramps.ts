export type RampPreset = {
  id: string;
  name: string;
  description: string;
  chars: string;
};

// Character ramps ordered from DARKEST to BRIGHTEST.
// The renderer maps brightness 0..255 to an index in the string.
export const RAMP_PRESETS: RampPreset[] = [
  {
    id: "block-shade",
    name: "Block Shade",
    description: "Classic terminal density blocks — heavy, photographic",
    chars: " ░▒▓█",
  },
  {
    id: "block-fine",
    name: "Fine Blocks",
    description: "Eighth-blocks for a soft cinematic gradient",
    chars: " ▁▂▃▄▅▆▇█",
  },
  {
    id: "braille",
    name: "Braille Mesh",
    description: "Unicode braille dots — fine, woven texture",
    chars: " ⠂⠆⠇⡇⡧⡷⡿⣿",
  },
  {
    id: "dot-orbit",
    name: "Dot Orbit",
    description: "Geometric circles from sparse to solid",
    chars: " ·⋅∘◦○●⬤",
  },
  {
    id: "ascii-classic",
    name: "ASCII Classic",
    description: "The canonical typewriter ramp",
    chars: " .:-=+*#%@",
  },
  {
    id: "ascii-soft",
    name: "ASCII Soft",
    description: "Lighter ASCII for editorial detail",
    chars: " .,:;i1tfLCG08@",
  },
  {
    id: "diagonal",
    name: "Diagonal Weave",
    description: "Strokes and slashes — calligraphic",
    chars: " .‧/╱╲╳█",
  },
  {
    id: "matrix",
    name: "Matrix",
    description: "Crosses, plus signs, and stars",
    chars: " .·+x✕*✷✸",
  },
  {
    id: "pearl",
    name: "Pearl",
    description: "Round pearls that swell with light",
    chars: " ․·•●⬤",
  },
  {
    id: "binary",
    name: "Binary",
    description: "Just zero and one — pure data",
    chars: " 01",
  },
];

export const getRamp = (id: string): RampPreset =>
  RAMP_PRESETS.find((p) => p.id === id) ?? RAMP_PRESETS[0];

// Map a brightness value [0..255] into a character from the ramp.
export const charForBrightness = (
  brightness: number,
  ramp: string,
  invert: boolean
): string => {
  const v = invert ? 255 - brightness : brightness;
  const idx = Math.min(
    ramp.length - 1,
    Math.max(0, Math.floor((v / 255) * (ramp.length - 1) + 0.0001))
  );
  return ramp[idx];
};
