/**
 * Per-placeholder text fitting. Text is converted to outlines here, so the browser
 * preview, the proof PNG and the production PDF all draw exactly the same curves
 * and no printer ever needs the font installed.
 *
 * Fitting order: largest size that fits the box, down to the minimum size, then
 * tighter tracking, and only then is it reported as not fitting.
 */
import type { Font } from "opentype.js";
import type { ProductParams, TextElement, VarRow } from "../types";

export const PT = 25.4 / 72; // one point in mm
const MIN_TRACKING = -40;    // 1/1000 em, tighter than this hurts legibility

export type FontMap = Record<string, Font>;
export interface FittedText { d: string; pt: number; tracking: number; fits: boolean; missing: string[] }

const PLACEHOLDER = /\{\{\s*([\w -]+?)\s*\}\}/g;

export const placeholdersIn = (content: string) => [...content.matchAll(PLACEHOLDER)].map((m) => m[1].toLowerCase());

/** Fills {{name}} style placeholders. Without a row, the bare field name shows so the layout stays visible. */
export function mergeText(content: string, row?: VarRow): string {
  return content.replace(PLACEHOLDER, (_, key: string) => (row ? (row[key.toLowerCase()] ?? "") : key));
}

interface Line { glyphs: { path: string | null; index: number; advance: number; kern: number }[]; units: number; gaps: number }

export function fitText(el: TextElement, font: Font, limits: Pick<ProductParams, "min_font_pt" | "max_font_pt">, row?: VarRow): FittedText {
  const content = mergeText(el.content, row);
  const upm = font.unitsPerEm;
  const missing = new Set<string>();

  const lines: Line[] = content.split("\n").map((raw) => {
    const chars = [...raw];
    const glyphs = chars.map((ch) => {
      const glyph = font.charToGlyph(ch);
      if (glyph.index === 0 && ch.trim()) missing.add(ch);
      return glyph;
    });
    const measured = glyphs.map((g, i) => ({
      path: null, index: g.index, advance: g.advanceWidth ?? 0,
      kern: i < glyphs.length - 1 ? font.getKerningValue(g, glyphs[i + 1]) : 0,
    }));
    return { glyphs: measured, units: measured.reduce((n, g) => n + g.advance + g.kern, 0), gaps: Math.max(0, chars.length - 1) };
  });
  if (!content.trim()) return { d: "", pt: el.maxPt ?? limits.max_font_pt, tracking: el.tracking ?? 0, fits: true, missing: [] };

  // Vertical metrics: cap-height based, so a one-line number fills its box optically.
  const os2 = font.tables.os2 as { sCapHeight?: number } | undefined;
  const cap = (os2?.sCapHeight || font.ascender * 0.72) / upm;
  const hasDescender = /[gjpqy,;Q()]/.test(content);
  const descent = hasDescender ? Math.min(0.26, Math.abs(font.descender / upm)) : 0.02;
  const leading = 1.05 * (cap + 0.26);
  const heightEm = cap + descent + leading * (lines.length - 1);

  const widthEm = (tracking: number) => Math.max(...lines.map((l) => l.units / upm + (l.gaps * tracking) / 1000), 0.001);
  const minPt = Math.max(el.minPt ?? 0, limits.min_font_pt);
  const maxPt = Math.max(minPt, Math.min(el.maxPt ?? Infinity, limits.max_font_pt));
  const wanted = el.tracking ?? 0;

  const sizeFor = (tracking: number) => Math.min(el.w / widthEm(tracking), el.h / heightEm) / PT;
  let tracking = wanted;
  let pt = Math.min(maxPt, sizeFor(tracking));
  if (pt < minPt) {
    // Too long at the minimum size: close the letters up before giving in.
    for (let t = wanted; t >= MIN_TRACKING && pt < minPt; t -= 5) { tracking = t; pt = Math.min(maxPt, sizeFor(t)); }
  }
  const fits = pt >= minPt - 0.01;
  if (!fits) pt = minPt;

  // Lay the glyphs out in mm and bake the rotation into the outlines.
  const em = pt * PT, k = em / upm;
  const top = el.y + (el.h - heightEm * em) / 2;
  const angle = ((el.rot ?? 0) * Math.PI) / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
  const point = (x: number, y: number) => {
    const dx = x - cx, dy = y - cy;
    return `${(cx + dx * cos - dy * sin).toFixed(3)} ${(cy + dx * sin + dy * cos).toFixed(3)}`;
  };
  let d = "";
  lines.forEach((line, n) => {
    const width = (line.units / upm + (line.gaps * tracking) / 1000) * em;
    let x = el.align === "left" ? el.x : el.align === "right" ? el.x + el.w - width : cx - width / 2;
    const baseline = top + (cap + leading * n) * em;
    line.glyphs.forEach((g) => {
      for (const c of font.glyphs.get(g.index).path.commands) {
        const p = (px: number, py: number) => point(x + px * k, baseline - py * k);
        if (c.type === "M") d += `M${p(c.x, c.y)}`;
        else if (c.type === "L") d += `L${p(c.x, c.y)}`;
        else if (c.type === "Q") d += `Q${p(c.x1, c.y1)} ${p(c.x, c.y)}`;
        else if (c.type === "C") d += `C${p(c.x1, c.y1)} ${p(c.x2, c.y2)} ${p(c.x, c.y)}`;
        else d += "Z";
      }
      x += (g.advance + g.kern) * k + (tracking / 1000) * em;
    });
  });
  return { d, pt, tracking, fits, missing: [...missing] };
}
