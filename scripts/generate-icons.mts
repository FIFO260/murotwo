// One-off: renders the app icon from design/icon/muro-icon-source-1024.png (the owner's full-bleed 1024 px artwork)
// into every size the manifest, iOS and browsers ask for (plan F7 §7, new icon in block I).
// `sharp` comes with Next — no new dependency. Run: node scripts/generate-icons.mts, then commit the output.
// After changing the artwork, bump ICON_VERSION in lib/pwa/icons.ts so browsers and iOS drop the cached icon.
import { writeFile } from "node:fs/promises";

import sharp, { type Sharp } from "sharp";

const SOURCE = "design/icon/muro-icon-source-1024.png";
const source = sharp(SOURCE);
const { width, height } = await source.metadata();
if (width !== 1024 || height !== 1024) throw new Error(`${SOURCE} must be 1024×1024, is ${width}×${height}`);

const png = (image: Sharp) => image.png({ compressionLevel: 9 }).toBuffer();
const resized = (size: number) => png(sharp(SOURCE).resize(size, size, { kernel: "lanczos3" }));

// Full bleed: iOS and launchers draw their own rounded shape over these.
await writeFile("public/icons/icon-192.png", await resized(192));
await writeFile("public/icons/icon-512.png", await resized(512));
await writeFile("public/apple-icon.png", await resized(180));

// Maskable: Muro scaled to 85 % on the artwork's own dark gradient (#26242F → #0E0D14, vertical) so it sits well
// inside the central safe circle (radius 40 % of the width): the face's farthest corner lands at ~173 of 205 px.
// The scaled artwork's own background fades out at the edge (radial mask), so no square seam shows on the
// full-size gradient behind it.
const MASKABLE = 512;
const ART = Math.round(MASKABLE * 0.85);
const gradient = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${MASKABLE}" height="${MASKABLE}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#26242F"/><stop offset="1" stop-color="#0E0D14"/></linearGradient></defs>` +
    `<rect width="${MASKABLE}" height="${MASKABLE}" fill="url(#g)"/></svg>`,
);
const feather = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${ART}" height="${ART}">` +
    `<defs><radialGradient id="f" cx="0.5" cy="0.5" r="0.5">` +
    `<stop offset="0.82" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>` +
    `</radialGradient></defs><rect width="${ART}" height="${ART}" fill="url(#f)"/></svg>`,
);
const art = await sharp(SOURCE)
  .resize(ART, ART, { kernel: "lanczos3" })
  .ensureAlpha()
  .composite([{ input: feather, blend: "dest-in" }])
  .png()
  .toBuffer();
await writeFile(
  "public/icons/icon-maskable-512.png",
  await png(
    sharp(gradient).composite([
      { input: art, left: Math.round((MASKABLE - ART) / 2), top: Math.round((MASKABLE - ART) / 2) },
    ]),
  ),
);

// Favicons: a browser tab draws no shape of its own, so cut rounded corners (transparent) — otherwise the dark
// background reads as a hard square.
const roundedMask = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" rx="230" ry="230"/></svg>`,
);
const rounded = await sharp(SOURCE)
  .ensureAlpha()
  .composite([{ input: roundedMask, blend: "dest-in" }])
  .png()
  .toBuffer();
const favicon = (size: number) => png(sharp(rounded).resize(size, size, { kernel: "lanczos3" }));
const favicon16 = await favicon(16);
const favicon32 = await favicon(32);
await writeFile("public/icons/favicon-16.png", favicon16);
await writeFile("public/icons/favicon-32.png", favicon32);

// favicon.ico with the 16 and 32 px PNGs embedded (ICO allows PNG payloads; every current browser reads them).
const images = [
  { size: 16, data: favicon16 },
  { size: 32, data: favicon32 },
];
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(images.length, 4);
let offset = 6 + 16 * images.length;
const entries = images.map(({ size, data }) => {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size, 0); // width
  entry.writeUInt8(size, 1); // height
  entry.writeUInt8(0, 2); // palette
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // colour planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(data.length, 8); // image size
  entry.writeUInt32LE(offset, 12); // image offset
  offset += data.length;
  return entry;
});
await writeFile("public/favicon.ico", Buffer.concat([header, ...entries, ...images.map(({ data }) => data)]));

console.log("icons written");
