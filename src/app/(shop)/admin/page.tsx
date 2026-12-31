import { Archive, ClipboardList, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, day, StageBadge } from "@/components/badges";
import { StageIcon } from "@/components/icons";
import type { JobRow } from "@/components/order-list";
import { formatMoney } from "@/lib/pricing";
import { STAGES } from "@/lib/status";
import { PageTitle } from "@/components/page-title";
import { requirePage } from "@/server/auth";
import { getCatalogue } from "@/server/services/catalogue";
import { must } from "@/server/supabase";

export const metadata: Metadata = { title: "Jobs" };
const SIZE = 25;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The searchable job database: status, customer, date and product type. */
export default async function Jobs({ searchParams }: PageProps<"/admin">) {
  const session = await requirePage("/admin", "admin"), raw = await searchParams;
  const get = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string).trim() : "");
  const f = { q: get("q"), stage: get("stage"), division: get("division"), from: get("from"), to: get("to"), ready: get("ready"), archived: get("archived") };
  const page = Math.max(1, Math.floor(Number(get("page"))) || 1), archived = f.archived === "1";
  const { divisions } = await getCatalogue();

  let query = session.db.from("jobs").select("*", { count: "exact" });
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  const term = f.q.replace(/[^\p{L}\p{N}@.\-_ ']/gu, " ").trim(); // characters PostgREST treats as syntax
  if (term) query = query.or(["order_no", "customer_name", "customer_email", "summary"].map((c) => `${c}.ilike."%${term}%"`).join(","));
  if (STAGES.some((s) => s.id === f.stage)) query = query.eq("stage", f.stage);
  if (divisions.some((d) => d.slug === f.division)) query = query.contains("divisions", [f.division]);
  if (DATE.test(f.from)) query = query.gte("created_at", f.from);
  if (DATE.test(f.to)) query = query.lte("created_at", `${f.to}T23:59:59.999Z`);
  if (f.ready) query = query.eq("ready", f.ready === "yes");
  const [result, counts] = await Promise.all([
    query.order("created_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1),
    Promise.all(STAGES.map(async (s) => (await session.db.from("orders").select("id", { count: "exact", head: true }).eq("stage", s.id).is("archived_at", null)).count ?? 0))]);
  const jobs = (result.error?.code === "PGRST103" ? [] : must(result)) as unknown as JobRow[], total = result.count ?? 0, pages = Math.ceil(total / SIZE);
  const link = (patch: Record<string, string>) => { const q = new URLSearchParams(Object.entries({ ...f, ...patch }).filter(([, v]) => v)); return `/admin${q.size ? `?${q}` : ""}`; };
  const filtered = Object.entries(f).some(([k, v]) => v && k !== "archived");
  return (
    <>
      <PageTitle icon={archived ? <Archive /> : <ClipboardList />} title={archived ? "Archive" : "Jobs"} actions={<Link href={archived ? "/admin" : "/admin?archived=1"} className="btn btn-quiet">{archived ? <ClipboardList /> : <Archive />}{archived ? "Back to live jobs" : "Open the archive"}</Link>} />
      {!archived ? <nav aria-label="Pipeline" className="mb-5 grid grid-cols-3 gap-2 lg:grid-cols-6">{STAGES.map((s, i) => <Link key={s.id} href={link({ stage: f.stage === s.id ? "" : s.id })} aria-current={f.stage === s.id ? "true" : undefined} className="card card-link group p-3 aria-[current=true]:bg-ink aria-[current=true]:text-white sm:p-4"><StageIcon stage={s.id} className="float-right size-5 text-accent group-aria-[current=true]:text-white" /><span className="block font-display text-3xl font-extrabold tabular-nums">{counts[i]}</span><span className="text-sm font-semibold">{s.name}</span></Link>)}</nav> : null}
      <form className="panel mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_auto] lg:items-end">
        {archived ? <input type="hidden" name="archived" value="1" /> : null}
        <div className="sm:col-span-2 lg:col-span-1"><label className="label" htmlFor="q">Search</label><input id="q" name="q" type="search" className="field" defaultValue={f.q} placeholder="Order, customer or product" /></div>
        <div><label className="label" htmlFor="stage">Status</label><select id="stage" name="stage" className="field" defaultValue={f.stage}><option value="">Any</option>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        <div><label className="label" htmlFor="division">Product type</label><select id="division" name="division" className="field" defaultValue={f.division}><option value="">Any</option>{divisions.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}</select></div>
        <div><label className="label" htmlFor="ready">Files</label><select id="ready" name="ready" className="field" defaultValue={f.ready}><option value="">Any</option><option value="yes">Unlocked</option><option value="no">Locked</option></select></div>
        <div><label className="label" htmlFor="from">From</label><input id="from" name="from" type="date" className="field" defaultValue={f.from} /></div><div><label className="label" htmlFor="to">To</label><input id="to" name="to" type="date" className="field" defaultValue={f.to} /></div>
        <button className="btn btn-primary"><Search />Filter</button>
      </form>
      <p className="mb-3 text-sm text-soft" role="status">{total} job{total === 1 ? "" : "s"}{filtered ? <> match. <Link className="link" href={archived ? "/admin?archived=1" : "/admin"}>Clear filters</Link></> : null}</p>
      {jobs.length ? (
        <ul className="space-y-2">{jobs.map((j) => (
          <li key={j.id}><Link href={`/admin/jobs/${j.order_no}`} className="grid gap-x-5 gap-y-2 card card-link p-4 sm:grid-cols-[1fr_auto] lg:grid-cols-[7rem_1.2fr_2fr_9rem_9rem_7rem] lg:items-center">
            <span className="font-bold tabular-nums">{j.order_no}</span><span className="min-w-0 sm:text-right lg:text-left"><span className="block truncate font-semibold">{j.customer_name}</span><span className="block truncate text-sm text-soft">{j.customer_email}</span></span>
            <span className="min-w-0 truncate sm:col-span-2 lg:col-span-1">{j.summary}</span><span><StageBadge stage={j.stage} staff /></span>
            <span className="sm:justify-self-end lg:justify-self-start">{j.ready ? <Badge kind="good">Files unlocked</Badge> : <Badge>{j.payment_status === "unpaid" ? "Not paid" : `Locked, ${j.unlocked}/${j.lines}`}</Badge>}</span>
            <span className="flex justify-between gap-3 tabular-nums sm:col-span-2 lg:col-span-1 lg:block lg:text-right"><strong>{formatMoney(j.gross_pence)}</strong><span className="block text-sm text-soft">{day(j.created_at)}</span></span></Link></li>))}</ul>
      ) : <p className="panel text-soft">{filtered ? "No jobs match these filters." : archived ? "Completed jobs you archive are kept here." : "New orders appear here the moment they're placed."}</p>}
      {pages > 1 ? <nav aria-label="Pages" className="mt-6 flex items-center gap-3">{page > 1 ? <Link className="btn btn-quiet" href={link({ page: String(page - 1) })}>Newer</Link> : null}<span className="tabular-nums">Page {page} of {pages}</span>{page < pages ? <Link className="btn btn-quiet" href={link({ page: String(page + 1) })}>Older</Link> : null}</nav> : null}
    </>
  );
}
