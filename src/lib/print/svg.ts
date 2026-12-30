/** Draws a design. Shared by the live preview and the server, which is what makes proofs trustworthy. */
import type { Background, Config, DesignDoc, DesignElement, ProductParams, VarRow } from "../types";
import { fitText, type FontMap } from "./fit";
import { cornerRadius, corners } from "./geometry";
import { placeUpload } from "./upload";

const n = (v: number) => +v.toFixed(3);
const HEX = /^#[0-9a-f]{6}$/i;
const safeColour = (c: string) => (HEX.test(c) ? c : "#000000");

/** The outline that gets cut. */
export function trimPath(config: Pick<Config, "w" | "h" | "shape">, grow = 0): string {
  const x = -grow, y = -grow, w = config.w + 2 * grow, h = config.h + 2 * grow;
  if (config.shape === "circle") return ellipsePath(x, y, w, h);
  if (config.shape === "rect") return `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}Z`;
  const r = cornerRadius(config.w, config.h) + grow, c = r * 0.5523;
  const [x2, y2] = [x + w, y + h];
  return `M${n(x + r)} ${n(y)}L${n(x2 - r)} ${n(y)}C${n(x2 - r + c)} ${n(y)} ${n(x2)} ${n(y + r - c)} ${n(x2)} ${n(y + r)}` +
    `L${n(x2)} ${n(y2 - r)}C${n(x2)} ${n(y2 - r + c)} ${n(x2 - r + c)} ${n(y2)} ${n(x2 - r)} ${n(y2)}` +
    `L${n(x + r)} ${n(y2)}C${n(x + r - c)} ${n(y2)} ${n(x)} ${n(y2 - r + c)} ${n(x)} ${n(y2 - r)}` +
    `L${n(x)} ${n(y + r)}C${n(x)} ${n(y + r - c)} ${n(x + r - c)} ${n(y)} ${n(x + r)} ${n(y)}Z`;
}

function ellipsePath(x: number, y: number, w: number, h: number, rotate: (x: number, y: number) => [number, number] = (a, b) => [a, b]) {
  const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, k = 0.5523;
  const p = (px: number, py: number) => rotate(px, py).map(n).join(" ");
  return `M${p(cx - rx, cy)}C${p(cx - rx, cy - ry * k)} ${p(cx - rx * k, cy - ry)} ${p(cx, cy - ry)}` +
    `C${p(cx + rx * k, cy - ry)} ${p(cx + rx, cy - ry * k)} ${p(cx + rx, cy)}` +
    `C${p(cx + rx, cy + ry * k)} ${p(cx + rx * k, cy + ry)} ${p(cx, cy + ry)}` +
    `C${p(cx - rx * k, cy + ry)} ${p(cx - rx, cy + ry * k)} ${p(cx - rx, cy)}Z`;
}

/** Background fills always run out to the bleed edge. */
export function backgroundPaths(bg: Background, w: number, h: number, bleed: number): { d: string; color: string }[] {
  if (bg.style === "none") return [];
  const l = -bleed, t = -bleed, r = w + bleed, b = h + bleed;
  const rect = (y1: number, y2: number) => `M${n(l)} ${n(y1)}L${n(r)} ${n(y1)}L${n(r)} ${n(y2)}L${n(l)} ${n(y2)}Z`;
  const paths = [{ d: rect(t, b), color: safeColour(bg.a) }];
  const ratio = Math.min(0.9, Math.max(0.05, bg.ratio || 0.25));
  if (bg.style === "header") paths.push({ d: rect(t, h * ratio), color: safeColour(bg.b) });
  if (bg.style === "footer") paths.push({ d: rect(h * (1 - ratio), b), color: safeColour(bg.b) });
  if (bg.style === "diagonal")
    paths.push({ d: `M${n(l)} ${n(b)}L${n(l)} ${n(h * (1 - ratio * 0.15))}L${n(r)} ${n(h * (1 - ratio))}L${n(r)} ${n(b)}Z`, color: safeColour(bg.b) });
  return paths;
}

export type DrawOp =
  | { kind: "path"; id: string; d: string; color: string }
  | { kind: "image"; id: string; path: string; x: number; y: number; w: number; h: number; rot: number };

/** Turns the design into a flat list of outlines and images. The PDF writer consumes the same list. */
export function drawOps(
  doc: DesignDoc, config: Config, params: Pick<ProductParams, "min_font_pt" | "max_font_pt" | "bleed_mm">, fonts: FontMap, row?: VarRow): DrawOp[] {
  const upload: DrawOp[] = doc.upload && config
    ? [{ kind: "image", id: "upload", path: doc.upload.preview, rot: 0, ...placeUpload(doc.upload, config, params.bleed_mm).rect }] : [];
  return upload.concat(doc.elements.flatMap((el: DesignElement): DrawOp[] => {
    if (el.type === "image") return [{ kind: "image", id: el.id, path: el.path, x: el.x, y: el.y, w: el.w, h: el.h, rot: el.rot ?? 0 }];
    if (el.type === "text") {
      const font = fonts[el.font];
      return font ? [{ kind: "path", id: el.id, d: fitText(el, font, params, row).d, color: safeColour(el.color) }] : [];
    }
    if (el.shape === "rect") return [{ kind: "path", id: el.id, color: safeColour(el.color), d: `M${corners(el).map((p) => p.map(n).join(" ")).join("L")}Z` }];
    const a = ((el.rot ?? 0) * Math.PI) / 180, cx = el.x + el.w / 2, cy = el.y + el.h / 2;
    const turn = (x: number, y: number): [number, number] => [
      cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)];
    return [{ kind: "path", id: el.id, color: safeColour(el.color), d: ellipsePath(el.x, el.y, el.w, el.h, turn) }];
  }));
}

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Inner SVG markup for a design, without the outer <svg>. `href` resolves a storage path to a URL. */
export function artworkMarkup(
  doc: DesignDoc, config: Config, params: Pick<ProductParams, "min_font_pt" | "max_font_pt" | "bleed_mm">,
  fonts: FontMap, href: (path: string) => string | undefined, row?: VarRow,
): string {
  const back = backgroundPaths(doc.background, config.w, config.h, params.bleed_mm).map((p) => `<path d="${p.d}" fill="${p.color}"/>`);
  const front = drawOps(doc, config, params, fonts, row).map((op) => {
    if (op.kind === "path") return op.d ? `<path d="${op.d}" fill="${op.color}"/>` : "";
    const src = href(op.path);
    if (!src) return "";
    const turn = op.rot ? ` transform="rotate(${n(op.rot)} ${n(op.x + op.w / 2)} ${n(op.y + op.h / 2)})"` : "";
    return `<image href="${attr(src)}" x="${n(op.x)}" y="${n(op.y)}" width="${n(op.w)}" height="${n(op.h)}" preserveAspectRatio="none"${turn}/>`;
  });
  return back.join("") + front.join("");
}
