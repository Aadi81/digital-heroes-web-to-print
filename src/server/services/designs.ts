import "server-only";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { Check, Config, DesignDoc, DesignKind, Product, VarRow } from "@/lib/types";
import { configProblem } from "@/lib/pricing";
import { docPlaceholders, hasErrors, preflight, readiness } from "@/lib/print/preflight";
import type { Session } from "../auth";
import { HttpError } from "../http";
import { serverFonts } from "../print/fonts";
import { ingest, type Ingested } from "../print/ingest";
import { assetPaths, download, store } from "../print/storage";
import type { designSchema } from "../schemas";
import { adminClient, must } from "../supabase";
import { getProduct } from "./catalogue";

export interface DesignRow {
  id: string; account_id: string; product_id: string; name: string; kind: DesignKind; config: Config; doc: DesignDoc; rows: VarRow[];
  score: number; checks: Check[]; approved_at: string | null; updated_at: string;
}

/** Runs every production check on the server. The browser's own checks are only a convenience. */
export async function checkArtwork(product: Pick<Product, "params" | "price">, config: Config, doc: DesignDoc, rows: VarRow[], accountId: string) {
  const problem = configProblem(product, config);
  if (problem) throw new HttpError(400, problem);
  if (assetPaths(doc).some((p) => !p.startsWith(`${accountId}/`) || p.includes("..")))
    throw new HttpError(403, "This design uses a file that isn't in your account.");
  if (product.params.colour_mode === "mono") {
    // One-colour processes can't print anything else, whatever the browser sent.
    const ink = product.params.inks[0];
    doc.background = { ...doc.background, style: "none" };
    doc.elements = doc.elements.map((el) => (el.type === "image" ? el : { ...el, color: ink }));
  }
  const usesRows = !doc.upload && docPlaceholders(doc).length > 0;
  if (usesRows && !product.params.variable_data) throw new HttpError(400, "This product can't be printed with a CSV.");
  const kept = usesRows ? rows : [];
  const checks = preflight(doc, config, product.params, await serverFonts(), kept);
  return { checks, rows: kept, score: readiness(checks), blocked: hasErrors(checks) };
}

export async function saveDesign(session: Session, input: z.infer<typeof designSchema>, id?: string): Promise<DesignRow> {
  const product = await getProduct(input.productId);
  const result = await checkArtwork(product, input.config, input.doc, input.rows, session.accountId);
  const values = {
    name: input.name, product_id: product.id, config: input.config, doc: input.doc, rows: result.rows, checks: result.checks,
    score: result.score, kind: input.doc.upload ? "upload" : "designer", updated_at: new Date().toISOString(), approved_at: null,
  };
  const db = adminClient();
  if (id) {
    const updated = must(await db.from("designs").update(values).eq("id", id).eq("account_id", session.accountId).select());
    if (!updated[0]) throw new HttpError(404, "That design isn't in your account.");
    return updated[0];
  }
  return must(await db.from("designs").insert({ ...values, account_id: session.accountId, created_by: session.userId }).select().single());
}

export async function archiveDesign(session: Session, id: string) {
  const db = adminClient();
  const done = must(await db.from("designs").update({ archived_at: new Date().toISOString() }).eq("id", id).eq("account_id", session.accountId).select("id"));
  if (!done[0]) throw new HttpError(404, "That design isn't in your account.");
  await db.from("cart_items").delete().eq("design_id", id);
}

const MAX_UPLOAD = 25 * 1024 * 1024;

/** Step 1: the browser sends the file straight to storage, which avoids request size limits. */
export async function beginUpload(accountId: string, size: number) {
  if (size > MAX_UPLOAD) throw new HttpError(413, "Files can be up to 25 MB.");
  const path = `${accountId}/incoming/${randomUUID()}`;
  const { signedUrl } = must(await adminClient().storage.from("artwork").createSignedUploadUrl(path));
  return { path, url: signedUrl };
}

/** Step 2: the server identifies the file, normalises it and makes the preview. */
export async function finishUpload(accountId: string, incoming: string): Promise<{ path: string; preview: string } & Omit<Ingested, "original" | "preview" | "ext">> {
  if (!incoming.startsWith(`${accountId}/incoming/`) || incoming.includes("..")) throw new HttpError(403, "That upload isn't yours.");
  let raw: Buffer;
  try { raw = await download("artwork", incoming); } catch { throw new HttpError(404, "The upload didn't arrive. Try again."); }
  try {
    if (raw.byteLength > MAX_UPLOAD) throw new HttpError(413, "Files can be up to 25 MB.");
    const file = await ingest(raw);
    const stem = `${accountId}/${randomUUID()}`, path = `${stem}.${file.ext}`, preview = `${stem}-preview.png`;
    await Promise.all([store("artwork", path, file.original, file.mime), store("artwork", preview, file.preview, "image/png")]);
    return { path, preview, mime: file.mime, pxW: file.pxW, pxH: file.pxH, mmW: file.mmW, mmH: file.mmH };
  } finally { await adminClient().storage.from("artwork").remove([incoming]); }
}
