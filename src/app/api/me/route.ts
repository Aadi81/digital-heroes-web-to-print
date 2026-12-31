import { getSession } from "@/server/auth";
import { route } from "@/server/http";

/** The visitor's own header state: staff link and basket count. */
export const GET = route(async () => {
  const session = await getSession();
  if (!session) return Response.json(null);
  const { count } = await session.db.from("cart_items").select("id", { count: "exact", head: true }).eq("user_id", session.userId);
  return { admin: session.role === "admin", basket: count ?? 0 };
});
