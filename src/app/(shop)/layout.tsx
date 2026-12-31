import { Motion } from "@/components/motion";
import { Footer, Header } from "@/components/header";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only z-50 rounded bg-ink px-4 py-3 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <Header /><main id="main" className="flex-1">{children}</main><Footer /><Motion />
    </>
  );
}
