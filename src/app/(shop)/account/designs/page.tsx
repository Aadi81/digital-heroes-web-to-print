import type { Metadata } from "next";
import Link from "next/link";
import { DesignGrid } from "@/components/design-grid";
import { requirePage } from "@/server/auth";
import type { DesignRow } from "@/server/services/designs";
import { must } from "@/server/supabase";

export const metadata: Metadata = { title: "Saved designs" };

export default async function Designs() {
  const session = await requirePage("/account/designs");
  const designs = must(await session.db.from("designs").select("*").eq("account_id", session.accountId).is("archived_at", null).order("updated_at", { ascending: false }).limit(60)) as DesignRow[];
  return <><h1 className="mb-6 text-5xl">Saved designs</h1>{designs.length ? <DesignGrid designs={designs} /> : <div className="panel"><p>You haven&apos;t saved a design yet. Anything you save in the designer is kept here.</p><Link href="/products" className="btn btn-primary mt-4">Choose a product</Link></div>}</>;
}
