import { z } from "zod";
import { body, HttpError, route } from "@/server/http";
import { configSchema } from "@/server/schemas";
import { getProduct } from "@/server/services/catalogue";
import { configProblem, quote } from "@/lib/pricing";

/** Public price check. The web calculator prices locally; this is for other clients such as a mobile app. */
export const POST = route(async (request) => {
  const input = await body(request, z.object({ productId: z.uuid(), config: configSchema, quantity: z.number().int() }));
  const product = await getProduct(input.productId);
  const problem = configProblem(product, input.config, input.quantity);
  if (problem) throw new HttpError(422, problem);
  return quote(product, input.config, input.quantity);
});
