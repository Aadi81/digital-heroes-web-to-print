import "server-only";
import type { DesignDoc } from "@/lib/types";
import { adminClient, must } from "../supabase";

export type Bucket = "artwork" | "proofs" | "production";

export async function download(bucket: Bucket, path: string): Promise<Buffer> {
  const blob = must(await adminClient().storage.from(bucket).download(path));
  return Buffer.from(await blob.arrayBuffer());
}

export async function store(bucket: Bucket, path: string, data: Uint8Array, contentType: string) {
  must(await adminClient().storage.from(bucket).upload(path, data, { contentType, upsert: true }));
}

/** Short-lived links. The caller must already have checked that this person may see the files. */
export async function signedUrls(bucket: Bucket, paths: string[], downloadName?: string): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const list = must(await adminClient().storage.from(bucket).createSignedUrls(paths, 3600, downloadName ? { download: downloadName } : undefined));
  return Object.fromEntries(list.filter((f) => f.path && f.signedUrl).map((f) => [f.path!, f.signedUrl!]));
}

/** Every stored file a design needs in order to render. */
export function assetPaths(doc: DesignDoc): string[] {
  const paths = doc.elements.flatMap((el) => (el.type === "image" ? [el.path] : []));
  if (doc.upload) paths.push(doc.upload.preview, doc.upload.path);
  return [...new Set(paths)];
}

export type Assets = Record<string, Buffer>;
export async function loadAssets(doc: DesignDoc): Promise<Assets> {
  return Object.fromEntries(await Promise.all(assetPaths(doc).map(async (p) => [p, await download("artwork", p)] as const)));
}
