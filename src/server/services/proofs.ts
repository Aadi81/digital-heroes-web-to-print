import "server-only";
import type { Check, Config, DesignDoc, DesignKind, Product, ProofStatus, Stage, VarRow } from "@/lib/types";
import { HttpError } from "../http";
import { proofSamples, renderProof } from "../print/render";
import { loadAssets, store } from "../print/storage";
import { adminClient, must } from "../supabase";
import { checkArtwork } from "./designs";
import { notify, notifyStudio } from "./email";

export type ProductSnapshot = Pick<Product, "name" | "slug" | "file_code" | "params" | "price">;
export interface OrderItem {
  id: string; order_id: string; line_no: number; product_id: string; division_slug: string; design_id: string | null; product: ProductSnapshot; name: string;
  kind: DesignKind; config: Config; doc: DesignDoc; rows: VarRow[]; quantity: number; unit_net_pence: number; discount_pct: number; setup_pence: number;
  net_pence: number; vat_pence: number; gross_pence: number; gst_rate: number; account_code: string; files_unlocked_at: string | null; files_expected: number;
}
export interface Proof {
  id: string; order_id: string; order_item_id: string; version: number; status: ProofStatus; kind: DesignKind; config: Config; doc: DesignDoc; rows: VarRow[];
  images: string[]; checks: Check[]; note: string; created_at: string;
}
export interface Actor { id: string | null; name: string }
export const SYSTEM: Actor = { id: null, name: "Sixfold" };

interface OrderHead { id: string; order_no: string; account_id: string; stage: Stage; contact: { name: string; email: string } }

/** Renders and issues the next proof version for an order line. */
export async function issueProof(order: OrderHead, item: OrderItem, actor: Actor, revision?: { doc: DesignDoc; rows: VarRow[]; note?: string }, silent = false): Promise<Proof> {
  const doc = revision?.doc ?? item.doc;
  const checked = await checkArtwork(item.product, item.config, doc, revision?.rows ?? item.rows, order.account_id);
  if (checked.blocked) throw new HttpError(422, checked.checks.find((c) => c.level === "error")!.detail);
  if (item.rows.length !== checked.rows.length)
    throw new HttpError(422, item.rows.length ? `This line was ordered with ${item.rows.length} CSV rows, so the new artwork needs ${item.rows.length} rows too.` : "This line was ordered without a CSV, so remove the {{placeholders}}.");

  const db = adminClient();
  const { count } = await db.from("proofs").select("id", { count: "exact", head: true }).eq("order_item_id", item.id);
  const version = (count ?? 0) + 1;
  const spec = { doc, config: item.config, params: item.product.params, assets: await loadAssets(doc) };
  const samples: (number | undefined)[] = checked.rows.length ? proofSamples(checked.rows) : [undefined];
  const images = await Promise.all(samples.map(async (i) => {
    const png = await renderProof(spec, { orderNo: order.order_no, line: item.line_no, version, product: item.product.name, sample: i === undefined ? undefined : `row ${i + 1} of ${checked.rows.length}` },
      i === undefined ? undefined : checked.rows[i]);
    const path = `${order.order_no}/L${item.line_no}-v${version}-${i === undefined ? "proof" : `R${i + 1}`}.png`;
    await store("proofs", path, png, "image/png");
    return path;
  }));

  const proof = must(await db.rpc("issue_proof", {
    p_item: item.id, p_actor: actor.id, p_actor_name: actor.name, p_kind: doc.upload ? "upload" : "designer", p_config: item.config,
    p_doc: doc, p_rows: checked.rows, p_images: images, p_checks: checked.checks, p_note: revision?.note ?? "",
  })) as Proof;
  if (!silent) await notify({
    to: order.contact.email, orderId: order.id, kind: "proof_ready", subject: `Proof v${proof.version} is ready for ${order.order_no}`,
    lines: [`Hello ${order.contact.name},`, `Your ${item.product.name.toLowerCase()} proof is ready. Check it, then approve it or ask for a change.`, "We print only after you approve."],
    action: { label: "Check the proof", path: `/account/orders/${order.order_no}` },
  });
  return proof;
}

/** Records the decision. Approving unlocks production; the caller then generates the files. */
export async function decideProof(proofId: string, actor: Actor, approve: boolean, comment: string, order: OrderHead) {
  const { data, error } = await adminClient().rpc("decide_proof", { p_proof: proofId, p_actor: actor.id, p_actor_name: actor.name, p_approve: approve, p_comment: comment });
  if (error) throw new HttpError(409, error.message.includes("latest pending") ? "This proof has already been decided or replaced. Refresh to see the latest version." : error.message);
  const proof = data as Proof;
  await notifyStudio({
    orderId: order.id, kind: approve ? "proof_approved" : "changes_requested",
    subject: approve ? `${order.order_no}: proof v${proof.version} approved` : `${order.order_no}: changes requested on proof v${proof.version}`,
    lines: [approve ? `${actor.name} approved the proof. Print files are unlocked.` : `${actor.name} asked for: ${comment}`],
    action: { label: "Open the job", path: `/admin/jobs/${order.order_no}` },
  });
  return proof;
}
