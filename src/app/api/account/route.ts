import { z } from "zod";
import { requireUser } from "@/server/auth";
import { body, route } from "@/server/http";
import { addressSchema } from "@/server/schemas";
import { adminClient, must } from "@/server/supabase";

/** Profile and account settings. */
export const PATCH = route(async (request) => {
  const session = await requireUser();
  const input = await body(request, z.object({
    name: z.string().trim().min(2, "Enter your name").max(80), phone: z.string().trim().max(30), accountName: z.string().trim().min(2, "Enter an account name").max(120),
    kind: z.enum(["personal", "business"]), vatNumber: z.string().trim().max(20), address: addressSchema.nullable(),
  }));
  const db = adminClient();
  must(await db.from("profiles").update({ full_name: input.name, phone: input.phone }).eq("id", session.userId).select("id"));
  must(await db.from("accounts").update({ name: input.accountName, kind: input.kind, vat_number: input.vatNumber, ...(input.address ? { address: input.address } : {}) }).eq("id", session.accountId).select("id"));
});
