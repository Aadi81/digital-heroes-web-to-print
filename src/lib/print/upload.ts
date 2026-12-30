/** Decides how a finished file sits on the product. It is never stretched. */
import type { Check, Config, UploadedArtwork } from "../types";
import type { Rect } from "./geometry";

const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;

export function placeUpload(file: UploadedArtwork, config: Config, bleed: number): { rect: Rect; check: Check } {
  const trim: Rect = { x: 0, y: 0, w: config.w, h: config.h };
  const full: Rect = { x: -bleed, y: -bleed, w: config.w + 2 * bleed, h: config.h + 2 * bleed };
  const check = (level: Check["level"], detail: string): Check => ({ level, label: "Artwork size", detail });

  if (file.mmW && file.mmH) {
    if (near(file.mmW, full.w, 1) && near(file.mmH, full.h, 1)) return { rect: full, check: check("ok", bleed ? "The file matches the size including bleed." : "The file matches the product size.") };
    if (near(file.mmW, trim.w, 1) && near(file.mmH, trim.h, 1))
      return { rect: trim, check: check("warn", `The file matches the finished size but has no bleed. Add ${bleed} mm on each side to avoid white edges.`) };
  }
  const ratio = (file.mmW ?? file.pxW) / (file.mmH ?? file.pxH);
  for (const box of [full, trim]) {
    const boxRatio = box.w / box.h;
    if (Math.abs(ratio / boxRatio - 1) < 0.02) {
      // Same proportions: scale to cover the bleed, keeping the aspect ratio exact.
      const w = Math.max(full.w, full.h * ratio), h = w / ratio;
      return { rect: { x: config.w / 2 - w / 2, y: config.h / 2 - h / 2, w, h }, check: check("ok", `Scaled to ${config.w} × ${config.h} mm.`) };
    }
  }
  const w = Math.min(trim.w, trim.h * ratio), h = w / ratio;
  return {
    rect: { x: config.w / 2 - w / 2, y: config.h / 2 - h / 2, w, h },
    check: check("warn", `The file's proportions differ from ${config.w} × ${config.h} mm, so it is centred with a border.`),
  };
}
