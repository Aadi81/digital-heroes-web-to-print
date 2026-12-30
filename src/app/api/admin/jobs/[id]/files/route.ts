import { Readable } from "node:stream";
import { Zip, ZipPassThrough } from "fflate";
import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { HttpError, route } from "@/server/http";
import { download, signedUrls } from "@/server/print/storage";
import { loadOrder } from "@/server/services/orders";
import { must } from "@/server/supabase";

export const maxDuration = 300;

/** Production files for staff: ?file=<id> for one, otherwise a ZIP of the order directory. */
export const GET = route(async (request, ctx: RouteContext<"/api/admin/jobs/[id]/files">) => {
  const session = await requireAdmin();
  const { order } = await loadOrder(session, (await ctx.params).id);
  const query = new URL(request.url).searchParams;
  const fileId = query.get("file");
  if (fileId) {
    const { data: file } = await session.db.from("print_files").select("path, filename").eq("id", z.uuid().parse(fileId)).eq("order_id", order.id).maybeSingle();
    if (!file) throw new HttpError(404, "That file doesn't exist.");
    return Response.redirect((await signedUrls("production", [file.path], file.filename))[file.path], 302);
  }
  const format = z.enum(["pdf", "png"]).nullable().parse(query.get("format"));
  const files: { path: string; filename: string }[] = [];
  for (let from = 0; ; from += 1000) {
    let q = session.db.from("print_files").select("path, filename").eq("order_id", order.id).order("filename").range(from, from + 999);
    if (format) q = q.eq("format", format);
    const page = must(await q);
    files.push(...page);
    if (page.length < 1000) break;
  }
  if (!files.length) throw new HttpError(409, "There are no print files yet. They appear once a proof is approved.");

  // Files are fetched one at a time and streamed, so a 1,000-file job never sits in memory.
  async function* chunks() {
    const out: Uint8Array[] = [];
    let failure: Error | null = null;
    const zip = new Zip((error, data) => { if (error) failure = error; else out.push(data); });
    for (const file of files) {
      const entry = new ZipPassThrough(`${order.order_no}/${file.filename}`);
      zip.add(entry);
      entry.push(new Uint8Array(await download("production", file.path)), true);
      if (failure) throw failure;
      while (out.length) yield out.shift()!;
    }
    zip.end();
    while (out.length) yield out.shift()!;
  }
  return new Response(Readable.toWeb(Readable.from(chunks())) as ReadableStream, {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${order.order_no}${format ? `-${format}` : ""}.zip"`, "Cache-Control": "private, no-store" },
  });
});
