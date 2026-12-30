import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { safeNext } from "@/lib/safe-next";
import { getSession } from "@/server/auth";

export const metadata: Metadata = { title: "Create an account" };

export default async function Page({ searchParams }: PageProps<"/signup">) {
  const next = safeNext((await searchParams).next);
  if (await getSession()) redirect(next || "/account");
  return <div className="wrap max-w-md pt-12"><h1 className="text-5xl">Create an account</h1><p className="mb-7 mt-3 text-lg text-soft">Save designs, approve proofs and reorder in one click.</p><div className="panel"><AuthForm kind="signup" next={next} /></div></div>;
}
