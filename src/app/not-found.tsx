import Link from "next/link";

export default function NotFound() {
  return <main className="wrap grid flex-1 place-content-center gap-4 py-20 text-center"><h1 className="text-5xl">We can&apos;t find that page</h1><p className="text-soft">The link may be old, or the item may have been removed.</p><p><Link href="/" className="btn btn-primary">Go to the home page</Link></p></main>;
}
