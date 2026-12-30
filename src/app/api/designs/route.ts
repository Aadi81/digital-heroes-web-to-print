import { requireUser } from "@/server/auth";
import { body, route } from "@/server/http";
import { designSchema } from "@/server/schemas";
import { saveDesign } from "@/server/services/designs";

export const POST = route(async (request) => saveDesign(await requireUser(), await body(request, designSchema)));
