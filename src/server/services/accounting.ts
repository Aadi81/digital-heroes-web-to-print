import "server-only";
import type { Order } from "./orders";
import type { OrderItem } from "./proofs";

/**
 * Xero-ready order data. `toXeroInvoice` returns the body that POST /api.xro/2.0/Invoices expects,
 * so switching on the API later means adding OAuth and sending this object.
 */
const day = (iso: string) => iso.slice(0, 10);
const rupees = (paise: number) => +(paise / 100).toFixed(2);
/** Xero gives custom tax rates the codes TAX001, TAX002 and so on. Match these to the organisation's own rates when connecting it. */
const XERO_TAX: Record<number, string> = { 5: "TAX001", 12: "TAX002", 18: "TAX003" };
const describe = (i: OrderItem) => `${i.product.name}: ${i.name}, ${i.config.w} x ${i.config.h} mm, quantity ${i.quantity}${i.discount_pct > 0 ? `, ${Number(i.discount_pct)}% volume discount` : ""}`;

export function toXeroInvoice(order: Order, items: OrderItem[]) {
  return {
    Type: "ACCREC", InvoiceNumber: order.order_no, Reference: order.order_no, Date: day(order.paid_at ?? order.created_at), DueDate: day(order.paid_at ?? order.created_at),
    CurrencyCode: order.currency, LineAmountTypes: "Exclusive", Status: "AUTHORISED",
    Contact: { Name: order.contact.name, EmailAddress: order.contact.email, TaxNumber: order.contact.vat_number || undefined,
      Addresses: [{ AddressType: "STREET", AddressLine1: order.address.line1, AddressLine2: order.address.line2, City: order.address.city, Region: order.address.state, PostalCode: order.address.postcode, Country: order.address.country }] },
    LineItems: items.map((i) => ({ Description: describe(i), Quantity: 1, UnitAmount: rupees(i.net_pence), TaxAmount: rupees(i.vat_pence), LineAmount: rupees(i.net_pence), AccountCode: i.account_code, TaxType: XERO_TAX[Number(i.gst_rate)] })),
    SubTotal: rupees(order.net_pence), TotalTax: rupees(order.vat_pence), Total: rupees(order.gross_pence),
  };
}

/** Cells starting with = + - @ would run as formulas in a spreadsheet, so they are defused. */
const cell = (v: string | number) => { const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** Matches Xero's sales invoice CSV import template. */
export function xeroCsv(orders: { order: Order; items: OrderItem[] }[]): string {
  const head = ["*ContactName", "EmailAddress", "POAddressLine1", "POCity", "PORegion", "POPostalCode", "POCountry", "*InvoiceNumber", "Reference", "*InvoiceDate", "*DueDate", "*Description", "*Quantity", "*UnitAmount", "*AccountCode", "*TaxType", "TaxAmount", "Currency"];
  const dmy = (iso: string) => day(iso).split("-").reverse().join("/");
  const rows = orders.flatMap(({ order: o, items }) => items.map((i) => [o.contact.name, o.contact.email, o.address.line1, o.address.city, o.address.state ?? "", o.address.postcode, o.address.country, o.order_no, o.order_no,
    dmy(o.paid_at ?? o.created_at), dmy(o.paid_at ?? o.created_at), describe(i), 1, rupees(i.net_pence).toFixed(2), i.account_code, `GST ${Number(i.gst_rate)}%`, rupees(i.vat_pence).toFixed(2), o.currency]));
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
