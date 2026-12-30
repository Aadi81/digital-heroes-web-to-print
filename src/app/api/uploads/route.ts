import { z } from "zod";
import { requireUser, type Session } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { signedUrls } from "@/server/print/storage";
import { beginUpload, finishUpload } from "@/server/services/designs";
import { adminClient } from "@/server/supabase";

export const maxDuration = 60;

/** Staff may attach revised artwork to a customer's order; everyone else uploads to their own account. */
async function targetAccount(session: Session, orderId?: string): Promise<string> {
  if (!orderId || session.role !== "admin") return session.accountId;
  const { data } = await adminClient().from("orders").select("account_id").eq("id", orderId).maybeSingle();
  if (!data) throw new HttpError(404, "We couldn't find that order.");
  return data.account_id;
}

export const POST = route(async (request) => {
  const session = await requireUser();
  const input = await body(request, z.object({ size: z.number().int().positive("The file is empty"), orderId: z.uuid().optional() }));
  return beginUpload(await targetAccount(session, input.orderId), input.size);
});

export const PUT = route(async (request) => {
  const session = await requireUser();
  const input = await body(request, z.object({ path: z.string().max(200), orderId: z.uuid().optional() }));
  const file = await finishUpload(await targetAccount(session, input.orderId), input.path);
  return { ...file, url: (await signedUrls("artwork", [file.preview]))[file.preview] };
});
