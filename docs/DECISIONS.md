# Decisions where the PRD is silent

| Question | Decision | Why |
|---|---|---|
| The brief has the proof before payment in one place, and after the order in the pipeline | Both work. A live proof shows while designing. After payment, proof v1 is issued for approval. A checkout tick box approves it straight away for people who are sure | Keeps the approval gate, without slowing down simple jobs |
| What do Quote, Order and Artwork mean without quote forms? | Quote: price locked but unpaid. Order: paid. Artwork: changes requested. Proof: a version is with the customer | Every stage has one clear trigger |
| Who moves jobs? | Payment and proofs move them automatically. Staff move them into production and completed | Fewer clicks, and approval can't be skipped |
| "Score / configuration of saved designs" | A readiness score out of 100 from the print checks, shown beside size and material | Tells the customer if a design can be ordered |
| The brief promises eight core objectives and lists seven | Built the seven listed, and treated proof and version control (section 08) as the eighth | It is the only major section missing from that list |
| "MTB boards" | Mountain-bike number boards | Fits beside race numbers |
| Currency and tax | Indian rupees, with GST of 5, 12 or 18% set per product. Totals include it | The PRD asks for tax-inclusive totals ("VAT-inclusive") but names no currency or country. The first customers are in India, where GST is the equivalent tax |
| Which GST rate each product has | Sample values. Staff change them in Production > Products | The right rate depends on the material and use, so an accountant should confirm it. India withdrew the 12% rate for most goods on 22 September 2025. It stays selectable because it was asked for |
| CGST, SGST or IGST | Same state as the print house (Karnataka, a sample value in `src/lib/gst.ts`): CGST and SGST. Any other state: IGST | That is how a GST invoice shows the tax |
| Price level | First release prices in pence, times 40, in paise | A price level for the sample catalogue, not an exchange rate |
| Very large orders | Totals above ₹1 crore are refused with a message | They need a person, and it keeps amounts inside the database's integer range |
| Motion | CSS, plus one small script for scroll reveals. All of it stops for people who prefer reduced motion | "Motion-enhanced, fast": no animation library to download |
| Delivery | Included in the price | "No surprises" at checkout |
| Discount on set-up | Discounts apply to pieces, not to the one-off set-up | Set-up costs the same at any quantity |
| CSV quantity | Rows × copies. 500 rows per file | Each row is a real piece, and 500 fits comfortably in one server run |
| Text that doesn't fit | Shrink to the minimum size, then tighten spacing, then block the order and name the CSV row | Nothing unreadable reaches the press |
| Reorder price | Today's prices, with the approved artwork | Old prices could lose money |
| Changing artwork after approval | Locked. Place a new order | The approved version must be what was printed |
| Email confirmation at signup | Off | A first order shouldn't wait for an email. Turn it on before real trading |
| AI files | Accepted when saved with PDF compatibility, which is Illustrator's default | Others contain no readable artwork. The error says how to fix it |
| Payment without a Stripe key | A labelled test page that takes no card details, only when `ENABLE_TEST_PAYMENTS` is on | New Stripe accounts are invite-only in India |
| Speed | Public pages are built ahead and served from the CDN, and staff edits refresh them. Account and production pages are always live | Clicks on public pages don't wait for the database, and nobody sees another person's data in a cached page |
| Header login state | Filled in by the browser from `/api/me` | It lets public pages be the same file for everyone. Permissions are still checked on the server |
