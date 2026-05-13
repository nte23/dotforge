import { sampleSource, type LevelOptions } from "./sampler";

export type ProcessedVideo = {
  cols: number;
  rows: number;
  fps: number;
  frameCount: number;
  frames: Uint8Array; // packed: frame0 (cols*rows bytes), frame1, ...
  durationSec: number;
};

export type ProcessProgress = {
  current: number;
  total: number;
};

// Seek the video to specific times and capture each frame as a brightness grid.
// This is the most reliable way to get evenly-spaced frames across browsers.
export const processVideo = async (
  video: HTMLVideoElement,
  cols: number,
  rows: number,
  fps: number,
  levels: LevelOptions,
  onProgress?: (p: ProcessProgress) => void,
  maxDurationSec?: number
): Promise<ProcessedVideo> => {
  // Make sure metadata is loaded.
  if (Number.isNaN(video.duration) || video.duration === Infinity) {
    await new Promise<void>((resolve) => {
      const onMeta = () => {
        video.removeEventListener("loadedmetadata", onMeta);
        resolve();
      };
      video.addEventListener("loadedmetadata", onMeta);
    });
  }
  const duration = Math.min(
    video.duration || 0,
    maxDurationSec ?? video.duration ?? 0
  );
  const frameCount = Math.max(1, Math.floor(duration * fps));
  const stride = cols * rows;
  const frames = new Uint8Array(stride * frameCount);

  // Pause the video; we'll drive it by seeking.
  video.pause();

  // Make sure the first frame is actually decoded.
  if (video.readyState < 2) {
    await new Promise<void>((resolve) => {
      const onCan = () => {
        video.removeEventListener("loadeddata", onCan);
        resolve();
      };
      video.addEventListener("loadeddata", onCan);
    });
  }

  const seekTo = (t: number): Promise<void> =>
    new Promise((resolve) => {
      const target = Math.min(Math.max(0, t), Math.max(0, duration - 0.01));
      if (Math.abs(video.currentTime - target) < 0.0005) {
        resolve();
        return;
      }
      let done = false;
      const onSeeked = () => {
        if (done) return;
        done = true;
        video.removeEventListener("seeked", onSeeked);
        resolve();
      };
      video.addEventListener("seeked", onSeeked);
      // Fallback in case 'seeked' never fires (rare codec quirks).
      setTimeout(onSeeked, 400);
      video.currentTime = target;
    });

  // Nudge frame 0 forward a touch so we don't sample a black pre-roll frame
  // on some encoders.
  const offset = 1 / (fps * 2);
  for (let i = 0; i < frameCount; i++) {
    const t = i / fps + offset;
    await seekTo(t);
    const data = sampleSource(video, cols, rows, levels);
    frames.set(data, i * stride);
    onProgress?.({ current: i + 1, total: frameCount });
  }

  return {
    cols,
    rows,
    fps,
    frameCount,
    frames,
    durationSec: duration,
  };
};
