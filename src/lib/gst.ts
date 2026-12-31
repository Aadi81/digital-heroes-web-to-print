/**
 * Indian GST. Every product carries one of these rates, which staff choose in Production > Products.
 * Prices are stored before tax, and every total shown to a customer includes it.
 */
export const GST_RATES = [5, 12, 18] as const;

/** Where the print house is registered. Decides CGST + SGST (same state) or IGST (another state). */
export const SELLER_STATE = "Karnataka";

export const STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh",
  "Uttarakhand", "West Bengal",
] as const;

export const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export interface TaxLine { label: string; paise: number }

/** One line per rate. With a delivery state, each rate is split the way a GST invoice shows it. */
export function taxLines(items: { rate: number; tax: number }[], state?: string): TaxLine[] {
  const byRate = new Map<number, number>();
  for (const i of items) byRate.set(i.rate, (byRate.get(i.rate) ?? 0) + i.tax);
  return [...byRate].sort(([a], [b]) => a - b).flatMap(([rate, tax]) => {
    if (!state) return [{ label: `GST at ${rate}%`, paise: tax }];
    if (state !== SELLER_STATE) return [{ label: `IGST at ${rate}%`, paise: tax }];
    const central = Math.floor(tax / 2);
    return [{ label: `CGST at ${rate / 2}%`, paise: central }, { label: `SGST at ${rate / 2}%`, paise: tax - central }];
  });
}
