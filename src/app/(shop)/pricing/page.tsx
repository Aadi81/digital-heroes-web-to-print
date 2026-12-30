import type { Metadata } from "next";
import { Calculator } from "@/components/calculator";
import { getCatalogue } from "@/server/services/catalogue";

export const metadata: Metadata = { title: "Prices" };

export default async function Pricing() {
  const { products } = await getCatalogue();
  return <div className="wrap pt-10"><h1 className="mb-3 text-5xl sm:text-6xl">Prices, straight away</h1><p className="mb-7 max-w-xl text-lg text-soft">Choose a product and set the size. The total includes VAT and UK delivery, and it is what you pay at checkout.</p><Calculator products={products} /></div>;
}
