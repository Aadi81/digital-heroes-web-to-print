/**
 * Places artwork on a drawing of the finished product. Plain SVG strings, so the same
 * mockup renders on the server for fast pages and live in the browser while editing.
 */
import type { Config, DesignDoc, ProductParams, VarRow } from "../types";
import type { FontMap } from "./fit";
import { artworkMarkup, trimPath } from "./svg";

export const STAMP_INKS: Record<string, string> = { black: "#23262B", blue: "#1F47B5", red: "#C3281F" };

export interface MockupInput {
  uid: string; doc: DesignDoc; config: Config; params: ProductParams; fonts: FontMap; row?: VarRow;
  href?: (path: string) => string | undefined; title?: string;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function mockupSvg({ uid, doc, config, params, fonts, row, href = () => undefined, title }: MockupInput): string {
  const { w, h } = config, u = Math.max(w, h) / 100; // u: one percent of the longest side
  const material = params.materials.find((m) => m.id === config.material) ?? params.materials[0];
  const ink = params.mockup === "stamp" ? STAMP_INKS[config.options.ink] ?? STAMP_INKS.black : null;
  const art = ink ? { ...doc, elements: doc.elements.map((el) => (el.type === "image" ? el : { ...el, color: ink })) } : doc;
  const trim = trimPath(config), clip = `clip-${uid}`, sheen = `sheen-${uid}`;
  const shadow = (dx: number, dy: number, o = 0.16) => `<path d="${trim}" transform="translate(${dx * u} ${dy * u})" fill="#15171A" fill-opacity="${o}"/>`;
  const face = `<g clip-path="url(#${clip})"><path d="${trim}" fill="${material.colour}"/>${artworkMarkup(art, config, params, fonts, href, row)}</g>`;
  const defs = `<defs><clipPath id="${clip}"><path d="${trim}"/></clipPath><linearGradient id="${sheen}" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient></defs>`;
  const gloss = (o = 1) => `<path d="${trim}" fill="url(#${sheen})" opacity="${o}"/>`;
  const dot = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  let box = [-10 * u, -10 * u, w + 20 * u, h + 20 * u], body = "";

  switch (params.mockup) {
    case "label": {
      const g = 7 * u;
      body = `<rect x="${-g}" y="${-g + 1.5 * u}" width="${w + 2 * g}" height="${h + 2 * g}" rx="${2 * u}" fill="#15171A" fill-opacity=".12"/>` +
        `<rect x="${-g}" y="${-g}" width="${w + 2 * g}" height="${h + 2 * g}" rx="${2 * u}" fill="#D9DEE3"/>${shadow(0.6, 0.9)}${face}${gloss(0.35)}`;
      break;
    }
    case "bib": {
      const r = 1.5 * u, i = 4.2 * u;
      body = shadow(1, 1.8) + face + `<g clip-path="url(#${clip})"><path d="M${w * 0.34} 0L${w * 0.37} ${h}L${w * 0.44} ${h}L${w * 0.4} 0Z" fill="#000" fill-opacity=".035"/><path d="M${w * 0.7} 0L${w * 0.67} ${h}L${w * 0.72} ${h}L${w * 0.76} 0Z" fill="#fff" fill-opacity=".12"/></g>` +
        [[i, i], [w - i, i], [i, h - i], [w - i, h - i]].map(([x, y]) => dot(x, y, r * 1.5, "#C6CBD1") + dot(x, y, r, "#5B616A")).join("");
      break;
    }
    case "mtb": {
      const y = 7 * u, bar = 7 * u;
      const tie = (x: number) => `<rect x="${x - 1.1 * u}" y="${1.2 * u}" width="${2.2 * u}" height="${5 * u}" rx="${u}" fill="#15171A"/>`;
      box = [-16 * u, -10 * u, w + 32 * u, h + 20 * u];
      body = `<rect x="${-14 * u}" y="${y - bar / 2 - 3 * u}" width="${w + 28 * u}" height="${bar}" rx="${bar / 2}" fill="#3A4149"/><rect x="${-14 * u}" y="${y - bar / 2 - 2.2 * u}" width="${w + 28 * u}" height="${1.4 * u}" rx="${0.7 * u}" fill="#fff" fill-opacity=".18"/>` +
        shadow(1, 2, 0.2) + face + gloss(0.3) + tie(w * 0.2) + tie(w * 0.8);
      break;
    }
    case "stamp": {
      // The impression on paper, with the stamp lifted off above it.
      const bw = w * 0.92, bx = w * 0.04, top = -44 * u;
      box = [-14 * u, top - 4 * u, w + 28 * u, h + 58 * u];
      const pad = 9 * u;
      body = `<rect x="${-pad}" y="${-pad}" width="${w + 2 * pad}" height="${h + 2 * pad}" fill="#15171A" fill-opacity=".1" transform="translate(${u} ${1.4 * u})"/><rect x="${-pad}" y="${-pad}" width="${w + 2 * pad}" height="${h + 2 * pad}" fill="#F3F1EA"/>` +
        `<g opacity=".93">${artworkMarkup(art, config, params, fonts, href, row)}</g>` +
        `<rect x="${bx}" y="${top + 16 * u}" width="${bw}" height="${15 * u}" rx="${2 * u}" fill="#2B3036"/><rect x="${bx}" y="${top + 28.5 * u}" width="${bw}" height="${3.4 * u}" fill="${ink}"/>` +
        `<path d="M${w / 2 - 17 * u} ${top + 16 * u}V${top + 8 * u}Q${w / 2 - 17 * u} ${top} ${w / 2 - 8 * u} ${top}H${w / 2 + 8 * u}Q${w / 2 + 17 * u} ${top} ${w / 2 + 17 * u} ${top + 8 * u}V${top + 16 * u}Z" fill="#3E454D"/><rect x="${w / 2 - 12 * u}" y="${top + 3 * u}" width="${24 * u}" height="${2 * u}" rx="${u}" fill="#fff" fill-opacity=".2"/>`;
      break;
    }
    case "trophy": {
      const m = 10 * u, bw = w + 2 * m, cx = w / 2, cup = 78 * u, base = config.options.base === "walnut" ? "#6B4528" : "#1C1F23";
      const metal = config.material === "steel" ? ["#C9CED3", "#E9ECEF", "#9AA1A8"] : ["#D9B45B", "#F1DA97", "#A98232"];
      box = [-m - 8 * u, -cup - m - 6 * u, bw + 16 * u, h + cup + 3 * m + 6 * u];
      const y0 = -m, t = y0 - cup;
      body = `<ellipse cx="${cx}" cy="${h + m + 2 * u}" rx="${bw / 2 + 3 * u}" ry="${3 * u}" fill="#15171A" fill-opacity=".16"/>` +
        `<path d="M${cx - 22 * u} ${t + 8 * u}H${cx - 36 * u}Q${cx - 38 * u} ${t + 34 * u} ${cx - 15 * u} ${t + 40 * u}M${cx + 22 * u} ${t + 8 * u}H${cx + 36 * u}Q${cx + 38 * u} ${t + 34 * u} ${cx + 15 * u} ${t + 40 * u}" fill="none" stroke="${metal[2]}" stroke-width="${4 * u}"/>` +
        `<path d="M${cx - 27 * u} ${t}H${cx + 27 * u}Q${cx + 27 * u} ${t + 46 * u} ${cx + 5 * u} ${t + 52 * u}V${y0 - 10 * u}L${cx + 18 * u} ${y0}H${cx - 18 * u}L${cx - 5 * u} ${y0 - 10 * u}V${t + 52 * u}Q${cx - 27 * u} ${t + 46 * u} ${cx - 27 * u} ${t}Z" fill="${metal[0]}"/>` +
        `<path d="M${cx - 19 * u} ${t + 4 * u}H${cx - 9 * u}Q${cx - 9 * u} ${t + 34 * u} ${cx - 3 * u} ${t + 46 * u}Q${cx - 18 * u} ${t + 38 * u} ${cx - 19 * u} ${t + 4 * u}Z" fill="${metal[1]}" fill-opacity=".8"/><rect x="${cx - 29 * u}" y="${t - 3 * u}" width="${58 * u}" height="${4.5 * u}" rx="${2 * u}" fill="${metal[2]}"/>` +
        `<rect x="${-m}" y="${y0}" width="${bw}" height="${h + 2 * m}" rx="${1.5 * u}" fill="${base}"/><rect x="${-m}" y="${y0}" width="${bw}" height="${2 * u}" fill="#fff" fill-opacity=".13"/>${face}${gloss(0.55)}`;
      break;
    }
    case "laser": {
      const thick = `<path d="${trim}" transform="translate(0 ${1.8 * u})" fill="#3A2417" fill-opacity=".78"/>`;
      const fixings = config.options.holes === "standoffs" ? [[0.045, 0.5], [0.955, 0.5]].map(([x, y]) => dot(w * x, h * y, 1.4 * u, "#8E969E") + dot(w * x - 0.3 * u, h * y - 0.3 * u, 0.7 * u, "#E9ECEF")).join("") : "";
      const ribbon = config.options.ribbon === "plain" ? `<path d="M${w / 2 - 6 * u} ${2 * u}L${w / 2 - 22 * u} ${-34 * u}H${w / 2 - 10 * u}L${w / 2} ${-8 * u}L${w / 2 + 10 * u} ${-34 * u}H${w / 2 + 22 * u}L${w / 2 + 6 * u} ${2 * u}Z" fill="#D6006C"/>` : "";
      if (ribbon) box = [-10 * u, -36 * u, w + 20 * u, h + 46 * u];
      body = ribbon + shadow(1.2, 3.4, 0.18) + thick + face + gloss(0.4) + fixings;
      break;
    }
  }
  const label = title ? ` role="img" aria-label="${esc(title)}"` : ' aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.map((n) => +n.toFixed(2)).join(" ")}" preserveAspectRatio="xMidYMid meet"${label}>${defs}${body}</svg>`;
}

/** A stand-in row so placeholders show something believable before a CSV is added. */
export const SAMPLE_ROW: VarRow = { number: "247", name: "Alex Moreno", batch: "014", date: "Mar 2027" };
