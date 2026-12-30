import "server-only";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { HttpError } from "../http";

export interface Ingested {
  mime: "application/pdf" | "image/png" | "image/svg+xml";
  /** The normalised original (JPEG becomes PNG, AI becomes PDF). */
  original: Buffer; ext: "pdf" | "png" | "svg";
  /** A PNG for the browser, for logos and for proofs. */
  preview: Buffer; pxW: number; pxH: number; mmW?: number; mmH?: number;
}

const PREVIEW_PX = 2400;

/** Identifies a customer file by its content, never its name, and makes a safe PNG of it. */
export async function ingest(file: Buffer): Promise<Ingested> {
  const head = file.subarray(0, 1024).toString("latin1");
  if (head.includes("%PDF-")) return ingestPdf(file); // PDF, and AI files saved with PDF compatibility
  if (head.startsWith("%!PS")) throw new HttpError(415, "This Illustrator file has no PDF inside. Save it again with “Create PDF Compatible File” ticked, or export a PDF.");
  try {
    if (/<svg[\s>]/i.test(file.subarray(0, 8192).toString("utf8"))) return await ingestSvg(file);
    const meta = await sharp(file, { limitInputPixels: 120_000_000 }).metadata();
    if (meta.format !== "png" && meta.format !== "jpeg") throw new HttpError(415, "Upload a PDF, SVG, AI or PNG file.");
    const upright = await sharp(file, { limitInputPixels: 120_000_000 }).rotate().toColourspace("srgb").png().toBuffer({ resolveWithObject: true });
    return {
      mime: "image/png", ext: "png", original: upright.data, pxW: upright.info.width, pxH: upright.info.height,
      preview: await sharp(upright.data).resize(PREVIEW_PX, PREVIEW_PX, { fit: "inside", withoutEnlargement: true }).png().toBuffer(),
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(415, "We couldn't read that file. Upload a PDF, SVG, AI or PNG.");
  }
}

async function ingestSvg(file: Buffer): Promise<Ingested> {
  if (/<text[\s>]/i.test(file.toString("utf8"))) throw new HttpError(415, "This SVG contains live text. Convert the text to outlines and upload it again.");
  const meta = await sharp(file).metadata();
  const scale = PREVIEW_PX / Math.max(meta.width || 1, meta.height || 1);
  const { data, info } = await sharp(file, { density: Math.min(2400, Math.max(1, 72 * scale)) })
    .resize(PREVIEW_PX, PREVIEW_PX, { fit: "inside" }).png().toBuffer({ resolveWithObject: true });
  return { mime: "image/svg+xml", ext: "svg", original: file, preview: data, pxW: info.width, pxH: info.height };
}

async function ingestPdf(file: Buffer): Promise<Ingested> {
  const { getDocument, VerbosityLevel } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { createCanvas } = await import("@napi-rs/canvas");
  const assets = path.join(process.cwd(), "node_modules/pdfjs-dist");
  const task = getDocument({
    data: new Uint8Array(file), verbosity: VerbosityLevel.ERRORS,
    standardFontDataUrl: `${pathToFileURL(path.join(assets, "standard_fonts")).pathname}/`,
    cMapUrl: `${pathToFileURL(path.join(assets, "cmaps")).pathname}/`,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 1) throw new HttpError(415, `This PDF has ${pdf.numPages} pages. Upload one page per product.`);
    const page = await pdf.getPage(1);
    const size = page.getViewport({ scale: 1 });
    const view = page.getViewport({ scale: Math.min(PREVIEW_PX / Math.max(size.width, size.height), 20) });
    const canvas = createCanvas(Math.ceil(view.width), Math.ceil(view.height));
    await page.render({ canvas: canvas as never, canvasContext: canvas.getContext("2d") as never, viewport: view }).promise;
    return {
      mime: "application/pdf", ext: "pdf", original: file, preview: await canvas.encode("png"), pxW: canvas.width, pxH: canvas.height,
      mmW: (size.width * 25.4) / 72, mmH: (size.height * 25.4) / 72,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error("[ingest] PDF rejected", error);
    throw new HttpError(415, "We couldn't open that PDF. Check that it isn't password protected and export it again.");
  } finally { await task.destroy(); }
}
