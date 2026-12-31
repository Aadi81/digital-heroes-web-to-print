import { ArrowRight, CreditCard, Repeat2 } from "lucide-react";
import Link from "next/link";
import { formatMoney } from "@/lib/pricing";
import type { Stage } from "@/lib/types";
import { day, StageBadge } from "./badges";
import { StageIcon } from "./icons";
import { ActionButton } from "./ui";

export interface JobRow { id: string; order_no: string; stage: Stage; payment_status: string; gross_pence: number; created_at: string; archived_at: string | null; customer_name: string; customer_email: string; divisions: string[]; summary: string; units: number; lines: number; unlocked: number; ready: boolean }

export function OrderList({ orders }: { orders: JobRow[] }) {
  return (
    <ul className="space-y-3">{orders.map((o) => (
      <li key={o.id} className="card card-link flex flex-wrap items-center gap-x-5 gap-y-3 p-5">
        <span className="tile-icon hidden size-12 shrink-0 place-items-center rounded-lg bg-paper sm:grid"><StageIcon stage={o.stage} className="size-5" /></span>
        <div className="min-w-0 flex-1 basis-60"><p className="flex flex-wrap items-center gap-2"><Link href={`/account/orders/${o.order_no}`} className="link text-lg">{o.order_no}</Link><StageBadge stage={o.stage} /></p><p className="mt-1 truncate text-soft">{o.summary}</p></div>
        <p className="tabular-nums"><strong>{formatMoney(o.gross_pence)}</strong><span className="block text-sm text-soft">{day(o.created_at)}</span></p>
        {o.payment_status === "unpaid" ? <ActionButton path={`/api/orders/${o.id}/pay`} className="btn btn-primary" busy="Opening…"><CreditCard />Pay now</ActionButton>
          : o.ready ? <ActionButton path={`/api/orders/${o.id}/reorder`} className="btn btn-quiet" busy="Preparing…"><Repeat2 />Reorder</ActionButton> : <Link href={`/account/orders/${o.order_no}`} className="btn btn-quiet">Open<ArrowRight className="go" /></Link>}
      </li>))}</ul>
  );
}
