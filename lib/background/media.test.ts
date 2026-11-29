import { describe, expect, it } from "vitest";

import { brightestSpot, fitWithin, sniffMatchesDeclared, sniffMedia } from "@/lib/background/media";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((part) => (typeof part === "string" ? [...part].map((c) => c.charCodeAt(0)) : part)));

describe("sniffMedia", () => {
  it("recognises JPEG", () => {
    expect(sniffMedia(bytes([0xff, 0xd8, 0xff, 0xe0, 0, 16], "JFIF"))).toBe("image/jpeg");
  });

  it("tells MP4 from QuickTime by the ftyp brand", () => {
    expect(sniffMedia(bytes([0, 0, 0, 32], "ftyp", "isom", [0, 0, 2, 0]))).toBe("video/mp4");
    expect(sniffMedia(bytes([0, 0, 0, 28], "ftyp", "mp42", [0, 0, 0, 0]))).toBe("video/mp4");
    // iPhone camera .mov
    expect(sniffMedia(bytes([0, 0, 0, 20], "ftyp", "qt  ", [0, 0, 0, 0]))).toBe("video/quicktime");
  });

  it("recognises an old QuickTime file without ftyp", () => {
    expect(sniffMedia(bytes([0, 0, 0, 8], "wide", [0, 0, 0, 0]))).toBe("video/quicktime");
    expect(sniffMedia(bytes([0, 0, 1, 0], "moov", [0, 0, 0, 0]))).toBe("video/quicktime");
  });

  it("rejects everything else", () => {
    expect(sniffMedia(bytes([0x89], "PNG", [13, 10, 26, 10, 0, 0, 0, 0]))).toBeNull();
    expect(sniffMedia(bytes("<html><body>xx"))).toBeNull();
    expect(sniffMedia(bytes([0xff, 0xd8]))).toBeNull();
  });
});

describe("sniffMatchesDeclared", () => {
  it("needs a JPEG for a photo and a video container for a video", () => {
    expect(sniffMatchesDeclared("image/jpeg", "image/jpeg")).toBe(true);
    expect(sniffMatchesDeclared("video/quicktime", "video/mp4")).toBe(true);
    expect(sniffMatchesDeclared("video/mp4", "video/quicktime")).toBe(true);
    expect(sniffMatchesDeclared("image/jpeg", "video/mp4")).toBe(false);
    expect(sniffMatchesDeclared("video/mp4", "image/jpeg")).toBe(false);
    expect(sniffMatchesDeclared(null, "image/jpeg")).toBe(false);
  });
});

describe("brightestSpot", () => {
  it("picks the pixel that reads brightest, weighting green the most", () => {
    const pixels = new Uint8ClampedArray([0, 0, 255, 255, 10, 200, 10, 255, 250, 20, 20, 255]);
    expect(brightestSpot(pixels)).toEqual({ r: 10, g: 200, b: 10 });
  });

  it("is black for an empty frame", () => {
    expect(brightestSpot(new Uint8ClampedArray())).toEqual({ r: 0, g: 0, b: 0 });
  });
});

describe("fitWithin", () => {
  it("scales the long edge down and never up", () => {
    expect(fitWithin(4032, 3024, 3840)).toEqual({ width: 3840, height: 2880 });
    expect(fitWithin(3024, 4032, 3840)).toEqual({ width: 2880, height: 3840 });
    expect(fitWithin(1280, 720, 3840)).toEqual({ width: 1280, height: 720 });
  });
});
