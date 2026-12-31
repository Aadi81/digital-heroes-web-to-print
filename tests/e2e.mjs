/**
 * End-to-end check of the PRD's testing list against a running site.
 *   BASE_URL=http://localhost:3000 ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/e2e.mjs
 * It creates a new customer and one real order, so use it on a test site only.
 */
import { chromium } from "playwright-core";
import { unzipSync } from "fflate";
import { createClient } from "@supabase/supabase-js";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };
const context = async (width) => { const c = await b.newContext({ baseURL: BASE, viewport: { width, height: 860 }, acceptDownloads: true }); c.setDefaultTimeout(20000); return c; };
const errors = [];
const watch = (p) => { p.on("pageerror", (e) => errors.push(`${p.url()} ${e.message}`)); return p; };
const send = (c, method, path, data) => c.request.fetch(path, { method, data, headers: { origin: BASE } });

try {
  // Visitor: pricing and designer, on a phone-sized screen
  const customer = await context(390), page = watch(await customer.newPage());
  await page.goto("/pricing");
  await page.getByRole("button", { name: "Race bibs" }).click();
  await page.getByLabel("Quantity", { exact: true }).fill("99");
  const at99 = await page.locator("[aria-live=polite]").first().innerText();
  await page.getByLabel("Quantity", { exact: true }).fill("100");
  const at100 = await page.locator("[aria-live=polite]").first().innerText();
  check("volume discount starts exactly at its floor", !at99.includes("Volume discount") && at100.includes("Volume discount, 10%"));
  await page.getByLabel(/^Width/).fill("9999");
  check("impossible sizes are explained", await page.getByText("Width must be between").isVisible());

  await page.goto("/work");
  await page.getByRole("link", { name: "Trophies", exact: true }).first().click();
  await page.waitForURL(/family=/);
  await page.locator("a[aria-current=page]", { hasText: "Trophies" }).last().waitFor();
  const shown = await page.locator("#work-items li:visible").count(), all = await page.locator("#work-items li").count();
  check("the gallery filters by product family", shown > 0 && shown < all, `${shown} of ${all}`);
  await page.goto("/products/race-bibs?w=150&h=150&qty=40");
  await page.waitForFunction(() => document.querySelector("#main a[href^='/design/race-bibs?w=150']"), null, { timeout: 8000 });
  check("a product link keeps its size and quantity", (await page.locator("#main a[href^='/design/race-bibs?w=150']").first().getAttribute("href")).includes("qty=40"));

  await page.goto("/design/race-bibs?w=210&h=200&qty=100");
  const box = page.getByRole("button", { name: "Text: {{number}}" });
  await box.waitFor();
  await box.focus();
  for (let i = 0; i < 60; i++) await page.keyboard.press("Shift+ArrowUp");
  const y = Number(await box.getAttribute("y"));
  check("designer stops items at the print area", y >= 9.9 && y < 12, `y=${y}`);
  await page.getByRole("button", { name: "Undo" }).click();
  // Drag far outside with the pointer
  const r = await box.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down(); await page.mouse.move(r.x + 900, r.y + 900, { steps: 6 }); await page.mouse.up();
  const x2 = Number(await box.getAttribute("x")) + Number(await box.getAttribute("width")), y2 = Number(await box.getAttribute("y")) + Number(await box.getAttribute("height"));
  check("dragging cannot leave the print area", x2 <= 200.1 && y2 <= 190.1, `${x2},${y2}`);
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("tab", { name: "CSV data" }).click();
  await page.getByLabel("CSV file").setInputFiles({ name: "bad.csv", mimeType: "text/csv", buffer: Buffer.from("bib,runner\n1,Ada") });
  await page.getByText("The CSV needs a column called").waitFor();
  check("a CSV with wrong columns is explained", true);
  await page.getByLabel("CSV file").setInputFiles({ name: "ok.csv", mimeType: "text/csv", buffer: Buffer.from("number,name\n1,Ada\n2,\"Featherstonehaugh, Christopher\"\n3,Bo") });
  await page.getByText("Row 1 of 3").waitFor();
  await page.getByRole("button", { name: "Add to basket" }).click();
  await page.getByRole("link", { name: "Create an account" }).click();

  // Signup returns to the same design
  const email = `e2e-${Date.now()}@sixfold.test`;
  await page.waitForURL(/signup/);
  await page.getByLabel("Your name").fill("Erin Test"); await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill("e2e-password-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/design\/race-bibs/);
  await page.getByText("Row 1 of 3").waitFor();
  check("signup works and the visitor's design survives it", true);
  await page.getByRole("button", { name: "Add to basket" }).click();
  await page.waitForURL(/basket/);
  check("the header counts the basket", await page.getByRole("link", { name: "Basket, 1 item", exact: true }).waitFor({ timeout: 8000 }).then(() => true, () => false));
  await page.getByRole("link", { name: "Go to checkout" }).click();
  await page.waitForURL(/checkout/);
  await page.getByLabel("Address", { exact: true }).fill("1 MG Road"); await page.getByLabel("Town or city").fill("Pune"); await page.getByLabel("State").selectOption("Maharashtra"); await page.getByLabel("PIN code").fill("411001");
  await page.getByRole("button", { name: /^Pay/ }).click();
  await page.waitForURL(/pay\/test/);
  await page.getByRole("button", { name: "Pay with a test payment" }).click();
  await page.waitForURL(/account\/orders\/SF-\d+/);
  const orderNo = page.url().match(/SF-\d+/)[0];
  await page.getByRole("button", { name: "Approve v1" }).waitFor();
  check("paid order gets proof v1", true);
  check("the order shows rupees and IGST for another state", (await page.getByText("IGST at 12%").isVisible()) && (await page.locator("main").innerText()).includes("₹"));

  // Staff see the job, locked
  const staff = await context(1280), desk = watch(await staff.newPage());
  await desk.goto("/login"); await desk.getByLabel("Email").fill(process.env.ADMIN_EMAIL); await desk.getByLabel("Password").fill(process.env.ADMIN_PASSWORD);
  await desk.getByRole("button", { name: "Log in" }).click(); await desk.waitForURL(/admin/);
  await desk.goto(`/admin?q=${orderNo}&stage=proof&division=race-numbers&ready=no`);
  check("job search filters by order, status, product and lock", await desk.getByRole("link", { name: new RegExp(orderNo) }).isVisible());
  const { id: orderId } = await (async () => ({ id: (await (await staff.newPage()).goto(`/admin/jobs/${orderNo}`), await desk.goto(`/admin/jobs/${orderNo}`), (await desk.content()).match(/api\/orders\/([0-9a-f-]{36})\/invoice/)[1]) }))();
  check("print files are locked before approval", (await send(staff, "GET", `/api/admin/jobs/${orderId}/files`)).status() === 409 && (await send(staff, "POST", `/api/admin/jobs/${orderId}`, { action: "generate" })).status() === 409);
  check("production is blocked before approval", (await send(staff, "POST", `/api/admin/jobs/${orderId}`, { action: "advance" })).status() === 409);

  // Change request, v2, approval
  await page.getByRole("button", { name: "Request changes" }).click();
  await page.getByLabel("Your change").fill("Make the race title larger, please.");
  await page.getByRole("button", { name: "Send to the studio" }).click();
  await page.getByText("Changes requested", { exact: true }).first().waitFor();
  await desk.reload();
  await desk.getByLabel("Note to the customer, optional").fill("Title enlarged");
  await desk.getByRole("button", { name: "Reissue as it is" }).click();
  await desk.getByText("Issue proof v3").waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Approve v2" }).click();
  await page.getByRole("button", { name: "Approve and print" }).click();
  await page.getByText("approved v2").waitFor();
  check("proof versions, change request and approval are logged", await page.getByText("asked for changes to v1").isVisible());

  let zip;
  for (let i = 0; i < 20; i++) { const res = await send(staff, "GET", `/api/admin/jobs/${orderId}/files`); if (res.ok()) { zip = Object.keys(unzipSync(new Uint8Array(await res.body()))); if (zip.length === 6) break; } await page.waitForTimeout(500); }
  check("one PDF and one PNG per CSV row", zip?.length === 6, String(zip));
  check("files are named OrderID_ProductType_Date_Output", zip?.every((n) => new RegExp(`^${orderNo}/${orderNo}_RaceBib_\\d{8}_L1-R000[123]\\.(pdf|png)$`).test(n)), String(zip));

  await desk.reload();
  await desk.getByRole("button", { name: "Move to production" }).click();
  await desk.getByRole("button", { name: "Move to completed" }).click();
  await desk.getByRole("button", { name: "Archive" }).click();
  await desk.getByRole("button", { name: "Restore" }).waitFor();
  await desk.goto(`/admin?archived=1&q=${orderNo}`);
  check("pipeline runs to completed and archives", await desk.getByRole("link", { name: new RegExp(orderNo) }).isVisible());

  // One-click reorder goes straight to payment and is ready for production once paid
  await page.goto("/account/orders");
  await page.getByRole("button", { name: "Reorder" }).first().click();
  await page.waitForURL(/pay\/test/);
  await page.getByRole("button", { name: "Pay with a test payment" }).click();
  await page.getByText("approved v1").waitFor();
  check("one-click reorder reuses the approved artwork", !page.url().includes(orderNo));
  const invoice = await send(customer, "GET", `/api/orders/${orderId}/invoice`);
  check("invoice downloads as a PDF", (await invoice.body()).subarray(0, 5).toString() === "%PDF-");

  // Upload path: a finished PDF becomes a proofable design, and a bad file is explained
  await page.goto("/design/custom-labels?w=80&h=50&qty=100&mode=upload");
  await page.getByLabel("Artwork file").setInputFiles({ name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 nonsense") });
  await page.getByText("We couldn't open that PDF").waitFor();
  const { PDFDocument, rgb } = await import("pdf-lib");
  const art = await PDFDocument.create(), sheet = art.addPage([(84 * 72) / 25.4, (54 * 72) / 25.4]);
  sheet.drawRectangle({ x: 0, y: 0, width: 400, height: 400, color: rgb(0, 0.4, 0.3) });
  await page.getByLabel("Artwork file").setInputFiles({ name: "label.pdf", mimeType: "application/pdf", buffer: Buffer.from(await art.save()) });
  await page.getByText("100/100").waitFor();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Saved to your designs.").waitFor();
  check("uploaded PDF is checked, previewed and saved", true);

  // Role separation
  check("customers can't open the production dashboard", !(await page.goto("/admin")).url().endsWith("/admin"));
  check("customers can't call staff APIs", (await send(customer, "GET", `/api/admin/jobs/${orderId}/files`)).status() === 403);
  const other = await context(800);
  await send(other, "POST", "/api/auth/signup", { name: "Other Person", email: `x${email}`, password: "e2e-password-2" });
  check("customers can't read each other's orders", (await send(other, "GET", `/api/orders/${orderId}/invoice`)).status() === 404 && (await (await other.newPage()).goto(`/account/orders/${orderNo}`)).status() === 404);
  const visitor = await context(800);
  check("visitors can't read orders", (await send(visitor, "GET", `/api/orders/${orderId}/invoice`)).status() === 401);
  check("writes from another site are refused", (await customer.request.post("/api/auth/logout", { headers: { origin: "https://evil.example" }, data: {} })).status() === 403);
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
    await db.auth.signInWithPassword({ email, password: "e2e-password-1" });
    const [files, mails, orders, me] = await Promise.all([db.from("print_files").select("id"), db.from("notifications").select("id"), db.from("orders").select("id"), db.from("profiles").update({ role: "admin" }).eq("email", email).select()]);
    check("direct database access: no production files, only own orders, no self-promotion", files.data?.length === 0 && mails.data?.length === 0 && orders.data?.length === 2 && !!me.error, JSON.stringify([files, mails, orders.data?.length, me.error]));
    const bucket = await db.storage.from("production").list("orders");
    check("direct storage access: production bucket is closed", !bucket.data?.length);
  }
  check("no JavaScript errors", !errors.length, errors.join("\n"));
} catch (e) { check("journey completed", false, e.message.slice(0, 700)); for (const c of b.contexts()) for (const p of c.pages()) console.log("  at", p.url()); }
await b.close();
console.log(failed ? `\n${failed} failed` : "\nAll passed");
process.exit(failed ? 1 : 0);
