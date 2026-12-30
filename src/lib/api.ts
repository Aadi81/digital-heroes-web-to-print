/** Calls our own API from the browser and turns problems into readable messages. */
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

export async function api<T = unknown>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { method: options.method ?? (options.body === undefined ? "GET" : "POST"), headers: options.body === undefined ? undefined : { "Content-Type": "application/json" }, body: options.body === undefined ? undefined : JSON.stringify(options.body) });
  } catch { throw new ApiError("You seem to be offline. Check your connection and try again.", 0); }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(data?.error ?? "Something went wrong. Try again in a moment.", response.status);
  return data as T;
}

/** Uploads straight to storage with a one-time link, then has the server check the file. */
export async function uploadArtwork(file: File, orderId?: string) {
  const { path, url } = await api<{ path: string; url: string }>("/api/uploads", { body: { size: file.size, orderId } });
  const sent = await fetch(url, { method: "PUT", body: file, headers: { "Content-Type": "application/octet-stream" } }).catch(() => null);
  if (!sent?.ok) throw new ApiError("The upload was interrupted. Try again.", sent?.status ?? 0);
  return api<{ path: string; preview: string; url: string; mime: "application/pdf" | "image/png" | "image/svg+xml"; pxW: number; pxH: number; mmW?: number; mmH?: number }>("/api/uploads", { method: "PUT", body: { path, orderId } });
}
