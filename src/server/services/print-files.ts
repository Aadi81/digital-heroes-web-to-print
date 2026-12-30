import "server-only";
import { createHash } from "node:crypto";
import { printFileName, printFilePath } from "@/lib/print/naming";
import type { VarRow } from "@/lib/types";
import { HttpError } from "../http";
import { renderPdf, renderPng } from "../print/render";
import { loadAssets, store } from "../print/storage";
import { adminClient, must } from "../supabase";
import type { OrderItem, Proof } from "./proofs";

const PARALLEL = 3;
const TIME_BUDGET_MS = 240_000;

/**
 * Writes the production PDF and PNG for every approved line: one pair for static artwork,
 * one pair per CSV row for variable data. Finished files are skipped, so an interrupted
 * run of a big job simply continues when called again.
 */
export async function generatePrintFiles(orderId: string): Promise<{ created: number; remaining: number }> {
  const started = Date.now(), db = adminClient();
  const order = must(await db.from("orders").select("id, order_no, paid_at, created_at, payment_status").eq("id", orderId).single());
  if (order.payment_status !== "paid") throw new HttpError(409, "The order isn't paid yet.");
  const items = must(await db.from("order_items").select("*").eq("order_id", orderId).order("line_no")) as OrderItem[];
  const approved = must(await db.from("proofs").select("*").eq("order_id", orderId).eq("status", "approved")) as Proof[];
  if (!approved.length) throw new HttpError(409, "Print files stay locked until a proof is approved.");
  let created = 0, remaining = 0;

  for (const item of items) {
    const proof = approved.find((p) => p.order_item_id === item.id);
    if (!proof) continue;
    // Files are listed in pages because one line can hold up to 1,000 of them.
    const done = new Set<string>();
    for (let from = 0; ; from += 1000) {
      const page = must(await db.from("print_files").select("row_index, format").eq("order_item_id", item.id).order("id").range(from, from + 999));
      page.forEach((f) => done.add(`${f.row_index}.${f.format}`));
      if (page.length < 1000) break;
    }
    const jobs: { index: number; row?: VarRow }[] = proof.rows.length ? proof.rows.map((row, i) => ({ index: i + 1, row })) : [{ index: 0 }];
    const todo = jobs.filter((j) => !done.has(`${j.index}.pdf`) || !done.has(`${j.index}.png`));
    if (!todo.length) continue;

    const spec = { doc: proof.doc, config: proof.config, params: item.product.params, assets: await loadAssets(proof.doc) };
    const date = new Date(order.paid_at ?? order.created_at);
    const queue = [...todo];
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        if (Date.now() - started > TIME_BUDGET_MS) { remaining += 1 + queue.length; queue.length = 0; return; }
        const name = (format: "pdf" | "png") => printFileName(order.order_no, item.product.file_code, date, item.line_no, job!.index, format);
        const outputs = [
          { format: "pdf" as const, type: "application/pdf", data: Buffer.from(await renderPdf(spec, name("pdf"), job.row)) },
          { format: "png" as const, type: "image/png", data: await renderPng(spec, job.row) },
        ];
        await Promise.all(outputs.map((o) => store("production", printFilePath(order.order_no, name(o.format)), o.data, o.type)));
        must(await db.from("print_files").upsert(outputs.map((o) => ({
          order_id: orderId, order_item_id: item.id, proof_id: proof.id, row_index: job!.index, format: o.format, filename: name(o.format),
          path: printFilePath(order.order_no, name(o.format)), bytes: o.data.byteLength, dpi: item.product.params.dpi,
          sha256: createHash("sha256").update(o.data).digest("hex"),
        })), { onConflict: "order_item_id,row_index,format" }).select("id"));
        created += 2;
      }
    }));
  }
  console.info(`[print] ${order.order_no}: ${created} files in ${Date.now() - started} ms, ${remaining} rows remaining`);
  return { created, remaining };
}
