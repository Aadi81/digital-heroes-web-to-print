import { Mail } from "lucide-react";
import type { Metadata } from "next";
import { Badge, when } from "@/components/badges";
import { PageTitle } from "@/components/page-title";
import { requirePage } from "@/server/auth";
import { env } from "@/server/env";
import { must } from "@/server/supabase";

export const metadata: Metadata = { title: "Emails" };

export default async function Emails() {
  const session = await requirePage("/admin/emails", "admin");
  const mails = must(await session.db.from("notifications").select("*").order("created_at", { ascending: false }).limit(100)), live = !!(env.resendApiKey || env.smtpUrl);
  return (
    <><PageTitle icon={<Mail />} title="Emails">{live ? "Every notification the platform has sent, newest first." : "No email provider is connected, so messages are recorded here instead of being sent. Add RESEND_API_KEY or SMTP_URL to send them."}</PageTitle>
      {mails.length ? <ul className="space-y-2">{mails.map((m) => <li key={m.id}><details className="card"><summary className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4"><strong className="min-w-0 flex-1 basis-60">{m.subject}</strong><span className="text-sm text-soft">{m.recipient}</span><Badge kind={m.status === "sent" ? "good" : m.status === "failed" ? "warn" : "neutral"}>{m.status === "sent" ? "Sent" : m.status === "failed" ? "Failed" : "Recorded"}</Badge><time className="text-sm text-soft">{when(m.created_at)}</time></summary><p className="border-t border-line p-4 whitespace-pre-line break-words">{m.body}</p>{m.error ? <p className="px-4 pb-4 text-sm font-semibold text-bad">{m.error}</p> : null}</details></li>)}</ul> : <p className="panel text-soft">Nothing yet. The first order triggers the first email.</p>}</>
  );
}
