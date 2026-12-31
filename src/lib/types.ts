/** Shared domain types. The database columns they mirror are documented in supabase/migrations. */

export type Shape = "rect" | "rounded" | "circle";
export type Stage = "quote" | "order" | "artwork" | "proof" | "production" | "completed";
export type ProofStatus = "pending" | "changes_requested" | "approved" | "superseded";
export type DesignKind = "designer" | "upload";
export type VarRow = Record<string, string>;

export interface Material { id: string; name: string; factor: number; colour: string; note: string }
export interface OptionGroup { id: string; name: string; choices: { id: string; name: string; add_pence: number }[] }

/** Everything that makes one product row behave like many variants. */
export interface ProductParams {
  size: { min_w: number; max_w: number; min_h: number; max_h: number; step: number; presets: { name: string; w: number; h: number }[] };
  shapes: Shape[];
  materials: Material[];
  options: OptionGroup[];
  bleed_mm: number;
  safe_mm: number;
  dpi: number;
  min_font_pt: number;
  max_font_pt: number;
  inks: string[];
  colour_mode: "full" | "mono";
  mockup: "label" | "bib" | "mtb" | "stamp" | "trophy" | "laser";
  variable_data: boolean;
}

/** Amounts are paise, before GST. */
export interface PriceRule { setup_pence: number; base_pence: number; per_cm2_pence: number; min_qty: number; max_qty: number }
export interface VolumeTier { min_qty: number; discount_pct: number }
export interface Division { slug: string; name: string; blurb: string; sort: number; active: boolean }

export interface Product {
  id: string; slug: string; division_slug: string; name: string; file_code: string; blurb: string;
  params: ProductParams; active: boolean; sort: number; account_code: string; gst_rate: number;
  price: PriceRule; tiers: VolumeTier[]; templates: Template[];
}
export interface Template { id: string; name: string; doc: DesignDoc; active: boolean; sort: number }
export interface GalleryItem { id: string; product_id: string; title: string; caption: string; config: Config; doc: DesignDoc }

/** What the customer configured. Sizes in mm. */
export interface Config { w: number; h: number; shape: Shape; material: string; options: Record<string, string> }

export type BackgroundStyle = "none" | "solid" | "header" | "footer" | "diagonal";
export interface Background { style: BackgroundStyle; a: string; b: string; ratio: number }

interface ElementBase { id: string; x: number; y: number; w: number; h: number; rot?: number }
export interface TextElement extends ElementBase {
  type: "text"; content: string; font: string; color: string; align: "left" | "center" | "right";
  /** Horizontal tracking in 1/1000 em. The fitter may tighten it down to -40 before giving up. */
  tracking?: number;
  /** Optional ceiling and floor in points; the product's limits apply when unset. */
  maxPt?: number; minPt?: number;
}
export interface ImageElement extends ElementBase { type: "image"; path: string; name: string; pxW: number; pxH: number }
export interface ShapeElement extends ElementBase { type: "shape"; shape: "rect" | "ellipse"; color: string }
export type DesignElement = TextElement | ImageElement | ShapeElement;

/** Artwork. All positions are mm from the top-left of the trimmed product. */
export interface DesignDoc { background: Background; elements: DesignElement[]; upload?: UploadedArtwork }
/** Finished artwork supplied as a file. `preview` is a server-made PNG; size is mm for PDF, unset for pixels. */
export interface UploadedArtwork {
  path: string; preview: string; name: string; mime: "application/pdf" | "image/png" | "image/svg+xml";
  pxW: number; pxH: number; mmW?: number; mmH?: number;
}

export interface Check { level: "ok" | "warn" | "error"; label: string; detail: string }
