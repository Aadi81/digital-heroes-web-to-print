import { requireUser } from "@/server/auth";
import { body, route } from "@/server/http";
import { designSchema } from "@/server/schemas";
import { archiveDesign, saveDesign } from "@/server/services/designs";

type Context = RouteContext<"/api/designs/[id]">;
export const PUT = route(async (request, ctx: Context) => saveDesign(await requireUser(), await body(request, designSchema), (await ctx.params).id));
export const DELETE = route(async (_request, ctx: Context) => archiveDesign(await requireUser(), (await ctx.params).id));
