/**
 * Builds supabase/migrations/20261230000002_seed_catalogue.sql and supabase/setup.sql.
 * Edit the catalogue here, then run: node scripts/build-seed.mjs
 * Prices below are at the first release's level. Migration 20261231000001 converts them to paise (x 40) and sets GST.
 * Template and gallery positions are fractions (0-1) of the print area, so they fit any size.
 */
import { readFileSync, writeFileSync } from "node:fs";

const text = (content, x, y, w, h, font, color, o = {}) => ({ type: "text", content, x, y, w, h, font, color, align: "center", ...o });
const box = (x, y, w, h, color, o = {}) => ({ type: "shape", shape: "rect", x, y, w, h, color, ...o });
const oval = (x, y, w, h, color, o = {}) => ({ type: "shape", shape: "ellipse", x, y, w, h, color, ...o });
const bg = (style, a, b = a, ratio = 0.25) => ({ style, a, b, ratio });
const opt = (id, name, ...choices) => ({ id, name, choices: choices.map(([cid, cname, add]) => ({ id: cid, name: cname, add_pence: add })) });
const mat = (id, name, factor, colour, note) => ({ id, name, factor, colour, note });

const divisions = [
  ["labels", "Labels & stickers", "Any size, any shape, kiss-cut on a sheet or roll."],
  ["race-numbers", "Race & event numbers", "Every runner's own number and name, from one CSV."],
  ["mtb-boards", "MTB boards", "Number boards that survive mud, rain and tree roots."],
  ["stamps", "Stamps", "Self-inking stamps, cut from your own artwork."],
  ["trophies", "Trophies", "Engraved plates and awards for club nights and finals."],
  ["laser-cut", "Laser-cut work", "Birch, acrylic and leather, cut and engraved to size."],
];

const FULL = ["#15171A", "#FFFFFF", "#D6006C", "#0057B8", "#00843D", "#F2B705", "#E4572E", "#5B2A86", "#7A8089"];

export const products = [
  {
    slug: "custom-labels", division: "labels", name: "Custom labels", code: "Label",
    blurb: "Product, jar and shipping labels at the exact size you need.",
    params: {
      size: { min_w: 20, max_w: 300, min_h: 20, max_h: 300, step: 1, presets: [["Jar", 80, 50], ["Bottle", 90, 120], ["Round 60", 60, 60], ["Shipping", 150, 100]] },
      shapes: ["rounded", "rect", "circle"],
      materials: [mat("white-vinyl", "White vinyl", 1, "#FFFFFF", "Waterproof, wipes clean"), mat("kraft", "Kraft paper", 0.9, "#C9A27A", "Uncoated, warm brown"), mat("clear", "Clear film", 1.25, "#EAF1F4", "No-label look on glass")],
      options: [opt("finish", "Finish", ["matt", "Matt", 0], ["gloss", "Gloss", 0], ["soft", "Soft-touch laminate", 3])],
      bleed_mm: 2, safe_mm: 2, dpi: 400, min_font_pt: 5, max_font_pt: 300, inks: FULL, colour_mode: "full", mockup: "label", variable_data: true,
    },
    price: { setup: 500, base: 3, area: 0.25, min: 10 },
    tiers: [[100, 10], [250, 18], [500, 26], [1000, 35], [5000, 48]],
    templates: [
      ["Hot sauce", { background: bg("solid", "#D6006C"), elements: [text("NO. 7", 0.08, 0.06, 0.84, 0.14, "plex-mono", "#FFFFFF", { tracking: 80 }), text("Scotch\nBonnet", 0.04, 0.22, 0.92, 0.5, "dm-serif", "#FFFFFF"), text("FERMENTED CHILLI SAUCE", 0.08, 0.78, 0.84, 0.12, "poppins-semibold", "#FFFFFF", { tracking: 60 })] }],
      ["Maker's mark", { background: bg("header", "#FFFFFF", "#15171A", 0.34), elements: [text("SMALL BATCH", 0.06, 0.05, 0.88, 0.2, "bebas", "#FFFFFF", { tracking: 120 }), text("Oat & Honey", 0.05, 0.38, 0.9, 0.32, "yellowtail", "#15171A"), text("Batch {{batch}}   Best before {{date}}", 0.06, 0.78, 0.88, 0.12, "plex-mono", "#15171A")] }],
      ["Blank", { background: bg("solid", "#FFFFFF"), elements: [text("Your text", 0.1, 0.35, 0.8, 0.3, "archivo-black", "#15171A")] }],
    ],
  },
  {
    slug: "die-cut-stickers", division: "labels", name: "Die-cut stickers", code: "Sticker",
    blurb: "Thick vinyl stickers for laptops, helmets and shop windows.",
    params: {
      size: { min_w: 30, max_w: 200, min_h: 30, max_h: 200, step: 1, presets: [["Small round", 50, 50], ["Large round", 90, 90], ["Bumper", 200, 60]] },
      shapes: ["circle", "rounded", "rect"],
      materials: [mat("vinyl", "Laminated vinyl", 1, "#FFFFFF", "Five years outdoors"), mat("holo", "Holographic", 1.6, "#DCE6F5", "Shifts colour in light")],
      options: [opt("backing", "Backing", ["plain", "Plain", 0], ["split", "Split back, easy peel", 2])],
      bleed_mm: 3, safe_mm: 3, dpi: 400, min_font_pt: 5, max_font_pt: 400, inks: FULL, colour_mode: "full", mockup: "label", variable_data: false,
    },
    price: { setup: 800, base: 12, area: 0.6, min: 10 },
    tiers: [[100, 12], [250, 20], [500, 30], [1000, 40]],
    templates: [
      ["Club badge", { background: bg("solid", "#0057B8"), elements: [text("EST. 2019", 0.28, 0.14, 0.44, 0.09, "poppins-semibold", "#FFFFFF", { tracking: 100 }), text("PEDAL\nCLUB", 0.13, 0.27, 0.74, 0.42, "archivo-black", "#F2B705"), text("Sundays, any weather", 0.24, 0.75, 0.52, 0.09, "poppins", "#FFFFFF")] }],
      ["Blank", { background: bg("solid", "#F2B705"), elements: [text("HELLO", 0.18, 0.35, 0.64, 0.3, "archivo-black", "#15171A")] }],
    ],
  },
  {
    slug: "race-bibs", division: "race-numbers", name: "Race bibs", code: "RaceBib",
    blurb: "Tear-proof bibs with a different number and name on every one.",
    params: {
      size: { min_w: 120, max_w: 260, min_h: 100, max_h: 240, step: 1, presets: [["Standard", 210, 200], ["A5 landscape", 210, 148], ["Kids", 150, 120]] },
      shapes: ["rect", "rounded"],
      materials: [mat("tyvek", "Tyvek", 1, "#FFFFFF", "Tear-proof and waterproof"), mat("recycled", "Recycled synthetic", 1.15, "#F6F5EF", "Same strength, less new plastic")],
      options: [opt("fixing", "Fixings", ["none", "None", 0], ["pins", "4 safety pins", 6], ["clips", "Bib clips", 45])],
      bleed_mm: 3, safe_mm: 10, dpi: 300, min_font_pt: 14, max_font_pt: 700, inks: FULL, colour_mode: "full", mockup: "bib", variable_data: true,
    },
    price: { setup: 1200, base: 45, area: 0.12, min: 1 },
    tiers: [[100, 10], [250, 16], [500, 24], [1000, 32]],
    templates: [
      ["City 10K", { background: bg("header", "#FFFFFF", "#D6006C", 0.24), elements: [text("HARBOUR CITY 10K", 0, -0.01, 1, 0.13, "bebas", "#FFFFFF", { tracking: 60 }), text("{{number}}", 0, 0.24, 1, 0.52, "archivo-black", "#15171A"), text("{{name}}", 0.04, 0.82, 0.92, 0.16, "poppins-semibold", "#15171A")] }],
      ["Night run", { background: bg("solid", "#15171A"), elements: [text("{{number}}", 0, 0.12, 1, 0.56, "bebas", "#F2B705"), box(0, 0.72, 1, 0.012, "#F2B705"), text("{{name}}", 0, 0.77, 0.62, 0.17, "poppins-semibold", "#FFFFFF", { align: "left" }), text("NIGHT RUN", 0.66, 0.79, 0.34, 0.13, "bebas", "#F2B705", { align: "right" })] }],
      ["Plain number", { background: bg("solid", "#FFFFFF"), elements: [text("{{number}}", 0, 0.15, 1, 0.7, "archivo-black", "#15171A")] }],
    ],
  },
  {
    slug: "mtb-number-boards", division: "mtb-boards", name: "MTB number boards", code: "MTBBoard",
    blurb: "Corrugated handlebar boards with cable-tie slots.",
    params: {
      size: { min_w: 120, max_w: 240, min_h: 120, max_h: 260, step: 1, presets: [["Enduro", 170, 190], ["XC", 150, 150], ["Downhill", 200, 230]] },
      shapes: ["rounded"],
      materials: [mat("corrugated", "2 mm fluted board", 1, "#FFFFFF", "Light and stiff"), mat("solid-pp", "Solid polypropylene", 1.4, "#FFFFFF", "Season-long use")],
      options: [opt("ties", "Cable ties", ["none", "None", 0], ["four", "4 ties", 12])],
      bleed_mm: 3, safe_mm: 14, dpi: 300, min_font_pt: 16, max_font_pt: 800, inks: FULL, colour_mode: "full", mockup: "mtb", variable_data: true,
    },
    price: { setup: 1000, base: 140, area: 0.35, min: 1 },
    tiers: [[25, 5], [100, 12], [250, 18], [500, 25]],
    templates: [
      ["Enduro", { background: bg("footer", "#FFFFFF", "#00843D", 0.3), elements: [text("GREENWOOD ENDURO", 0, 0.01, 1, 0.12, "bebas", "#15171A", { tracking: 40 }), text("{{number}}", 0, 0.16, 1, 0.52, "archivo-black", "#15171A"), text("{{name}}", 0, 0.8, 1, 0.15, "poppins-semibold", "#FFFFFF")] }],
      ["Downhill", { background: bg("diagonal", "#F2B705", "#15171A", 0.42), elements: [text("DH", 0, 0.02, 0.3, 0.16, "black-stencil", "#15171A", { align: "left" }), text("{{number}}", 0, 0.22, 1, 0.42, "archivo-black", "#15171A"), text("{{name}}", 0.3, 0.84, 0.7, 0.13, "poppins-semibold", "#FFFFFF", { align: "right" })] }],
    ],
  },
  {
    slug: "self-inking-stamps", division: "stamps", name: "Self-inking stamps", code: "Stamp",
    blurb: "Up to 10,000 clean impressions before a new pad.",
    params: {
      size: { min_w: 20, max_w: 100, min_h: 10, max_h: 70, step: 1, presets: [["Address", 60, 25], ["Round 40", 40, 40], ["Office", 70, 40]] },
      shapes: ["rect", "circle"],
      materials: [mat("standard", "Standard body", 1, "#FBFAF7", "Everyday desk use"), mat("heavy", "Metal-core body", 1.45, "#FBFAF7", "Warehouse use")],
      options: [opt("ink", "Ink pad", ["black", "Black", 0], ["blue", "Blue", 0], ["red", "Red", 0])],
      bleed_mm: 0, safe_mm: 1, dpi: 1200, min_font_pt: 6, max_font_pt: 120, inks: ["#15171A"], colour_mode: "mono", mockup: "stamp", variable_data: false,
    },
    price: { setup: 0, base: 1100, area: 28, min: 1 },
    tiers: [[10, 8], [25, 12], [100, 20]],
    templates: [
      ["Address", { background: bg("none", "#FFFFFF"), elements: [text("Millbrook Pottery", 0, 0.02, 1, 0.36, "dm-serif", "#15171A"), box(0, 0.44, 1, 0.025, "#15171A"), text("Unit 4, Canal Yard", 0, 0.52, 1, 0.21, "poppins", "#15171A"), text("Leeds LS10 1AB", 0, 0.76, 1, 0.21, "poppins", "#15171A")] }],
      ["Approved", { background: bg("none", "#FFFFFF"), elements: [text("APPROVED", 0.08, 0.3, 0.84, 0.4, "black-stencil", "#15171A")] }],
    ],
  },
  {
    slug: "engraved-trophies", division: "trophies", name: "Engraved trophies", code: "Trophy",
    blurb: "A solid award with a plate engraved for each winner.",
    params: {
      size: { min_w: 50, max_w: 120, min_h: 30, max_h: 100, step: 1, presets: [["Classic plate", 80, 50], ["Tall plate", 70, 90], ["Slim plate", 100, 35]] },
      shapes: ["rect", "rounded"],
      materials: [mat("brass", "Brushed brass", 1, "#D9B45B", "Dark engraving"), mat("steel", "Brushed steel", 1, "#C9CED3", "Dark engraving"), mat("walnut", "Walnut inlay", 1.2, "#A9794F", "Burnt engraving")],
      options: [opt("base", "Base", ["black", "Black base", 0], ["walnut", "Walnut base", 350])],
      bleed_mm: 0, safe_mm: 4, dpi: 600, min_font_pt: 8, max_font_pt: 160, inks: ["#15171A"], colour_mode: "mono", mockup: "trophy", variable_data: true,
    },
    price: { setup: 0, base: 1450, area: 6, min: 1 },
    tiers: [[10, 6], [25, 10], [100, 18]],
    templates: [
      ["Champion", { background: bg("none", "#FFFFFF"), elements: [text("CLUB CHAMPION", 0, 0.03, 1, 0.2, "bebas", "#15171A", { tracking: 120 }), text("{{name}}", 0, 0.29, 1, 0.38, "dm-serif", "#15171A"), text("2027", 0.2, 0.76, 0.6, 0.2, "plex-mono", "#15171A")] }],
      ["Thank you", { background: bg("none", "#FFFFFF"), elements: [text("Thank you", 0, 0.05, 1, 0.42, "yellowtail", "#15171A"), text("for ten years of early starts", 0.04, 0.62, 0.92, 0.22, "poppins", "#15171A")] }],
    ],
  },
  {
    slug: "laser-cut-signs", division: "laser-cut", name: "Laser-cut signs", code: "LaserCut",
    blurb: "Shop signs, tags and table numbers with a sealed edge.",
    params: {
      size: { min_w: 40, max_w: 500, min_h: 40, max_h: 400, step: 1, presets: [["Table number", 100, 100], ["Door sign", 200, 90], ["Shop sign", 450, 200]] },
      shapes: ["rounded", "circle", "rect"],
      materials: [mat("birch", "3 mm birch ply", 1, "#E3C795", "Engraves warm brown"), mat("acrylic", "3 mm frosted acrylic", 1.35, "#DDE7E8", "Clean, bright edge"), mat("leather", "Veg-tan leather", 1.8, "#B9774A", "Tags and patches")],
      options: [opt("holes", "Fixing", ["none", "None", 0], ["pads", "Adhesive pads", 25], ["standoffs", "Steel standoffs", 280])],
      bleed_mm: 0, safe_mm: 5, dpi: 300, min_font_pt: 10, max_font_pt: 700, inks: ["#3A2417"], colour_mode: "mono", mockup: "laser", variable_data: true,
    },
    price: { setup: 600, base: 180, area: 1.6, min: 1 },
    tiers: [[25, 8], [100, 15], [250, 22]],
    templates: [
      ["Door sign", { background: bg("none", "#FFFFFF"), elements: [text("The Workshop", 0, 0.1, 1, 0.5, "yellowtail", "#3A2417"), text("PLEASE KNOCK LOUDLY", 0.05, 0.72, 0.9, 0.16, "poppins-semibold", "#3A2417", { tracking: 100 })] }],
      ["Table number", { background: bg("none", "#FFFFFF"), elements: [text("TABLE", 0.24, 0.12, 0.52, 0.12, "poppins-semibold", "#3A2417", { tracking: 160 }), text("{{number}}", 0.14, 0.28, 0.72, 0.54, "dm-serif", "#3A2417")] }],
    ],
  },
  {
    slug: "finisher-medals", division: "laser-cut", name: "Finisher medals", code: "Medal",
    blurb: "Round birch or acrylic medals, engraved per finisher.",
    params: {
      size: { min_w: 50, max_w: 100, min_h: 50, max_h: 100, step: 1, presets: [["Medal 70", 70, 70], ["Medal 90", 90, 90]] },
      shapes: ["circle"],
      materials: [mat("birch", "3 mm birch ply", 1, "#E3C795", "Engraves warm brown"), mat("acrylic", "3 mm frosted acrylic", 1.35, "#DDE7E8", "Clean, bright edge")],
      options: [opt("ribbon", "Ribbon", ["none", "None", 0], ["plain", "Plain ribbon", 40])],
      bleed_mm: 0, safe_mm: 4, dpi: 600, min_font_pt: 7, max_font_pt: 200, inks: ["#3A2417"], colour_mode: "mono", mockup: "laser", variable_data: true,
    },
    price: { setup: 600, base: 110, area: 1.3, min: 1 },
    tiers: [[50, 8], [100, 15], [250, 24], [500, 30]],
    templates: [
      ["Finisher", { background: bg("none", "#FFFFFF"), elements: [text("FINISHER", 0.2, 0.18, 0.6, 0.12, "poppins-semibold", "#3A2417", { tracking: 120 }), text("10K", 0.14, 0.32, 0.72, 0.36, "archivo-black", "#3A2417"), text("{{name}}", 0.2, 0.73, 0.6, 0.1, "poppins", "#3A2417")] }],
    ],
  },
];

// [product, title, caption, w, h, shape, material, doc]
export const gallery = [
  ["race-bibs", "Harbour City 10K", "1,200 bibs, one CSV, 48 hours", 210, 200, "rect", "tyvek", { background: bg("header", "#FFFFFF", "#0057B8", 0.24), elements: [text("HARBOUR CITY 10K", 0, -0.01, 1, 0.13, "bebas", "#FFFFFF", { tracking: 60 }), text("2048", 0, 0.24, 1, 0.52, "archivo-black", "#15171A"), text("PRIYA", 0.04, 0.82, 0.92, 0.16, "poppins-semibold", "#0057B8")] }],
  ["custom-labels", "Oat & Honey granola", "Kraft jar labels, soft-touch", 100, 70, "rounded", "kraft", { background: bg("none", "#FFFFFF"), elements: [text("SMALL BATCH", 0.2, 0.06, 0.6, 0.13, "poppins-semibold", "#15171A", { tracking: 140 }), text("Oat & Honey", 0, 0.26, 1, 0.42, "yellowtail", "#15171A"), text("GRANOLA 350G", 0.2, 0.78, 0.6, 0.13, "plex-mono", "#15171A")] }],
  ["mtb-number-boards", "Greenwood Enduro", "Boards with rider names", 170, 190, "rounded", "corrugated", { background: bg("diagonal", "#F2B705", "#15171A", 0.42), elements: [text("GWE", 0, 0.02, 0.4, 0.14, "black-stencil", "#15171A", { align: "left" }), text("77", 0, 0.2, 1, 0.46, "archivo-black", "#15171A"), text("MORGAN", 0.35, 0.84, 0.65, 0.13, "poppins-semibold", "#FFFFFF", { align: "right" })] }],
  ["self-inking-stamps", "Millbrook Pottery", "Round studio stamp", 40, 40, "circle", "standard", { background: bg("none", "#FFFFFF"), elements: [text("MADE BY HAND", 0.2, 0.2, 0.6, 0.1, "poppins-semibold", "#15171A", { tracking: 60 }), text("Millbrook", 0.08, 0.34, 0.84, 0.3, "dm-serif", "#15171A"), text("LEEDS", 0.32, 0.71, 0.36, 0.11, "poppins-semibold", "#15171A", { tracking: 160 })] }],
  ["engraved-trophies", "Club night awards", "Brass plates on black bases", 80, 50, "rect", "brass", { background: bg("none", "#FFFFFF"), elements: [text("MOST IMPROVED", 0, 0.03, 1, 0.2, "bebas", "#15171A", { tracking: 120 }), text("Sam Okafor", 0, 0.29, 1, 0.38, "dm-serif", "#15171A"), text("2026", 0.2, 0.76, 0.6, 0.2, "plex-mono", "#15171A")] }],
  ["laser-cut-signs", "The Reading Room", "Birch door sign, 200 mm wide", 200, 90, "rounded", "birch", { background: bg("none", "#FFFFFF"), elements: [text("The Reading Room", 0, 0.12, 1, 0.5, "yellowtail", "#3A2417"), text("QUIET UNTIL FOUR", 0.1, 0.72, 0.8, 0.16, "poppins-semibold", "#3A2417", { tracking: 120 })] }],
  ["die-cut-stickers", "Pedal Club", "Helmet stickers, 90 mm", 90, 90, "circle", "vinyl", { background: bg("solid", "#E4572E"), elements: [text("EST. 2019", 0.28, 0.14, 0.44, 0.09, "poppins-semibold", "#FFFFFF", { tracking: 100 }), text("PEDAL\nCLUB", 0.13, 0.27, 0.74, 0.42, "archivo-black", "#FFFFFF"), text("Sundays, any weather", 0.24, 0.75, 0.52, 0.09, "poppins", "#FFFFFF")] }],
  ["finisher-medals", "Coast Path 10K", "Birch medals for 300 finishers", 70, 70, "circle", "birch", { background: bg("none", "#FFFFFF"), elements: [text("COAST PATH", 0.2, 0.18, 0.6, 0.12, "poppins-semibold", "#3A2417", { tracking: 100 }), text("10K", 0.14, 0.32, 0.72, 0.36, "archivo-black", "#3A2417"), text("FINISHER", 0.25, 0.74, 0.5, 0.1, "poppins-semibold", "#3A2417", { tracking: 80 })] }],
  ["custom-labels", "Scotch Bonnet No. 7", "Gloss bottle labels", 90, 120, "rounded", "white-vinyl", { background: bg("solid", "#D6006C"), elements: [text("NO. 7", 0.2, 0.06, 0.6, 0.1, "plex-mono", "#FFFFFF"), text("Scotch\nBonnet", 0.02, 0.24, 0.96, 0.42, "dm-serif", "#FFFFFF"), box(0.3, 0.74, 0.4, 0.008, "#FFFFFF"), text("FERMENTED CHILLI SAUCE", 0.06, 0.8, 0.88, 0.09, "poppins-semibold", "#FFFFFF", { tracking: 40 })] }],
  ["race-bibs", "Midnight Mile", "Black Tyvek look, yellow figures", 210, 148, "rounded", "tyvek", { background: bg("solid", "#15171A"), elements: [text("316", 0, 0.05, 1, 0.62, "bebas", "#F2B705"), box(0, 0.74, 1, 0.014, "#F2B705"), text("AIKO", 0, 0.8, 0.6, 0.19, "poppins-semibold", "#FFFFFF", { align: "left" }), text("MIDNIGHT MILE", 0.62, 0.83, 0.38, 0.13, "bebas", "#F2B705", { align: "right" })] }],
  ["laser-cut-signs", "Wedding table numbers", "Set of 14 in frosted acrylic", 100, 100, "circle", "acrylic", { background: bg("none", "#FFFFFF"), elements: [text("TABLE", 0.28, 0.14, 0.44, 0.11, "poppins-semibold", "#3A2417", { tracking: 160 }), text("12", 0.16, 0.28, 0.68, 0.52, "dm-serif", "#3A2417")] }],
  ["mtb-number-boards", "Forest XC League", "Season boards, solid polypropylene", 150, 150, "rounded", "solid-pp", { background: bg("footer", "#FFFFFF", "#E4572E", 0.3), elements: [text("FOREST XC", 0, 0.01, 1, 0.12, "bebas", "#15171A", { tracking: 60 }), text("508", 0, 0.16, 1, 0.5, "archivo-black", "#15171A"), text("TOMASZ", 0, 0.82, 1, 0.15, "poppins-semibold", "#FFFFFF")] }],
];

if (process.argv[1]?.endsWith("build-seed.mjs")) writeSeed();

function writeSeed() {
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const j = (o) => `${q(JSON.stringify(o))}::jsonb`;
const out = ["-- GENERATED by scripts/build-seed.mjs. The six divisions, products, prices, templates and gallery.", ""];
divisions.forEach(([slug, name, blurb], i) => out.push(`insert into public.divisions (slug, name, blurb, sort) values (${q(slug)}, ${q(name)}, ${q(blurb)}, ${i});`));
products.forEach((p, i) => {
  const params = { ...p.params, size: { ...p.params.size, presets: p.params.size.presets.map(([name, w, h]) => ({ name, w, h })) } };
  const pid = `(select id from public.products where slug = ${q(p.slug)})`;
  out.push("", `-- ${p.name}`);
  out.push(`insert into public.products (slug, division_slug, name, file_code, blurb, params, sort) values (${q(p.slug)}, ${q(p.division)}, ${q(p.name)}, ${q(p.code)}, ${q(p.blurb)}, ${j(params)}, ${i});`);
  out.push(`insert into public.price_rules (product_id, setup_pence, base_pence, per_cm2_pence, min_qty) values (${pid}, ${p.price.setup}, ${p.price.base}, ${p.price.area}, ${p.price.min});`);
  p.tiers.forEach(([qty, pct]) => out.push(`insert into public.volume_tiers values (${pid}, ${qty}, ${pct});`));
  p.templates.forEach(([name, doc], n) => out.push(`insert into public.templates (product_id, name, doc, sort) values (${pid}, ${q(name)}, ${j(doc)}, ${n});`));
});
out.push("", "-- Gallery");
gallery.forEach(([slug, title, caption, w, h, shape, material, doc], i) =>
  out.push(`insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = ${q(slug)}), ${q(title)}, ${q(caption)}, ${j({ w, h, shape, material, options: {} })}, ${j(doc)}, ${i});`));
writeFileSync(new URL("../supabase/migrations/20261230000002_seed_catalogue.sql", import.meta.url), out.join("\n") + "\n");
// One file to paste into the Supabase SQL editor on a new project.
const read = (name) => readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");
const upgrade = read("20261231000001_inr_gst.sql");
writeFileSync(new URL("../supabase/setup.sql", import.meta.url), `-- GENERATED: every migration in one file, for the Supabase SQL editor. Run once on a NEW, EMPTY project.\nbegin;\n\n${read("20261230000001_schema.sql")}\n${read("20261230000002_seed_catalogue.sql")}\n${upgrade}\ncommit;\n`);
// For a database that already ran the first release of setup.sql.
writeFileSync(new URL("../supabase/upgrade-inr-gst.sql", import.meta.url), `-- GENERATED: moves an existing Sixfold database to rupees and GST. Run once in the Supabase SQL editor.\nbegin;\n\n${upgrade}\ncommit;\n`);
console.log(`Seed written: ${products.length} products, ${gallery.length} gallery items`);
}
