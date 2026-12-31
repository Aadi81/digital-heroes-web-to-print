import { Settings as SettingsIcon } from "lucide-react";
import type { Metadata } from "next";
import { SettingsForms } from "@/components/settings-forms";
import { PageTitle } from "@/components/page-title";
import { requirePage } from "@/server/auth";
import { must } from "@/server/supabase";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  const session = await requirePage("/account/settings");
  const account = must(await session.db.from("accounts").select("name, kind, vat_number, address").eq("id", session.accountId).single());
  return <><PageTitle icon={<SettingsIcon />} title="Settings" /><SettingsForms accountName={account.name} kind={account.kind} defaults={{ name: session.name, email: session.email, phone: session.phone, vatNumber: account.vat_number, address: account.address }} /></>;
}
