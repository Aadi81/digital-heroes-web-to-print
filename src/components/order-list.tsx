import Link from "next/link";
import { formatPence } from "@/lib/pricing";
import type { Stage } from "@/lib/types";
import { day, StageBadge } from "./badges";
import { ActionButton } from "./ui";

export interface JobRow { id: string; order_no: string; stage: Stage; payment_status: string; gross_pence: number; created_at: string; archived_at: string | null; customer_name: string; customer_email: string; divisions: string[]; summary: string; units: number; lines: number; unlocked: number; ready: boolean }

export function OrderList({ orders }: { orders: JobRow[] }) {
  return (
    <ul className="space-y-3">{orders.map((o) => (
      <li key={o.id} className="panel flex flex-wrap items-center gap-x-6 gap-y-3 sm:py-4">
        <div className="min-w-0 flex-1 basis-60"><p className="flex flex-wrap items-center gap-2"><Link href={`/account/orders/${o.order_no}`} className="link text-lg">{o.order_no}</Link><StageBadge stage={o.stage} /></p><p className="mt-1 truncate text-soft">{o.summary}</p></div>
        <p className="tabular-nums"><strong>{formatPence(o.gross_pence)}</strong><span className="block text-sm text-soft">{day(o.created_at)}</span></p>
        {o.payment_status === "unpaid" ? <ActionButton path={`/api/orders/${o.id}/pay`} className="btn btn-primary" busy="Opening…">Pay now</ActionButton>
          : o.ready ? <ActionButton path={`/api/orders/${o.id}/reorder`} className="btn btn-quiet" busy="Preparing…">Reorder</ActionButton> : <Link href={`/account/orders/${o.order_no}`} className="btn btn-quiet">Open</Link>}
      </li>))}</ul>
  );
}
