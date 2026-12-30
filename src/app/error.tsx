"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <main className="wrap grid flex-1 place-content-center gap-4 py-20 text-center"><h1 className="text-4xl">This page didn&apos;t load</h1><p className="text-soft">Your work is safe. Try again, and if it keeps happening, come back in a few minutes.</p><p><button type="button" onClick={reset} className="btn btn-primary">Try again</button></p></main>;
}
