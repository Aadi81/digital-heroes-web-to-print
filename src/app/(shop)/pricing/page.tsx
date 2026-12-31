import { Calculator as CalculatorIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Calculator } from "@/components/calculator";
import { DivisionIcon } from "@/components/icons";
import { PageTitle } from "@/components/page-title";
import { SELLER_STATE } from "@/lib/gst";
import { getCatalogue } from "@/server/services/catalogue";

export const metadata: Metadata = { title: "Prices" };

export default async function Pricing() {
  const { products } = await getCatalogue();
  const rates = [...new Set(products.map((p) => p.gst_rate))].sort((a, b) => a - b);
  return (
    <div className="wrap pt-10">
      <PageTitle large icon={<CalculatorIcon />} title="Prices, straight away">Choose a product and set the size. The total includes GST and delivery in India, and it is what you pay at checkout.</PageTitle>
      <Calculator products={products} />
      <section className="pt-16" aria-labelledby="gst"><h2 id="gst" data-reveal="" className="text-3xl sm:text-4xl">GST by product</h2>
        <p data-reveal="" className="mb-6 mt-2 max-w-2xl text-soft">Every product has its own rate, already inside the price above. Invoices show CGST and SGST for deliveries in {SELLER_STATE}, and IGST for every other state.</p>
        <div className="grid gap-4 md:grid-cols-3">{rates.map((r, i) => <div key={r} data-reveal="" style={{ "--i": i } as React.CSSProperties} className="card p-5 sm:p-6"><h3 className="text-5xl tabular-nums">{r}%</h3>
          <ul className="mt-4 divide-y divide-line border-t border-line">{products.filter((p) => p.gst_rate === r).map((p) => <li key={p.id}><Link href={`/products/${p.slug}`} className="flex min-h-11 items-center gap-2.5 font-semibold transition-colors hover:text-accent-deep"><DivisionIcon slug={p.division_slug} className="size-4 text-accent" />{p.name}</Link></li>)}</ul></div>)}</div>
      </section>
    </div>
  );
}
