import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import nodemailer from "nodemailer";
import { env } from "../env";
import { adminClient } from "../supabase";

export interface Mail { to: string; orderId?: string; kind: string; subject: string; lines: string[]; action?: { label: string; path: string } }

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function html(mail: Mail) {
  const button = mail.action ? `<p style="margin:28px 0"><a href="${env.siteUrl}${mail.action.path}" style="background:#D6006C;color:#fff;padding:13px 22px;border-radius:6px;text-decoration:none;font-weight:700">${escape(mail.action.label)}</a></p>` : "";
  return `<div style="background:#EDEEF0;padding:32px 16px;font-family:Arial,sans-serif;color:#15171A"><div style="max-width:540px;margin:auto;background:#fff;border-radius:10px;padding:32px">` +
    `<p style="font-weight:800;font-size:18px;margin:0 0 24px">Sixfold</p><h1 style="font-size:22px;margin:0 0 16px">${escape(mail.subject)}</h1>` +
    mail.lines.map((l) => `<p style="line-height:1.6;margin:0 0 12px">${escape(l)}</p>`).join("") + button + "</div></div>";
}

const muted = new AsyncLocalStorage<true>();
/** Records emails without sending them, for sample data. */
export const withoutSending = <T>(work: () => Promise<T>) => muted.run(true, work);

/**
 * Sends a notification and records it. Resend is used when RESEND_API_KEY is set, SMTP when SMTP_URL is,
 * otherwise the message is only recorded, where staff can read it under Emails.
 * A mail problem never breaks the order that triggered it.
 */
export async function notify(mail: Mail): Promise<void> {
  let status: "sent" | "logged" | "failed" = "logged", error: string | null = null;
  const text = [...mail.lines, mail.action ? `${mail.action.label}: ${env.siteUrl}${mail.action.path}` : ""].join("\n\n").trim();
  try {
    if (muted.getStore()) status = "logged";
    else if (env.resendApiKey) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: env.emailFrom, to: mail.to, subject: mail.subject, html: html(mail), text }), signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`Resend answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
      status = "sent";
    } else if (env.smtpUrl) {
      await nodemailer.createTransport(env.smtpUrl, { connectionTimeout: 10_000 } as never).sendMail({ from: env.emailFrom, to: mail.to, subject: mail.subject, html: html(mail), text });
      status = "sent";
    }
  } catch (e) { status = "failed"; error = e instanceof Error ? e.message : String(e); console.error("[email]", error); }
  const { error: logError } = await adminClient().from("notifications").insert({ order_id: mail.orderId, recipient: mail.to, kind: mail.kind, subject: mail.subject, body: text, status, error });
  if (logError) console.error("[email] could not record notification", logError.message);
}

/** Staff mailbox for change requests and approvals: STUDIO_EMAIL, or every administrator. */
export async function notifyStudio(mail: Omit<Mail, "to">) {
  if (process.env.STUDIO_EMAIL) return notify({ ...mail, to: process.env.STUDIO_EMAIL });
  const { data } = await adminClient().from("profiles").select("email").eq("role", "admin").eq("suspended", false);
  await Promise.all((data ?? []).map((p) => notify({ ...mail, to: p.email })));
}
