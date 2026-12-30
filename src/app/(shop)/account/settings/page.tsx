import type { Metadata } from "next";
import { SettingsForms } from "@/components/settings-forms";
import { requirePage } from "@/server/auth";
import { must } from "@/server/supabase";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  const session = await requirePage("/account/settings");
  const account = must(await session.db.from("accounts").select("name, kind, vat_number, address").eq("id", session.accountId).single());
  return <><h1 className="mb-6 text-5xl">Settings</h1><SettingsForms accountName={account.name} kind={account.kind} defaults={{ name: session.name, email: session.email, phone: session.phone, vatNumber: account.vat_number, address: account.address }} /></>;
}
