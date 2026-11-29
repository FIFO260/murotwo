// One-off (F7 block A): the built-in video's brightest blurred spot, measured over every frame the strict way —
// 8 fps, each frame scaled to the same 64 px width the upload check uses (lib/background/client.ts), then the
// floor for it. Needs ffmpeg. Run: node scripts/measure-built-in-background.mts [video]
// Record the result in BUILT_IN_BRIGHTEST_SPOT / BUILT_IN_SCRIM_PCT (lib/theme/glass-floor.ts).
import { execFileSync } from "node:child_process";

import { brightestSpot } from "../lib/background/media.ts";
import { minScrimPctFor, type Rgb } from "../lib/theme/glass-floor.ts";

const video = process.argv[2] ?? "public/videos/ink-violet-720-v1.mp4";
const WIDTH = 64;
const HEIGHT = 36;
const FPS = 8;

const raw = execFileSync(
  "ffmpeg",
  [
    ...["-v", "error", "-i", video],
    ...["-vf", `fps=${FPS},scale=${WIDTH}:${HEIGHT}:flags=area`],
    ...["-f", "rawvideo", "-pix_fmt", "rgba", "-"],
  ],
  { maxBuffer: 1024 * 1024 * 1024 },
);
const frameBytes = WIDTH * HEIGHT * 4;
const score = (c: Rgb) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
let brightest: Rgb = { r: 0, g: 0, b: 0 };
let at = 0;
for (let frame = 0; frame * frameBytes < raw.length; frame++) {
  const spot = brightestSpot(new Uint8ClampedArray(raw.subarray(frame * frameBytes, (frame + 1) * frameBytes)));
  if (score(spot) > score(brightest)) [brightest, at] = [spot, frame / FPS];
}
console.log({
  video,
  frames: raw.length / frameBytes,
  brightest,
  at: `${at.toFixed(2)} s`,
  minScrimPct: minScrimPctFor(brightest),
});
