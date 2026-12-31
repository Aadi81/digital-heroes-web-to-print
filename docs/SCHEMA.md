# Database schema

The full commented source is [`supabase/migrations/20261230000001_schema.sql`](../supabase/migrations/20261230000001_schema.sql). [`20261231000001_inr_gst.sql`](../supabase/migrations/20261231000001_inr_gst.sql) then moves all money to rupees and adds `products.gst_rate` and `order_items.gst_rate`.

```mermaid
erDiagram
  profiles ||--o{ account_members : joins
  accounts ||--o{ account_members : has
  accounts ||--o{ designs : owns
  accounts ||--o{ orders : places
  divisions ||--o{ products : groups
  products ||--|| price_rules : "priced by"
  products ||--o{ volume_tiers : discounts
  products ||--o{ templates : offers
  products ||--o{ gallery_items : shows
  designs ||--o{ cart_items : "added to"
  orders ||--|{ order_items : contains
  orders ||--o{ payments : "paid by"
  orders ||--o{ order_events : logs
  order_items ||--o{ proofs : "v1, v2, ..."
  proofs ||--o{ proof_events : "approval log"
  proofs ||--o{ print_files : unlocks
```

| Table | Purpose | Customer can read |
|---|---|---|
| `profiles` | One row per user, with `role` and `suspended` | Own row |
| `accounts`, `account_members` | Who owns designs and orders. A company is an account with several members | Own accounts |
| `divisions`, `products` | Catalogue. `products.params` holds size range, shapes, materials, options, bleed, resolution and text limits | Active rows |
| `price_rules`, `volume_tiers` | Set-up, base and area price, and quantity discounts | All |
| `templates`, `gallery_items` | Starting artwork and showcase. Positions are fractions of the print area | Active rows |
| `designs`, `cart_items` | Saved artwork with CSV rows, checks and score, and the basket | Own |
| `orders`, `order_items` | Totals in paise (columns keep their `_pence` names), the GST rate of every line, with snapshots of product, artwork, contact and address | Own |
| `payments`, `order_events` | Payment references and the pipeline history | Own |
| `proofs`, `proof_events` | Frozen artwork per version, and the append-only approval log | Own |
| `print_files` | Production file records with SHA-256 checksums | **Never** |
| `notifications` | Every email and its delivery status | **Never** |

`jobs` is a view with one searchable row per order. `report_summary()` produces the reports.

## Rules kept in the database

| Rule | How |
|---|---|
| Print files need an approved proof | Trigger `print_files_gate` |
| Production needs payment and approval of every line | Trigger `orders_production_gate` |
| Only one approved version per line | Partial unique index `proofs_one_approved_idx` |
| Approval log can't be edited | Trigger `proof_events_append_only` |
| A payment counts once | Row lock in `mark_order_paid`, unique provider reference |
| Net plus GST equals gross | Check constraint `totals_add_up` |

`place_order`, `mark_order_paid`, `issue_proof` and `decide_proof` each run as one transaction. Only the server can call them.

## Storage

All three buckets are private. The server gives out links that expire after an hour.

| Bucket | Contents | Who gets links |
|---|---|---|
| `artwork` | Customer uploads, by account | The owning account, and staff |
| `proofs` | Watermarked previews, by order | The owning account, and staff |
| `production` | `orders/<OrderID>/…` | Staff only |
