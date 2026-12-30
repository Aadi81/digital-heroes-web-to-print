import { describe, expect, it } from "vitest";
import { gallery, products } from "../scripts/build-seed.mjs";
import { SAMPLE_ROW } from "@/lib/print/mockup";
import { placeTemplate, printArea } from "@/lib/print/geometry";
import { hasErrors, preflight } from "@/lib/print/preflight";
import type { Config, DesignDoc, ProductParams } from "@/lib/types";
import { serverFonts } from "@/server/print/fonts";

type SeedProduct = { slug: string; params: Omit<ProductParams, "size"> & { size: { presets: [string, number, number][] } }; templates: [string, DesignDoc][] };
const place = (doc: DesignDoc, config: Config, params: ProductParams) => { let n = 0; return { ...doc, elements: placeTemplate(doc.elements, printArea(config, params), () => `e${n++}`) }; };

describe("seeded templates are printable as they come", async () => {
  const fonts = await serverFonts();
  for (const p of products as unknown as SeedProduct[]) for (const [name, doc] of p.templates) for (const [size, w, h] of p.params.size.presets)
    it(`${p.slug}: ${name} at ${size}`, () => {
      const params = p.params as unknown as ProductParams, config: Config = { w, h, shape: params.shapes[0], material: params.materials[0].id, options: {} };
      const checks = preflight(place(doc, config, params), config, params, fonts, [SAMPLE_ROW]);
      expect(checks.filter((c) => c.level === "error").map((c) => c.detail)).toEqual([]);
    });
  for (const [slug, title, , w, h, shape, material, doc] of gallery as unknown as [string, string, string, number, number, Config["shape"], string, DesignDoc][])
    it(`gallery: ${title}`, () => {
      const params = (products as unknown as SeedProduct[]).find((p) => p.slug === slug)!.params as unknown as ProductParams, config: Config = { w, h, shape, material, options: {} };
      expect(hasErrors(preflight(place(doc, config, params), config, params, fonts, [SAMPLE_ROW]))).toBe(false);
    });
});
