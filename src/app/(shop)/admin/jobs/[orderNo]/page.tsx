import { Archive, CircleArrowRight, Download, History, LockKeyhole, LockKeyholeOpen, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Pipeline, ProofBadge, StageBadge, when } from "@/components/badges";
import { ProofImages, ProofLog, type ProofEvent } from "@/components/proof-history";
import { StaffRevision } from "@/components/staff-revision";
import { ActionButton } from "@/components/ui";
import { taxLines } from "@/lib/gst";
import { formatMoney } from "@/lib/pricing";
import { stageInfo } from "@/lib/status";
import { requirePage } from "@/server/auth";
import { HttpError } from "@/server/http";
import { signedUrls } from "@/server/print/storage";
import { loadOrder, NEXT_STAGE } from "@/server/services/orders";
import { must } from "@/server/supabase";

export async function generateMetadata({ params }: PageProps<"/admin/jobs/[orderNo]">): Promise<Metadata> { return { title: `Job ${(await params).orderNo}` }; }
export const maxDuration = 300;
const SHOWN = 40;
const size = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

export default async function Job({ params }: PageProps<"/admin/jobs/[orderNo]">) {
  const { orderNo } = await params;
  const session = await requirePage(`/admin/jobs/${orderNo}`, "admin");
  const { order, items, proofs } = await loadOrder(session, orderNo).catch((e) => { if (e instanceof HttpError) notFound(); throw e; });
  const [events, log, files, urls] = await Promise.all([
    session.db.from("order_events").select("*").eq("order_id", order.id).order("id", { ascending: false }), session.db.from("proof_events").select("*").eq("order_id", order.id).order("id"),
    Promise.all(items.map((i) => session.db.from("print_files").select("id, filename, format, bytes, dpi, row_index", { count: "exact" }).eq("order_item_id", i.id).order("row_index").order("format").limit(SHOWN))), signedUrls("proofs", proofs.flatMap((p) => p.images))]);
  const paid = order.payment_status === "paid", next = NEXT_STAGE[order.stage], unlocked = items.filter((i) => i.files_unlocked_at).length;
  const made = files.reduce((n, f) => n + (f.count ?? 0), 0), expected = items.filter((i) => i.files_unlocked_at).reduce((n, i) => n + i.files_expected, 0);
  const canAdvance = next && paid && (next !== "production" || unlocked === items.length), act = `/api/admin/jobs/${order.id}`;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-5xl">{order.order_no}</h1><p className="mt-2 flex flex-wrap items-center gap-2 text-soft"><StageBadge stage={order.stage} staff />{paid ? unlocked === items.length ? <Badge kind="good">Ready for production</Badge> : <Badge>Files locked, {unlocked}/{items.length} approved</Badge> : <Badge kind="warn">Not paid</Badge>}{order.archived_at ? <Badge>Archived</Badge> : null} {when(order.created_at)}</p></div>
        <div className="flex flex-wrap items-start gap-2">
          {canAdvance ? <ActionButton path={act} body={{ action: "advance" }} className="btn btn-primary" busy="Moving…"><CircleArrowRight />Move to {stageInfo(next).name.toLowerCase()}</ActionButton> : null}
          {made ? <><a className="btn btn-quiet" href={`${act}/files`}><Download />Download all, ZIP</a>{made > 4 ? <a className="btn btn-quiet" href={`${act}/files?format=pdf`}>PDFs only</a> : null}</> : null}
          {order.archived_at ? <ActionButton path={act} body={{ action: "restore" }}>Restore</ActionButton> : order.stage === "completed" || !paid ? <ActionButton path={act} body={{ action: "archive" }}><Archive />Archive</ActionButton> : null}
        </div></header>
      <Pipeline stage={order.stage} />
      {paid && !canAdvance && !["completed"].includes(order.stage) ? <p className="rounded-md bg-ink/5 px-4 py-3 font-semibold">{order.stage === "artwork" ? "The customer asked for changes. Issue a new proof to move this job on." : "Waiting for the customer to approve. Print files stay locked until then."}</p> : null}
      {paid && made < expected ? <div className="flex flex-wrap items-center gap-4 rounded-md bg-warn/10 px-4 py-3"><p className="font-semibold text-warn">{made} of {expected} print files written.</p><ActionButton path={act} body={{ action: "generate" }} busy="Writing files…">Write the rest now</ActionButton></div> : null}
      {paid && items.some((i) => !proofs.some((p) => p.order_item_id === i.id)) ? <ActionButton path={act} body={{ action: "issue-first-proofs" }} className="btn btn-primary" busy="Making proofs…">Issue the first proof</ActionButton> : null}
      {items.map((item, n) => {
        const own = proofs.filter((p) => p.order_item_id === item.id), latest = own[0], list = must(files[n]), p = item.product.params;
        const material = p.materials.find((m) => m.id === item.config.material)?.name, options = p.options.map((g) => `${g.name}: ${g.choices.find((c) => c.id === item.config.options[g.id])?.name ?? g.choices[0].name}`);
        const specs = [["Quantity", item.quantity.toLocaleString("en-IN")], ["Size", `${item.config.w} × ${item.config.h} mm, ${item.config.shape}`], ["Material", material ?? ""], ...options.map((o) => o.split(": ")), ["GST rate", `${Number(item.gst_rate)}%`], ["Bleed", `${p.bleed_mm} mm`], ["Resolution", `${p.dpi} dpi`], ["Artwork", item.kind === "upload" ? "Uploaded file" : "Made in the designer"], ["CSV rows", String(item.rows.length || "None")]];
        return (
          <section key={item.id} className="panel" aria-labelledby={`l${item.line_no}`}>
            <h2 id={`l${item.line_no}`} className="text-2xl">Line {item.line_no}: {item.name}</h2><p className="text-soft">{item.product.name}</p>
            <div className="mt-5 grid gap-7 lg:grid-cols-[1fr_1.4fr_1fr]">
              <dl className="text-sm">{specs.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line py-2"><dt className="text-soft">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl>
              <div>{latest ? <><p className="mb-3 flex items-center gap-2 font-bold">Proof v{latest.version} <ProofBadge status={latest.status} /></p><ProofImages proof={latest} urls={urls} product={item.product.name} /></> : <p className="text-soft">No proof yet.</p>}</div>
              <div><h3 className="mb-3 text-lg">Approval log</h3><ProofLog events={(must(log) as ProofEvent[]).filter((e) => own.some((x) => x.id === e.proof_id))} proofs={own} /></div>
            </div>
            <div className="mt-6 border-t border-line pt-5">
              {item.files_unlocked_at ? <>
                <h3 className="flex items-center gap-2 text-lg"><LockKeyholeOpen className="size-5 text-good" />Production files</h3><p className="mb-3 break-all text-sm text-soft">orders/{order.order_no}/ holds {files[n].count ?? 0} of {item.files_expected} files for this line</p>
                <ul className="grid gap-x-6 text-sm md:grid-cols-2">{list.map((f) => <li key={f.id} className="flex min-h-11 items-center justify-between gap-3 border-b border-line"><a className="link min-w-0 truncate py-2" href={`${act}/files?file=${f.id}`}>{f.filename}</a><span className="shrink-0 tabular-nums text-soft">{size(f.bytes)}</span></li>)}</ul>
                {(files[n].count ?? 0) > SHOWN ? <p className="mt-2 text-sm text-soft">First {SHOWN} shown. The ZIP has them all.</p> : null}
              </> : paid && latest ? <StaffRevision itemId={item.id} orderId={order.id} version={latest.version + 1} variable={item.rows.length > 0} designHref={`/design/${item.product.slug}?revise=${item.id}`} /> : <p className="flex items-center gap-2 text-sm text-soft"><LockKeyhole className="size-4" />Files unlock when the customer approves the proof.</p>}
            </div>
          </section>);
      })}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel"><h2 className="mb-3 flex items-center gap-2 text-xl"><UserRound className="size-5 text-accent" />Customer</h2><p className="font-semibold">{order.contact.name}</p><p><a className="link" href={`mailto:${order.contact.email}`}>{order.contact.email}</a>{order.contact.phone ? `, ${order.contact.phone}` : ""}</p><p className="mt-2">{[order.address.line1, order.address.line2, order.address.city, order.address.state, order.address.postcode, order.address.country].filter(Boolean).join(", ")}</p>{order.notes ? <p className="mt-3 rounded-md bg-paper p-3">{order.notes}</p> : null}
          <p className="mt-4 border-t border-line pt-3 tabular-nums">Before tax {formatMoney(order.net_pence)}, {taxLines(items.map((i) => ({ rate: Number(i.gst_rate), tax: i.vat_pence })), order.address.state).map((t) => `${t.label} ${formatMoney(t.paise)}, `)}<strong>total {formatMoney(order.gross_pence)}</strong>. <a className="link" href={`/api/orders/${order.id}/invoice`}>Invoice</a> <Link className="link ml-2" href={`/admin?q=${encodeURIComponent(order.contact.email)}`}>Other jobs</Link></p></section>
        <section className="panel"><h2 className="mb-3 flex items-center gap-2 text-xl"><History className="size-5 text-accent" />Activity</h2><ol className="max-h-80 space-y-2.5 overflow-auto text-sm">{must(events).map((e) => <li key={e.id} className="flex justify-between gap-4"><span>{e.message}<span className="text-soft"> by {e.actor_name}</span></span><time className="shrink-0 text-soft">{when(e.created_at)}</time></li>)}</ol></section>
      </div>
    </div>
  );
}
