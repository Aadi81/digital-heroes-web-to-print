import { ArrowRight, BadgeCheck, Check, ChevronDown, FileSpreadsheet, IndianRupee, PackageCheck, PencilRuler, Printer, ReceiptIndianRupee, Repeat2, Ruler } from "lucide-react";
import Link from "next/link";
import { Art } from "@/components/art";
import { Calculator } from "@/components/calculator";
import { NameLab } from "@/components/name-lab";
import { hubTiles } from "@/lib/hub";
import { mockupSvg } from "@/lib/print/mockup";
import { serverFonts } from "@/server/print/fonts";
import { getCatalogue } from "@/server/services/catalogue";

const NAME = "Ananya";
const FACTS = [
  [IndianRupee, "See the price first", "No quote forms and no account needed."],
  [ReceiptIndianRupee, "GST already included", "Each order shows its GST rate and amount."],
  [BadgeCheck, "You approve the proof", "Nothing prints until you say yes."],
  [Repeat2, "Reorder in one click", "Your approved artwork is kept."],
] as const;
const STEPS = [
  [Ruler, "Set the size", "Any size within the machine's range. The price moves as you do."],
  [PencilRuler, "Design or upload", "Edit in the browser, or send a PDF, SVG, AI or PNG. Nothing can leave the print area."],
  [BadgeCheck, "Approve the proof", "Ask for changes until it's right. Every version is kept."],
  [Printer, "We print it", "Your approval releases the print files. Need more later? Reorder in one click."],
] as const;
const RUNNERS = [{ number: "102", name: "Kabir" }, { number: "101", name: "Meera" }, { number: "103", name: "Arjun" }];
const QUESTIONS = [
  ["Is GST included in the price?", "Yes. Each product has its own GST rate, and the total you see already includes it. Your invoice shows CGST and SGST, or IGST when we deliver to another state."],
  ["Which files can I upload?", "PDF, SVG, AI and PNG, up to 25 MB. We check size, bleed and resolution straight away and tell you what to fix."],
  ["What if a long name doesn't fit?", "The text shrinks to fit its box. If it would become too small to read, we tell you which row to fix before you order."],
  ["When do you start printing?", "After you've paid and approved the proof. You can ask for changes first, and every version is kept."],
  ["Can I order the same thing again?", "Yes. Open the order in your account and choose Reorder. We use the artwork you approved, at today's price."],
] as const;

export default async function Home() {
  const catalogue = await getCatalogue();
  const tiles = hubTiles(catalogue), fonts = await serverFonts();
  const initial = tiles.map((t, i) => mockupSvg({ uid: `lab${i}`, doc: t.doc, config: t.config, params: t.product.params, fonts, row: { name: NAME } }));
  const bib = catalogue.products.find((p) => p.slug === "race-bibs"), bibDoc = bib?.templates[0]?.doc;
  return (
    <>
      <NameLab tiles={tiles} initial={initial} initialName={NAME} />

      <section aria-label="How ordering works" className="wrap pt-6">
        <ul className="grid gap-x-8 gap-y-5 rounded-xl bg-ink p-6 text-white sm:grid-cols-2 sm:p-8 lg:grid-cols-4">
          {FACTS.map(([Icon, title, text], i) => <li key={title} data-reveal="" style={{ "--i": i } as React.CSSProperties} className="flex gap-3.5"><Icon className="mt-0.5 size-6 shrink-0 text-[#ff6cb0]" /><div><h2 className="text-lg">{title}</h2><p className="mt-1 text-sm text-white/75">{text}</p></div></li>)}
        </ul>
      </section>

      <section className="wrap pt-20 sm:pt-28" aria-labelledby="price">
        <div data-reveal="" className="mb-6 flex flex-wrap items-end justify-between gap-3"><h2 id="price" className="text-4xl sm:text-5xl">Know the price now</h2><p className="max-w-sm text-soft">GST and delivery are already in the total. Bigger runs get cheaper on their own.</p></div>
        <Calculator products={catalogue.products} />
      </section>

      <section className="wrap pt-20 sm:pt-28" aria-labelledby="how">
        <h2 id="how" data-reveal="" className="mb-8 text-4xl sm:text-5xl">From idea to press</h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([Icon, title, text], i) => <li key={title} data-reveal="" style={{ "--i": i } as React.CSSProperties} className="card card-link p-5 sm:p-6">
            <div className="mb-8 flex items-center justify-between"><span className="tile-icon grid size-12 place-items-center rounded-lg bg-ink text-white"><Icon className="size-6" /></span><span aria-hidden="true" className="font-display text-4xl font-black text-ink/15 tabular-nums">{i + 1}</span></div>
            <h3 className="text-xl">{title}</h3><p className="mt-2 text-soft">{text}</p></li>)}
        </ol>
      </section>

      {bib && bibDoc ? (
        <section className="mt-20 overflow-hidden sm:mt-28" aria-labelledby="csv"><div className="mat text-white"><div className="wrap grid items-center gap-x-14 gap-y-10 py-14 sm:py-20 lg:grid-cols-2">
          <div data-reveal=""><h2 id="csv" className="text-4xl sm:text-5xl">One CSV. A different bib for every runner.</h2><p className="mt-4 max-w-lg text-lg text-white/80">Upload the start list and each row becomes its own numbered, named and print-ready piece.</p>
            <ul className="mt-6 space-y-3">{["Long names shrink to fit their box", "Check any row before you order", "One PDF and one PNG for every row"].map((x) => <li key={x} className="flex items-center gap-3 font-semibold"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent"><Check className="size-4" strokeWidth={3} /></span>{x}</li>)}</ul>
            <Link href="/design/race-bibs?w=210&h=200&qty=100" className="btn btn-primary mt-8"><FileSpreadsheet />Try it with sample runners<ArrowRight className="go" /></Link></div>
          <div data-reveal="" className="px-[14%] py-4"><div className="fan mx-auto aspect-square max-w-sm" role="img" aria-label="Three race bibs from one file, each with its own number and name">{RUNNERS.map((row) => <div key={row.number}><Art product={bib} config={{ w: 210, h: 200, shape: "rect", material: bib.params.materials[0].id, options: {} }} doc={bibDoc} fractions row={row} className="size-full" /></div>)}</div></div>
        </div></div></section>) : null}

      <section className="wrap pt-20 sm:pt-28" aria-labelledby="work">
        <div data-reveal="" className="mb-6 flex flex-wrap items-end justify-between gap-3"><h2 id="work" className="text-4xl sm:text-5xl">Off the press</h2><Link href="/work" className="link inline-flex items-center gap-1.5 py-2">See all the work<ArrowRight className="go size-4" /></Link></div>
        <ul className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-6 pt-2 [scrollbar-width:thin] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
          {catalogue.gallery.slice(0, 8).map((g) => { const p = catalogue.products.find((x) => x.id === g.product_id); return p ? (
            <li key={g.id} className="w-60 shrink-0 snap-start scroll-ml-4 sm:w-72"><Link href={`/products/${p.slug}`} className="press-item block"><span className="mat block overflow-hidden rounded-xl p-6"><Art product={p} config={g.config} doc={g.doc} fractions title={`${g.title}, ${p.name.toLowerCase()}`} className="tile-art h-52 sm:h-60" /></span><span className="mt-3 block font-bold">{g.title}</span><span className="block text-sm text-soft">{g.caption}</span></Link></li>) : null; })}
        </ul>
      </section>

      <section className="wrap grid gap-x-14 gap-y-6 pt-20 sm:pt-28 lg:grid-cols-[1fr_1.7fr]" aria-labelledby="faq">
        <h2 id="faq" data-reveal="" className="text-4xl sm:text-5xl">Before you order</h2>
        <div className="space-y-2">{QUESTIONS.map(([q, a], i) => <details key={q} data-reveal="" style={{ "--i": i } as React.CSSProperties} className="card"><summary className="flex min-h-14 items-center justify-between gap-4 px-5 py-3.5 text-lg font-bold">{q}<ChevronDown className="chev size-5 shrink-0 text-accent" /></summary><p className="max-w-2xl px-5 pb-5 text-soft">{a}</p></details>)}</div>
      </section>

      <section className="wrap pt-20 sm:pt-28" aria-labelledby="start"><div data-reveal="" className="flex flex-wrap items-center justify-between gap-6 rounded-xl bg-accent-deep p-7 text-white sm:p-10">
        <div><h2 id="start" className="text-3xl sm:text-4xl">Ready to make something?</h2><p className="mt-2 text-white/90">Pick a product, set the size and see it straight away.</p></div>
        <Link href="/products" className="btn btn-quiet border-white"><PackageCheck />Choose a product<ArrowRight className="go" /></Link></div></section>
    </>
  );
}
