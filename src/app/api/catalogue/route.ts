import { route } from "@/server/http";
import { getCatalogue } from "@/server/services/catalogue";

export const GET = route(async () => getCatalogue());
