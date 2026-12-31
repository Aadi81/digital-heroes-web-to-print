import { ChartColumn, Download, IndianRupee, Layers, Percent, ShoppingBag, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ColumnChart, RowChart } from "@/components/charts";
import { formatMoney } from "@/lib/pricing";
import { PageTitle } from "@/components/page-title";
import { requirePage } from "@/server/auth";
import { adminClient, must } from "@/server/supabase";

export const metadata: Metadata = { title: "Reports" };
const RANGES = [["30", "30 days"], ["90", "90 days"], ["365", "12 months"]] as const;
interface Summary { orders: number; gross: number; net: number; vat: number; gst: { rate: number; net: number; tax: number }[]; units: number; weeks: { week: string; net: number; orders: number }[]; divisions: { slug: string; name: string; net: number; units: number; orders: number }[] }

export default async function Reports({ searchParams }: PageProps<"/admin/reports">) {
  await requirePage("/admin/reports", "admin");
  const chosen = String((await searchParams).days), days = RANGES.some(([d]) => d === chosen) ? chosen : "90", since = new Date(Date.now() - Number(days) * 86_400_000).toISOString();
  const r = must(await adminClient().rpc("report_summary", { p_since: since })) as Summary, plural = (n: number, w: string) => `${n.toLocaleString("en-IN")} ${w}${n === 1 ? "" : "s"}`;
  const stats = [[ShoppingBag, "Paid orders", r.orders.toLocaleString("en-IN")], [IndianRupee, "Revenue before GST", formatMoney(r.net)], [Percent, "GST collected", formatMoney(r.vat)], [TrendingUp, "Average order before GST", formatMoney(r.orders ? r.net / r.orders : 0)], [Layers, "Pieces ordered", r.units.toLocaleString("en-IN")]] as const;
  const weeks = r.weeks.map((w) => ({ label: new Date(w.week).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }), value: w.net, shown: formatMoney(w.net), detail: plural(w.orders, "order") }));
  const revenue = r.divisions.map((d) => ({ label: d.name, value: d.net, shown: formatMoney(d.net), detail: plural(d.orders, "order") })).sort((a, b) => b.value - a.value);
  const units = r.divisions.map((d) => ({ label: d.name, value: d.units, shown: plural(d.units, "piece"), detail: "" })).sort((a, b) => b.value - a.value);
  return (
    <>
      <PageTitle icon={<ChartColumn />} title="Reports" actions={<nav aria-label="Period" className="flex gap-2">{RANGES.map(([d, n]) => <Link key={d} href={`?days=${d}`} className="chip" aria-current={d === days ? "page" : undefined}>{n}</Link>)}</nav>} />
      <dl className="mb-5 grid grid-cols-2 gap-x-6 gap-y-5 rounded-xl bg-ink p-5 text-white sm:grid-cols-3 sm:p-6 lg:grid-cols-5">{stats.map(([Icon, k, v]) => <div key={k}><dt className="flex items-center gap-1.5 text-sm text-white/75"><Icon className="size-4 shrink-0 text-[#ff6cb0]" />{k}</dt><dd className="mt-1 font-display text-2xl font-extrabold tabular-nums">{v}</dd></div>)}</dl>
      <section className="panel mb-5"><h2 className="mb-3 text-2xl">Revenue before GST by week</h2><ColumnChart bars={weeks} label="Revenue before GST by week" /></section>
      <div className="grid gap-5 lg:grid-cols-2"><section className="panel"><h2 className="mb-4 text-2xl">Revenue before GST by product family</h2><RowChart bars={revenue} /></section><section className="panel"><h2 className="mb-4 text-2xl">Pieces by product family</h2><RowChart bars={units} /></section></div>
      <section className="panel mt-5"><h2 className="mb-3 text-2xl">GST by rate</h2>{r.gst.length ? <table className="w-full max-w-2xl text-left tabular-nums"><thead><tr className="border-b border-ink/40 text-sm"><th className="py-2 font-semibold">Rate</th><th className="py-2 text-right font-semibold">Taxable value</th><th className="py-2 text-right font-semibold">GST</th></tr></thead><tbody>{r.gst.map((g) => <tr key={g.rate} className="border-b border-line"><td className="py-2.5 font-bold">{Number(g.rate)}%</td><td className="py-2.5 text-right">{formatMoney(g.net)}</td><td className="py-2.5 text-right">{formatMoney(g.tax)}</td></tr>)}</tbody></table> : <p className="text-soft">No paid orders in this period.</p>}</section>
      <section className="panel mt-5"><h2 className="text-2xl">Accounting</h2><p className="mb-4 mt-2 max-w-2xl text-soft">Paid orders in Xero&apos;s own format. Import the CSV by hand today. The JSON is what the Xero API takes when you connect it.</p><div className="flex flex-wrap gap-2"><a className="btn btn-primary" href={`/api/admin/xero?from=${since}`}><Download />Download Xero CSV</a><a className="btn btn-quiet" href={`/api/admin/xero?format=json&from=${since}`}>View as JSON</a></div></section>
    </>
  );
}
