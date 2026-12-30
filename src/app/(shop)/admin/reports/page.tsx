import type { Metadata } from "next";
import Link from "next/link";
import { ColumnChart, RowChart } from "@/components/charts";
import { formatPence } from "@/lib/pricing";
import { requirePage } from "@/server/auth";
import { adminClient, must } from "@/server/supabase";

export const metadata: Metadata = { title: "Reports" };
const RANGES = [["30", "30 days"], ["90", "90 days"], ["365", "12 months"]] as const;
interface Summary { orders: number; gross: number; net: number; vat: number; units: number; weeks: { week: string; net: number; orders: number }[]; divisions: { slug: string; name: string; net: number; units: number; orders: number }[] }

export default async function Reports({ searchParams }: PageProps<"/admin/reports">) {
  await requirePage("/admin/reports", "admin");
  const chosen = String((await searchParams).days), days = RANGES.some(([d]) => d === chosen) ? chosen : "90", since = new Date(Date.now() - Number(days) * 86_400_000).toISOString();
  const r = must(await adminClient().rpc("report_summary", { p_since: since })) as Summary, plural = (n: number, w: string) => `${n.toLocaleString("en-GB")} ${w}${n === 1 ? "" : "s"}`;
  const stats = [["Paid orders", r.orders.toLocaleString("en-GB")], ["Revenue, net", formatPence(r.net)], ["VAT collected", formatPence(r.vat)], ["Average order, net", formatPence(r.orders ? r.net / r.orders : 0)], ["Pieces ordered", r.units.toLocaleString("en-GB")]];
  const weeks = r.weeks.map((w) => ({ label: new Date(w.week).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }), value: w.net, shown: formatPence(w.net), detail: plural(w.orders, "order") }));
  const revenue = r.divisions.map((d) => ({ label: d.name, value: d.net, shown: formatPence(d.net), detail: plural(d.orders, "order") })).sort((a, b) => b.value - a.value);
  const units = r.divisions.map((d) => ({ label: d.name, value: d.units, shown: plural(d.units, "piece"), detail: "" })).sort((a, b) => b.value - a.value);
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><h1 className="text-5xl">Reports</h1><nav aria-label="Period" className="flex gap-2">{RANGES.map(([d, n]) => <Link key={d} href={`?days=${d}`} className="chip" aria-current={d === days ? "page" : undefined}>{n}</Link>)}</nav></div>
      <dl className="mb-5 grid grid-cols-2 gap-x-6 gap-y-5 rounded-xl bg-ink p-5 text-white sm:grid-cols-3 sm:p-6 lg:grid-cols-5">{stats.map(([k, v]) => <div key={k} className="flex flex-col-reverse"><dt className="text-sm text-white/75">{k}</dt><dd className="font-display text-2xl font-extrabold tabular-nums sm:text-3xl">{v}</dd></div>)}</dl>
      <section className="panel mb-5"><h2 className="mb-3 text-2xl">Net revenue by week</h2><ColumnChart bars={weeks} label="Net revenue by week" /></section>
      <div className="grid gap-5 lg:grid-cols-2"><section className="panel"><h2 className="mb-4 text-2xl">Net revenue by product family</h2><RowChart bars={revenue} /></section><section className="panel"><h2 className="mb-4 text-2xl">Pieces by product family</h2><RowChart bars={units} /></section></div>
      <section className="panel mt-5"><h2 className="text-2xl">Accounting</h2><p className="mb-4 mt-2 max-w-2xl text-soft">Paid orders in Xero&apos;s own format. Import the CSV by hand today. The JSON is what the Xero API takes when you connect it.</p><div className="flex flex-wrap gap-2"><a className="btn btn-primary" href={`/api/admin/xero?from=${since}`}>Download Xero CSV</a><a className="btn btn-quiet" href={`/api/admin/xero?format=json&from=${since}`}>View as JSON</a></div></section>
    </>
  );
}
