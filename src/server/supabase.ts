import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { env } from "./env";

/** Acts as the signed-in visitor. Row Level Security applies to everything it reads. */
export async function userClient() {
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); }
        catch { /* Server Components can't set cookies; proxy.ts refreshes them instead. */ }
      },
    },
  });
}

const stateless = { auth: { persistSession: false, autoRefreshToken: false } };

/** Bypasses Row Level Security. Only use it after the caller has been authorised. */
export const adminClient = () => createClient(env.supabaseUrl, env.supabaseSecretKey, stateless);

/** Anonymous reads of the public catalogue, safe to cache between visitors. */
export const publicClient = () => createClient(env.supabaseUrl, env.supabasePublishableKey, stateless);

/** Acts as the holder of a bearer token, for the future mobile app. */
export const bearerClient = (token: string) =>
  createClient(env.supabaseUrl, env.supabasePublishableKey, { ...stateless, global: { headers: { Authorization: `Bearer ${token}` } } });

/** Unwraps a Supabase result or throws its error. */
export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}
