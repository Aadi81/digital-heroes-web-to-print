import type { Metadata } from "next";
import Link from "next/link";
import { SetupForm } from "@/components/setup-form";
import { isSetUp } from "@/server/services/setup";

export const metadata: Metadata = { title: "Set up", robots: { index: false } };

/** Always asks the database, never a prebuilt copy. */
export const dynamic = "force-dynamic";

export default async function Setup() {
  let state: "ready" | "done" | "no-database" = "ready";
  try { if (await isSetUp()) state = "done"; } catch (error) { console.error("[setup]", error); state = "no-database"; }
  return (
    <div className="wrap max-w-2xl pt-12"><h1 className="mb-6 text-5xl">Set up Sixfold</h1>
      {state === "done" ? <div className="panel"><p>Setup is finished, so this page is closed.</p><Link href="/login" className="btn btn-primary mt-4">Log in</Link></div>
        : state === "no-database" ? <div className="panel space-y-3"><h2 className="text-2xl">The database isn&apos;t ready</h2><p>Check the three Supabase environment variables, and run <code>supabase/setup.sql</code> in the Supabase SQL editor. Then refresh this page.</p></div> : <SetupForm />}
    </div>
  );
}
