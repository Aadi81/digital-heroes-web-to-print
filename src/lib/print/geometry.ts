/**
 * Print-area geometry. One rule set decides what is producible, used by the
 * designer while dragging and by the server before anything is saved.
 */
import type { Config, DesignElement, ProductParams, Shape } from "../types";

export interface Rect { x: number; y: number; w: number; h: number }
export interface PrintArea extends Rect { shape: Shape }

const EPS = 0.02; // mm, absorbs rounding

export function printArea(config: Config, params: Pick<ProductParams, "safe_mm">): PrintArea {
  const s = params.safe_mm;
  return { x: s, y: s, w: config.w - 2 * s, h: config.h - 2 * s, shape: config.shape };
}

/** Corner radius of the "rounded" shape, in mm. */
export const cornerRadius = (w: number, h: number) => Math.min(w, h) * 0.08;

export function corners(el: Rect & { rot?: number }): [number, number][] {
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
  const a = ((el.rot ?? 0) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sy]) => {
    const dx = (sx * el.w) / 2, dy = (sy * el.h) / 2;
    return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
  });
}

/** True when every corner of the (possibly rotated) element is inside the print area. */
export function isInside(el: Rect & { rot?: number }, area: PrintArea): boolean {
  const cx = area.x + area.w / 2, cy = area.y + area.h / 2;
  return corners(el).every(([x, y]) => {
    if (area.shape === "circle") {
      const nx = (x - cx) / (area.w / 2 + EPS), ny = (y - cy) / (area.h / 2 + EPS);
      return nx * nx + ny * ny <= 1;
    }
    return x >= area.x - EPS && x <= area.x + area.w + EPS && y >= area.y - EPS && y <= area.y + area.h + EPS;
  });
}

/** Moves from a valid position towards `to`, stopping at the edge and sliding along it. */
export function constrainMove<T extends Rect & { rot?: number }>(from: T, to: { x: number; y: number }, area: PrintArea): T {
  const target = { ...from, x: to.x, y: to.y };
  if (isInside(target, area)) return target;
  if (!isInside(from, area)) return from;
  const furthest = (start: T, dx: number, dy: number): T => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      if (isInside({ ...start, x: start.x + dx * mid, y: start.y + dy * mid }, area)) lo = mid; else hi = mid;
    }
    return { ...start, x: start.x + dx * lo, y: start.y + dy * lo };
  };
  const dx = to.x - from.x, dy = to.y - from.y;
  const alongX = furthest(furthest(from, dx, 0), 0, dy);
  const alongY = furthest(furthest(from, 0, dy), dx, 0);
  const miss = (e: T) => (e.x - to.x) ** 2 + (e.y - to.y) ** 2;
  return miss(alongX) <= miss(alongY) ? alongX : alongY;
}

/** Applies a resize or rotation only as far as it stays producible. */
export function constrainTransform<T extends Rect & { rot?: number }>(from: T, to: T, area: PrintArea): T {
  if (isInside(to, area)) return to;
  if (!isInside(from, area)) return from;
  const mix = (t: number): T => ({
    ...to, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, w: from.w + (to.w - from.w) * t,
    h: from.h + (to.h - from.h) * t, rot: (from.rot ?? 0) + ((to.rot ?? 0) - (from.rot ?? 0)) * t,
  });
  let lo = 0, hi = 1;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (isInside(mix(mid), area)) lo = mid; else hi = mid; }
  return mix(lo);
}

/** Shrinks an element around the centre of the area until it fits. */
export function pullInside<T extends Rect & { rot?: number }>(el: T, area: PrintArea): T {
  if (isInside(el, area)) return el;
  const cx = area.x + area.w / 2, cy = area.y + area.h / 2;
  const ex = el.x + el.w / 2, ey = el.y + el.h / 2;
  for (let t = 1; t >= 0.02; t -= 0.02) {
    const w = el.w * t, h = el.h * t;
    const x = cx + (ex - cx) * t - w / 2, y = cy + (ey - cy) * t - h / 2;
    const next = { ...el, x, y, w, h };
    if (isInside(next, area)) return next;
  }
  return { ...el, x: cx - 1, y: cy - 1, w: 2, h: 2, rot: 0 };
}

/** Turns template fractions into mm for a concrete size. */
export function placeTemplate(elements: DesignElement[], area: PrintArea, newId: () => string): DesignElement[] {
  return elements.map((el) =>
    pullInside({ ...el, id: newId(), x: area.x + el.x * area.w, y: area.y + el.y * area.h, w: el.w * area.w, h: el.h * area.h }, area));
}

/** Re-flows finished artwork when the customer changes the product size. */
export function rescale(elements: DesignElement[], from: PrintArea, to: PrintArea): DesignElement[] {
  const sx = to.w / from.w, sy = to.h / from.h, s = Math.min(sx, sy);
  return elements.map((el) => {
    const keep = el.type === "image" || el.rot; // never stretch logos or skew rotated items
    const w = el.w * (keep ? s : sx), h = el.h * (keep ? s : sy);
    const cx = to.x + (el.x + el.w / 2 - from.x) * sx, cy = to.y + (el.y + el.h / 2 - from.y) * sy;
    return pullInside({ ...el, w, h, x: cx - w / 2, y: cy - h / 2 }, to);
  });
}
