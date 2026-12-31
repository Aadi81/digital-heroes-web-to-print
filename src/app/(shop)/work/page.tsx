import { Images } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkFilter, WorkView } from "@/components/work-filter";
import { WorkGrid } from "@/components/work-grid";
import { PageTitle } from "@/components/page-title";
import { getCatalogue } from "@/server/services/catalogue";

export const metadata: Metadata = { title: "Work" };

export default async function Work() {
  const { divisions, products, gallery } = await getCatalogue();
  const families = divisions.map(({ slug, name }) => ({ slug, name })), grid = <WorkGrid items={gallery} products={products} />;
  return (
    <div className="wrap pt-10">
      <PageTitle large icon={<Images />} title="Off the press">Sample pieces from all six divisions, drawn from the artwork that prints them.</PageTitle>
      <Suspense fallback={<WorkView divisions={families}>{grid}</WorkView>}><WorkFilter divisions={families}>{grid}</WorkFilter></Suspense>
    </div>
  );
}
