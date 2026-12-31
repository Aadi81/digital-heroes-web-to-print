import { FolderOpen, House, LogOut, Settings, ShoppingBag } from "lucide-react";
import { SectionNav } from "@/components/section-nav";
import { ActionButton } from "@/components/ui";
import { requirePage } from "@/server/auth";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  await requirePage("/account");
  return (
    <div className="wrap pt-6">
      <div className="mb-8 flex items-center justify-between gap-3 border-b border-line">
        <SectionNav label="Account" links={[["/account", "Overview", <House key="i" />], ["/account/orders", "Orders", <ShoppingBag key="i" />], ["/account/designs", "Designs", <FolderOpen key="i" />], ["/account/settings", "Settings", <Settings key="i" />]]} />
        <ActionButton path="/api/auth/logout" then="/" className="inline-flex min-h-11 items-center gap-1.5 px-2 font-semibold whitespace-nowrap text-soft transition-colors hover:text-ink [&_svg]:size-4.5" busy="Logging out…"><LogOut /><span className="max-sm:sr-only">Log out</span></ActionButton>
      </div>{children}
    </div>
  );
}
