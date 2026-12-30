import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";

/** An error whose message is safe and useful to show to the person who caused it. */
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Wraps a route handler: known problems become clear JSON errors, unknown ones are logged and hidden. */
export function route<C>(handler: (request: Request, context: C) => Promise<Response | object | void>) {
  return async (request: Request, context: C): Promise<Response> => {
    try {
      assertSameOrigin(request);
      const result = await handler(request, context);
      return result instanceof Response ? result : NextResponse.json(result ?? { ok: true });
    } catch (error) {
      if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
      if (error instanceof z.ZodError) {
        const issue = error.issues[0];
        return NextResponse.json({ error: `${issue.path.join(".") || "Request"}: ${issue.message}` }, { status: 400 });
      }
      const message = error instanceof Error ? error.message : String(error);
      const gate = message.match(/(?:APPROVAL|PRODUCTION)_GATE: (.+)/)?.[1];
      if (gate) return NextResponse.json({ error: gate[0].toUpperCase() + gate.slice(1) + "." }, { status: 409 });
      console.error(`[api] ${request.method} ${new URL(request.url).pathname}`, error);
      return NextResponse.json({ error: "Something went wrong on our side. Try again in a moment." }, { status: 500 });
    }
  };
}

/** Cookie-authenticated writes must come from our own pages (CSRF protection). */
function assertSameOrigin(request: Request) {
  if (request.method === "GET" || request.method === "HEAD") return;
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host")))
    throw new HttpError(403, "This request came from another site.");
}

export async function body<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  let json: unknown;
  try { json = await request.json(); } catch { throw new HttpError(400, "The request body isn't valid JSON."); }
  return schema.parse(json);
}
