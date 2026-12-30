import Link from "next/link";
import { Art } from "@/components/art";
import { Calculator } from "@/components/calculator";
import { NameLab } from "@/components/name-lab";
import { hubTiles } from "@/lib/hub";
import { mockupSvg } from "@/lib/print/mockup";
import { serverFonts } from "@/server/print/fonts";
import { getCatalogue } from "@/server/services/catalogue";

const NAME = "Juniper";
const STEPS = [
  ["Set the size", "Any size within the machine's range. The price moves as you do."],
  ["Design or upload", "Edit in the browser, or send a PDF, SVG, AI or PNG. Nothing can leave the print area."],
  ["Approve the proof", "Ask for changes until it's right. Every version is kept."],
  ["We print it", "Your approval releases the print files. Need more later? Reorder in one click."],
];

export default async function Home() {
  const catalogue = await getCatalogue();
  const tiles = hubTiles(catalogue), fonts = await serverFonts();
  const initial = tiles.map((t, i) => mockupSvg({ uid: `lab${i}`, doc: t.doc, config: t.config, params: t.product.params, fonts, row: { name: NAME } }));
  return (
    <>
      <NameLab tiles={tiles} initial={initial} initialName={NAME} />
      <section className="wrap pt-20" aria-labelledby="price">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><h2 id="price" className="text-4xl sm:text-5xl">Know the price now</h2><p className="max-w-sm text-soft">VAT and delivery are already in the total. Bigger runs get cheaper on their own.</p></div>
        <Calculator products={catalogue.products} />
      </section>
      <section className="wrap pt-20" aria-labelledby="how">
        <h2 id="how" className="mb-6 text-4xl sm:text-5xl">From idea to press</h2>
        <ol className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, text], i) => <li key={title} className="border-t-4 border-ink pt-4"><h3 className="text-xl"><span className="mr-2 text-accent tabular-nums">{i + 1}</span>{title}</h3><p className="mt-2 text-soft">{text}</p></li>)}
        </ol>
      </section>
      <section className="pt-20" aria-labelledby="work">
        <div className="wrap mb-6 flex flex-wrap items-end justify-between gap-3"><h2 id="work" className="text-4xl sm:text-5xl">Off the press</h2><Link href="/work" className="link py-2">See all the work</Link></div>
        <div className="mat"><ul className="wrap flex snap-x gap-5 overflow-x-auto py-8 [scrollbar-width:thin]">
          {catalogue.gallery.slice(0, 8).map((g) => { const p = catalogue.products.find((x) => x.id === g.product_id); return p ? (
            <li key={g.id} className="w-56 shrink-0 snap-start sm:w-72"><Art product={p} config={g.config} doc={g.doc} fractions title={`${g.title}, ${p.name.toLowerCase()}`} className="tile-art h-56 sm:h-64" /><p className="mt-3 font-bold text-white">{g.title}</p><p className="text-sm text-white/75">{g.caption}</p></li>) : null; })}
        </ul></div>
      </section>
    </>
  );
}
