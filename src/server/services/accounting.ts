import "server-only";
import type { Order } from "./orders";
import type { OrderItem } from "./proofs";

/**
 * Xero-ready order data. `toXeroInvoice` returns the body that POST /api.xro/2.0/Invoices expects,
 * so switching on the API later means adding OAuth and sending this object.
 */
const day = (iso: string) => iso.slice(0, 10);
const pounds = (pence: number) => +(pence / 100).toFixed(2);
const describe = (i: OrderItem) => `${i.product.name}: ${i.name}, ${i.config.w} x ${i.config.h} mm, quantity ${i.quantity}${i.discount_pct > 0 ? `, ${Number(i.discount_pct)}% volume discount` : ""}`;

export function toXeroInvoice(order: Order, items: OrderItem[]) {
  return {
    Type: "ACCREC", InvoiceNumber: order.order_no, Reference: order.order_no, Date: day(order.paid_at ?? order.created_at), DueDate: day(order.paid_at ?? order.created_at),
    CurrencyCode: order.currency, LineAmountTypes: "Exclusive", Status: "AUTHORISED",
    Contact: { Name: order.contact.name, EmailAddress: order.contact.email, TaxNumber: order.contact.vat_number || undefined,
      Addresses: [{ AddressType: "STREET", AddressLine1: order.address.line1, AddressLine2: order.address.line2, City: order.address.city, PostalCode: order.address.postcode, Country: order.address.country }] },
    LineItems: items.map((i) => ({ Description: describe(i), Quantity: 1, UnitAmount: pounds(i.net_pence), TaxAmount: pounds(i.vat_pence), LineAmount: pounds(i.net_pence), AccountCode: i.account_code, TaxType: "OUTPUT2" })),
    SubTotal: pounds(order.net_pence), TotalTax: pounds(order.vat_pence), Total: pounds(order.gross_pence),
  };
}

/** Cells starting with = + - @ would run as formulas in a spreadsheet, so they are defused. */
const cell = (v: string | number) => { const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** Matches Xero's sales invoice CSV import template. */
export function xeroCsv(orders: { order: Order; items: OrderItem[] }[]): string {
  const head = ["*ContactName", "EmailAddress", "POAddressLine1", "POCity", "POPostalCode", "POCountry", "*InvoiceNumber", "Reference", "*InvoiceDate", "*DueDate", "*Description", "*Quantity", "*UnitAmount", "*AccountCode", "*TaxType", "TaxAmount", "Currency"];
  const british = (iso: string) => day(iso).split("-").reverse().join("/");
  const rows = orders.flatMap(({ order: o, items }) => items.map((i) => [o.contact.name, o.contact.email, o.address.line1, o.address.city, o.address.postcode, o.address.country, o.order_no, o.order_no,
    british(o.paid_at ?? o.created_at), british(o.paid_at ?? o.created_at), describe(i), 1, pounds(i.net_pence).toFixed(2), i.account_code, "20% (VAT on Income)", pounds(i.vat_pence).toFixed(2), o.currency]));
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
