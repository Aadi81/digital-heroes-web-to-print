import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { SELLER_STATE, taxLines } from "@/lib/gst";
import { configProblem, formatMoney, quote } from "@/lib/pricing";
import { constrainMove, constrainTransform, isInside, printArea, rescale } from "@/lib/print/geometry";
import { fitText, mergeText } from "@/lib/print/fit";
import { hasErrors, preflight, readiness } from "@/lib/print/preflight";
import { parseCsv } from "@/lib/print/csv";
import { printFileName, printFilePath } from "@/lib/print/naming";
import { placeUpload } from "@/lib/print/upload";
import { serverFonts } from "@/server/print/fonts";
import { proofSamples, renderPdf, renderPng } from "@/server/print/render";
import { ingest } from "@/server/print/ingest";
import { config, doc, product, textEl } from "./fixtures";

describe("pricing", () => {
  it("prices by size, quantity, material and options, GST included", () => {
    const q = quote(product, config, 10); // 45 + 400cm2 x 0.1 = 85p
    expect(q.unitNet).toBe(85);
    expect([q.netPence, q.vatPence, q.grossPence]).toEqual([2050, 369, 2419]);
    expect(quote(product, { ...config, material: "b", options: { fix: "pins" } }, 10).unitNet).toBe(133.5);
  });
  it("applies the volume discount exactly from the floor", () => {
    expect(quote(product, config, 99).discountPct).toBe(0);
    expect(quote(product, config, 100)).toMatchObject({ discountPct: 10, discountPence: 850, netPence: 7650 + 1200 });
    expect(quote(product, config, 249).discountPct).toBe(10);
    expect(quote(product, config, 250)).toMatchObject({ discountPct: 16, nextTier: null });
  });
  it("rejects impossible configurations", () => {
    expect(configProblem(product, { ...config, w: 999 })).toMatch(/Width/);
    expect(configProblem(product, { ...config, w: NaN })).toMatch(/Width/);
    expect(configProblem(product, config, 9)).toMatch(/minimum/);
    expect(configProblem(product, config, 10.5)).toMatch(/minimum/);
    expect(configProblem(product, config, 10)).toBeNull();
  });
});

describe("GST", () => {
  it("uses each product's own rate", () => {
    for (const [rate, tax] of [[5, 103], [12, 246], [18, 369]]) expect(quote({ ...product, gst_rate: rate }, config, 10)).toMatchObject({ gstRate: rate, vatPence: tax, grossPence: 2050 + tax });
  });
  it("splits CGST and SGST in the home state, and IGST elsewhere", () => {
    const items = [{ rate: 18, tax: 101 }, { rate: 5, tax: 50 }, { rate: 18, tax: 200 }];
    expect(taxLines(items)).toEqual([{ label: "GST at 5%", paise: 50 }, { label: "GST at 18%", paise: 301 }]);
    expect(taxLines(items, "Goa").map((t) => t.label)).toEqual(["IGST at 5%", "IGST at 18%"]);
    expect(taxLines(items, SELLER_STATE)).toEqual([{ label: "CGST at 2.5%", paise: 25 }, { label: "SGST at 2.5%", paise: 25 }, { label: "CGST at 9%", paise: 150 }, { label: "SGST at 9%", paise: 151 }]);
  });
  it("shows rupees with Indian grouping", () => expect(formatMoney(12345678).replace(/\s/g, "")).toBe("₹1,23,456.78"));
  it("sends orders above one crore to a person", () => {
    const dear = { ...product, price: { ...product.price, base_pence: 5_000_000 } };
    expect(configProblem(dear, config, 1000)).toMatch(/crore/);
  });
});

describe("print area", () => {
  const area = printArea(config, product.params);
  const el = { x: 50, y: 50, w: 40, h: 20 };
  it("stops a drag at the edge and slides along it", () => {
    const moved = constrainMove(el, { x: 500, y: 90 }, area);
    expect(moved.x).toBeCloseTo(150, 0);
    expect(moved.y).toBeCloseTo(90, 0);
    expect(isInside(moved, area)).toBe(true);
  });
  it("limits resize and rotation", () => {
    expect(isInside(constrainTransform(el, { ...el, w: 900 }, area), area)).toBe(true);
    const wide = { x: 10, y: 10, w: 180, h: 20, rot: 0 };
    expect(isInside(constrainTransform(wide, { ...wide, rot: 45 }, area), area)).toBe(true);
  });
  it("respects round products", () => {
    const round = { ...area, shape: "circle" as const };
    expect(isInside({ x: 10, y: 10, w: 20, h: 20 }, round)).toBe(false);
    expect(isInside(constrainMove({ x: 90, y: 90, w: 20, h: 20 }, { x: 10, y: 10 }, round), round)).toBe(true);
  });
  it("keeps artwork inside when the size changes", () => {
    const small = printArea({ ...config, w: 120, h: 100 }, product.params);
    rescale([textEl(), textEl({ rot: 20, x: 60, w: 80 })], area, small).forEach((e) => expect(isInside(e, small)).toBe(true));
  });
});

describe("text fitting", async () => {
  const fonts = await serverFonts();
  const fit = (el = textEl(), row?: Record<string, string>) => fitText(el, fonts[el.font], product.params, row);
  it("shrinks long values and keeps short ones large", () => {
    const short = fit(textEl(), { number: "7" }), long = fit(textEl(), { number: "1234567890" });
    expect(short.pt).toBeGreaterThan(long.pt);
    expect(long.fits).toBe(true);
  });
  it("tightens tracking at the minimum size, then reports failure", () => {
    // Find the width that is just too small at normal tracking.
    let w = 80;
    while (fit(textEl({ content: "WOLFESCHLEGEL", w, h: 12, tracking: 20 })).tracking === 20) w -= 0.5;
    const r = fit(textEl({ content: "WOLFESCHLEGEL", w, h: 12, tracking: 20 }));
    expect(r.tracking).toBeLessThan(20);
    expect(r.fits).toBe(true);
    expect(fit(textEl({ content: "WOLFESCHLEGELSTEINHAUSEN", w: 20, h: 12 })).fits).toBe(false);
  });
  it("honours the maximum size and flags characters the font lacks", () => {
    expect(fit(textEl({ content: "A", maxPt: 40 })).pt).toBe(40);
    expect(fit(textEl({ content: "漢" })).missing).toEqual(["漢"]);
  });
  it("merges placeholders case-insensitively", () => {
    expect(mergeText("{{ Name }} #{{number}}", { name: "Ada", number: "9" })).toBe("Ada #9");
  });
});

describe("csv", () => {
  it("parses quotes, BOM and mixed-case headers", () => {
    expect(parseCsv('\uFEFFNumber,Name\n1,"Smith, J"\n\n2,Ada').rows).toEqual([{ number: "1", name: "Smith, J" }, { number: "2", name: "Ada" }]);
  });
  it("explains bad files", () => {
    expect(parseCsv("number,name\n").error).toMatch(/no rows/);
    expect(parseCsv("").error).toBeTruthy();
    expect(parseCsv("number\n" + "1\n".repeat(501)).error).toMatch(/501 rows/);
    expect(parseCsv("number,name\n1").error).toMatch(/Row 2/);
  });
});

describe("preflight", async () => {
  const fonts = await serverFonts();
  const run = (d: ReturnType<typeof doc>, rows: Record<string, string>[] = []) => preflight(d, config, product.params, fonts, rows);
  it("passes good variable data and scores it 100", () => {
    const checks = run(doc(textEl()), [{ number: "1" }, { number: "2" }]);
    expect(hasErrors(checks)).toBe(false);
    expect(readiness(checks)).toBe(100);
  });
  it("blocks artwork outside the print area, missing CSVs and missing columns", () => {
    expect(hasErrors(run(doc(textEl({ x: -20, content: "x" }))))).toBe(true);
    expect(hasErrors(run(doc(textEl())))).toBe(true);
    expect(hasErrors(run(doc(textEl()), [{ name: "x" }]))).toBe(true);
    expect(hasErrors(run(doc()))).toBe(true);
  });
  it("warns about duplicate numbers without blocking", () => {
    const checks = run(doc(textEl()), [{ number: "1" }, { number: "1" }]);
    expect(hasErrors(checks)).toBe(false);
    expect(readiness(checks)).toBe(85);
  });
});

describe("print files", () => {
  const spec = { doc: doc(textEl()), config, params: product.params, assets: {} };
  it("writes a PDF with correct trim and bleed boxes", async () => {
    const pdf = await PDFDocument.load(await renderPdf(spec, "t", { number: "2048" }));
    const page = pdf.getPage(0), mm = 72 / 25.4;
    expect(page.getTrimBox().width).toBeCloseTo(200 * mm, 1);
    expect(page.getBleedBox().width).toBeCloseTo(206 * mm, 1);
  });
  it("writes a PNG at the product dpi, with bleed", async () => {
    const meta = await sharp(await renderPng(spec, { number: "2048" })).metadata();
    expect([meta.width, meta.height, meta.density]).toEqual([2433, 2433, 300]);
  });
  it("draws different artwork for each CSV row", async () => {
    const [a, b] = await Promise.all(["1", "2"].map((number) => renderPng(spec, { number })));
    expect(a.equals(b)).toBe(false);
  });
  it("names files OrderID_ProductType_Date_Output in an order directory", () => {
    const name = printFileName("SF-10001", "RaceBib", new Date("2026-12-30T10:00:00Z"), 1, 42, "pdf");
    expect(name).toBe("SF-10001_RaceBib_20261230_L1-R0042.pdf");
    expect(printFilePath("SF-10001", name)).toBe(`orders/SF-10001/${name}`);
  });
  it("samples the first, longest and last rows for a proof", () => {
    expect(proofSamples([{ n: "a" }, { n: "bbbb" }, { n: "c" }])).toEqual([0, 1, 2]);
  });
});

describe("uploads", () => {
  it("reads PDFs, and places a bleed-sized one exactly", async () => {
    const pdf = await renderPdf({ doc: doc(textEl({ content: "UPLOAD" })), config: { ...config, w: 178, h: 178 }, params: { ...product.params, bleed_mm: 6 }, assets: {} }, "t");
    const file = await ingest(Buffer.from(pdf)); // 178 + 2 x (6 + 8 slug) = 206 mm
    expect(file.mmW).toBeCloseTo(206, 0);
    const placed = placeUpload({ ...file, path: "", preview: "", name: "" }, config, 3);
    expect(placed.check.level).toBe("ok");
    expect(placed.rect).toMatchObject({ x: -3, y: -3, w: 206, h: 206 });
  });
  it("converts JPEG, accepts outlined SVG, and explains what it refuses", async () => {
    const jpeg = await sharp({ create: { width: 60, height: 40, channels: 3, background: "red" } }).jpeg().toBuffer();
    expect(await ingest(jpeg)).toMatchObject({ mime: "image/png", pxW: 60, pxH: 40 });
    expect((await ingest(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 5"><path d="M0 0h10v5z"/></svg>'))).pxW).toBe(2400);
    await expect(ingest(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><text>hi</text></svg>'))).rejects.toThrow(/outlines/);
    await expect(ingest(Buffer.from("not an image"))).rejects.toThrow(/PDF, SVG, AI or PNG/);
  });
});
