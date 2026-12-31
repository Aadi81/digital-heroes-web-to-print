import { Suspense } from "react";
import { Motion } from "@/components/motion";
import { Footer, Header } from "@/components/header";
import { NavProgress } from "@/components/nav-progress";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only z-50 rounded bg-ink px-4 py-3 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <Suspense><NavProgress /></Suspense>
      <Header /><main id="main" className="flex-1">{children}</main><Footer /><Motion />
    </>
  );
}
