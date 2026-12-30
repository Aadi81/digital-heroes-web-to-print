import { z } from "zod";
import { requireUser } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { getProduct } from "@/server/services/catalogue";
import type { DesignRow } from "@/server/services/designs";
import { quantityProblem } from "@/server/services/orders";
import { adminClient, must } from "@/server/supabase";
import { configProblem } from "@/lib/pricing";
import { hasErrors } from "@/lib/print/preflight";

async function check(design: DesignRow | null, quantity: number) {
  if (!design) throw new HttpError(404, "That design isn't in your account.");
  if (hasErrors(design.checks)) throw new HttpError(422, `Fix the artwork first: ${design.checks.find((c) => c.level === "error")!.detail}`);
  const problem = configProblem(await getProduct(design.product_id), design.config, quantity) ?? quantityProblem(design.rows.length, quantity);
  if (problem) throw new HttpError(422, problem);
}

/** Adds a design to the basket, or updates its quantity if it is already there. */
export const POST = route(async (request) => {
  const session = await requireUser();
  const input = await body(request, z.object({ designId: z.uuid(), quantity: z.number().int().positive() }));
  const { data: design } = await session.db.from("designs").select("*").eq("id", input.designId).eq("account_id", session.accountId).is("archived_at", null).maybeSingle();
  await check(design as DesignRow | null, input.quantity);
  const db = adminClient();
  const existing = must(await db.from("cart_items").update({ quantity: input.quantity }).eq("user_id", session.userId).eq("design_id", input.designId).select("id"));
  if (!existing.length) must(await db.from("cart_items").insert({ user_id: session.userId, design_id: input.designId, quantity: input.quantity }).select("id"));
});

export const PATCH = route(async (request) => {
  const session = await requireUser();
  const input = await body(request, z.object({ id: z.uuid(), quantity: z.number().int().positive() }));
  const { data } = await session.db.from("cart_items").select("id, design:designs(*)").eq("id", input.id).eq("user_id", session.userId).maybeSingle();
  await check((data?.design ?? null) as unknown as DesignRow | null, input.quantity);
  must(await adminClient().from("cart_items").update({ quantity: input.quantity }).eq("id", input.id).eq("user_id", session.userId).select("id"));
});

export const DELETE = route(async (request) => {
  const session = await requireUser();
  const input = await body(request, z.object({ id: z.uuid() }));
  must(await adminClient().from("cart_items").delete().eq("id", input.id).eq("user_id", session.userId).select("id"));
});
