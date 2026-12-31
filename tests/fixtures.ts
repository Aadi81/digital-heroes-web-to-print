import type { Config, DesignDoc, Product, TextElement } from "@/lib/types";

export const product: Pick<Product, "params" | "price" | "tiers" | "gst_rate"> = {
  gst_rate: 18,
  params: {
    size: { min_w: 120, max_w: 260, min_h: 100, max_h: 240, step: 1, presets: [{ name: "Standard", w: 210, h: 200 }] },
    shapes: ["rect", "rounded", "circle"],
    materials: [{ id: "a", name: "A", factor: 1, colour: "#FFFFFF", note: "" }, { id: "b", name: "B", factor: 1.5, colour: "#FFFFFF", note: "" }],
    options: [{ id: "fix", name: "Fixing", choices: [{ id: "none", name: "None", add_pence: 0 }, { id: "pins", name: "Pins", add_pence: 6 }] }],
    bleed_mm: 3, safe_mm: 10, dpi: 300, min_font_pt: 14, max_font_pt: 700, inks: ["#15171A"], colour_mode: "full", mockup: "bib", variable_data: true,
  },
  price: { setup_pence: 1200, base_pence: 45, per_cm2_pence: 0.1, min_qty: 10, max_qty: 1000 },
  tiers: [{ min_qty: 100, discount_pct: 10 }, { min_qty: 250, discount_pct: 16 }],
};
export const config: Config = { w: 200, h: 200, shape: "rect", material: "a", options: { fix: "none" } };
export const textEl = (o: Partial<TextElement> = {}): TextElement =>
  ({ id: "t", type: "text", content: "{{number}}", x: 10, y: 60, w: 180, h: 80, font: "archivo-black", color: "#15171A", align: "center", ...o });
export const doc = (...elements: DesignDoc["elements"]): DesignDoc => ({ background: { style: "header", a: "#FFFFFF", b: "#D6006C", ratio: 0.24 }, elements });
