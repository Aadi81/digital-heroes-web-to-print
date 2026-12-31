# Sixfold: a web-to-print platform

Built for the Digital Heroes trainee selection assignment (PRD Level 2, v1.0). Customers configure, price, design, proof, pay for and reorder print across six divisions. Staff run each job from quote to completed, and download print-ready files that unlock only after approval.

"Sixfold Print Works" is an invented name, because the PRD doesn't name the print house.

**Stack:** Next.js 16 (App Router), React 19, Tailwind 4, Lucide icons, Supabase (Postgres, Auth, Storage), Stripe Checkout, Vercel.

## Go live

You need a **new** Supabase project and a **new** Vercel account.

1. **Database.** In Supabase, open SQL Editor, paste all of [`supabase/setup.sql`](supabase/setup.sql) and choose Run. It creates the tables, security rules, storage buckets and catalogue. Run it once, on an empty project.

   Already running the first release? Run [`supabase/upgrade-inr-gst.sql`](supabase/upgrade-inr-gst.sql) once instead, then deploy the new code. It converts prices and past orders to rupees and GST.
2. **Deploy.** In Vercel, import this repository. Before you deploy, add these environment variables:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key, `sb_publishable_…` |
   | `SUPABASE_SECRET_KEY` | Supabase secret key, `sb_secret_…` |
   | `SETUP_TOKEN` | Any long random text you choose |
   | `ENABLE_TEST_PAYMENTS` | `true`, unless you have a Stripe key |

   Stripe and email variables are optional. [`.env.example`](.env.example) lists them all.
3. **First run.** Open `/setup` on the live site and enter your setup token. Choose the admin and test customer passwords. The page can also add six sample orders, and it closes itself afterwards.
   **Speed:** [`vercel.json`](vercel.json) runs the server in Mumbai (`bom1`). Keep it in the same region as your Supabase project: if yours is not `ap-south-1`, change the code to the nearest [Vercel region](https://vercel.com/docs/regions).
4. **Check it.** Work through the testing list at the end of this file.

**Stripe:** set `STRIPE_SECRET_KEY` to a test key and redeploy. The test payment page disappears and Stripe Checkout takes over. For webhooks, send `checkout.session.completed` and `checkout.session.async_payment_succeeded` to `/api/webhooks/stripe`, and set `STRIPE_WEBHOOK_SECRET`.

**Email:** set `RESEND_API_KEY`, or `SMTP_URL` such as `smtps://user:app-password@smtp.gmail.com`. Without either, messages are recorded under Production > Emails and not sent.

## Run locally

Needs Node 20.9 or newer, and Docker for the local Supabase.

```bash
npm install
npx supabase start          # prints the local URL and keys
cp .env.example .env.local  # fill in those values
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Unit tests: pricing, print area, fitting, CSV, PDF and PNG output, uploads, every template |
| `npm run test:e2e` | Runs the PRD testing list in a real browser (settings are at the top of `tests/e2e.mjs`) |
| `npm run typecheck` | TypeScript |
| `npm run db:build` | Rebuilds the seed and `setup.sql` after editing `scripts/build-seed.mjs` |
| `npm run db:reset` | Wipes and rebuilds the **local** database |

## How it is organised

```
src/lib/            Shared rules, no I/O. Runs in the browser and on the server
  pricing.ts        The pricing engine
  gst.ts            GST rates, states, and the CGST, SGST and IGST split
  print/            geometry (print area), fit (shrink-to-fit), svg, preflight, csv, naming, mockup
src/server/         Server only
  auth.ts           Sessions and role checks
  services/         catalogue, designs, basket, orders, proofs, print-files, payments, invoice, accounting, email, setup
  print/            PDF and PNG rendering, file intake, storage
src/app/api/        Thin JSON routes: check access, validate, call a service
src/app/(shop)/     Pages: storefront, designer, account, production dashboard
src/components/     Interface
supabase/           Schema, seed and the one-file setup
```

**One engine draws everything.** The browser preview, the proof image, the production PDF and the PNG come from the same drawing code, with text converted to outlines. That is why the proof matches the print, and why no printer needs the fonts.

**The database guards the two rules that matter.** Triggers reject a print file without an approved proof, and reject production for an unpaid or unapproved order, even if application code has a bug.

**Customers only ever read.** Row Level Security limits customers to their own rows, and they have no write access. All writes go through the server. Production files have no customer policy at all.

More detail: [database schema](docs/SCHEMA.md) and [decisions where the PRD is silent](docs/DECISIONS.md).

## Roles

| | Visitor | Customer | Administrator |
|---|---|---|---|
| Catalogue, gallery, calculator, designer | ✓ | ✓ | ✓ |
| Save, upload, order, approve proofs, reorder | | own account | own account |
| Issue proofs, run the pipeline, download print files | | | ✓ |
| Users, products, prices, templates, reports | | | ✓ |

## Production files

`orders/<OrderID>/<OrderID>_<ProductType>_<Date>_<Output>`, for example `SF-10003_RaceBib_20261230_L1-R0007.pdf`: order SF-10003, line 1, CSV row 7. Artwork without a CSV ends in `L1-PRINT`.

PDFs carry vector artwork, TrimBox, BleedBox, crop marks and a `CutContour` spot-colour line. PNGs are at each product's own resolution, with bleed. A 500-row job wrote its 1,000 files in 34 seconds in local testing. An interrupted job continues from where it stopped.

## Growing it

- **New product:** copy one in Production > Products and change its limits and prices. No code.
- **New division:** add a row to `divisions`. Navigation, filters and reports pick it up.
- **Corporate accounts:** designs and orders belong to an `account`, and an account can already have several members. Only the invitation screens are missing.
- **Mobile app:** every action is a JSON API that also accepts `Authorization: Bearer <Supabase token>`.
- **Xero:** `toXeroInvoice` returns the body the Xero invoices API takes. Connecting it means adding OAuth and sending that object.

## Known limits

- There is no "forgot password" page yet. Signed-in customers can change their password in Settings.
- Print PDFs use RGB colour. The print house's own workflow would convert to its press profile.
- Gallery pieces are sample designs drawn by the print engine, not photographs.
- The browser tests run in Chrome. Safari on iPhone and iPad hasn't been tested on a real device.

## Testing list from the PRD

| Check | Where |
|---|---|
| Signup and login | `/signup`, `/login` |
| Configuration and live pricing | `/pricing`, any product page |
| Volume discount | Race bibs at 99, then 100: 10% appears |
| Print-area constraints | Designer: drag an item past the dashed line |
| Proof versioning and approval gate | Customer order page: request changes. Staff job page: issue v2 |
| Print files and CSV merge | Race bibs > CSV data > Try 10 sample rows. Approve, then open the job as staff |
| Reorder | Account > Orders > Reorder |
| Pipeline and file download | Production > Jobs |
| Responsive | Any page |
| Errors and edge cases | A CSV with the wrong columns, a password-protected PDF, a size out of range |
