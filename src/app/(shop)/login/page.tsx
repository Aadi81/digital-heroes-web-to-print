import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { safeNext } from "@/lib/safe-next";
import { getSession } from "@/server/auth";

export const metadata: Metadata = { title: "Log in" };

export default async function Page({ searchParams }: PageProps<"/login">) {
  const next = safeNext((await searchParams).next);
  if (await getSession()) redirect(next || "/account");
  return <div className="wrap max-w-md pt-12"><h1 className="text-5xl">Log in</h1><p className="mb-7 mt-3 text-lg text-soft">Your orders, proofs and saved designs are waiting.</p><div className="panel"><AuthForm kind="login" next={next} /></div></div>;
}
