import { defaultConfig } from "./pricing";
import { placeTemplate, printArea } from "./print/geometry";
import type { Catalogue } from "@/server/services/catalogue";
import type { Config, DesignDoc, DesignElement, Product } from "./types";

const t = (content: string, x: number, y: number, w: number, h: number, font: string, color: string, tracking = 0): DesignElement =>
  ({ id: "", type: "text", content, x, y, w, h, font, color, align: "center", tracking });
const flat = (a = "#FFFFFF", b = a, style: DesignDoc["background"]["style"] = "none", ratio = 0.25) => ({ style, a, b, ratio });

/** Showcase artwork for the division tiles. Divisions added later fall back to their first template. */
const SHOWCASE: Record<string, { config: Partial<Config>; doc: DesignDoc }> = {
  labels: { config: { w: 100, h: 100, shape: "circle" }, doc: { background: flat("#D6006C", "#D6006C", "solid"), elements: [t("SMALL BATCH", .25, .2, .5, .09, "poppins-semibold", "#FFFFFF", 80), t("{{name}}", .06, .33, .88, .34, "yellowtail", "#FFFFFF"), t("MADE TO ORDER", .27, .74, .46, .08, "poppins-semibold", "#FFFFFF", 80)] } },
  "race-numbers": { config: { w: 210, h: 200 }, doc: { background: flat("#FFFFFF", "#0057B8", "header", .24), elements: [t("HARBOUR CITY 10K", 0, -.01, 1, .13, "bebas", "#FFFFFF", 60), t("247", 0, .24, 1, .5, "archivo-black", "#15171A"), t("{{name}}", .02, .8, .96, .18, "poppins-semibold", "#0057B8")] } },
  "mtb-boards": { config: { w: 190, h: 190 }, doc: { background: flat("#F2B705", "#15171A", "footer", .34), elements: [t("77", 0, .06, 1, .5, "archivo-black", "#15171A"), t("{{name}}", 0, .77, 1, .2, "bebas", "#F2B705", 30)] } },
  stamps: { config: { w: 70, h: 44, shape: "rect" }, doc: { background: flat(), elements: [t("MADE BY", .25, .04, .5, .17, "poppins-semibold", "#15171A", 160), t("{{name}}", 0, .28, 1, .46, "dm-serif", "#15171A"), t("BY HAND, IN JAIPUR", .12, .82, .76, .15, "poppins-semibold", "#15171A", 80)] } },
  trophies: { config: { w: 100, h: 60, material: "brass" }, doc: { background: flat(), elements: [t("CLUB CHAMPION", .05, .03, .9, .2, "bebas", "#15171A", 120), t("{{name}}", 0, .32, 1, .4, "dm-serif", "#15171A"), t("2027", .3, .8, .4, .18, "plex-mono", "#15171A")] } },
  "laser-cut": { config: { w: 200, h: 150, shape: "rounded" }, doc: { background: flat(), elements: [t("{{name}}", .08, .16, .84, .44, "yellowtail", "#3A2417"), t("WORKSHOP & STORE", .12, .76, .76, .11, "poppins-semibold", "#3A2417", 120)] } },
};

export interface HubTile { slug: string; name: string; blurb: string; href: string; product: Pick<Product, "params">; config: Config; doc: DesignDoc }

export function hubTiles({ divisions, products }: Catalogue): HubTile[] {
  return divisions.flatMap((division) => {
    const own = products.filter((p) => p.division_slug === division.slug);
    if (!own.length) return [];
    const product = own[0], show = SHOWCASE[division.slug];
    const config = { ...defaultConfig(product), ...show?.config };
    const doc = show?.doc ?? product.templates[0]?.doc ?? { background: flat(), elements: [t("{{name}}", 0, .3, 1, .4, "archivo-black", product.params.inks[0])] };
    let n = 0;
    return [{
      slug: division.slug, name: division.name, blurb: division.blurb, href: `/divisions/${division.slug}`, product: { params: product.params }, config,
      doc: { ...doc, elements: placeTemplate(doc.elements, printArea(config, product.params), () => `${division.slug}${n++}`) },
    }];
  });
}
