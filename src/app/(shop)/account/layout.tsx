import { SectionNav } from "@/components/section-nav";
import { ActionButton } from "@/components/ui";
import { requirePage } from "@/server/auth";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  await requirePage("/account");
  return (
    <div className="wrap pt-6">
      <div className="mb-8 flex items-center justify-between gap-3 border-b border-line">
        <SectionNav label="Account" links={[["/account", "Overview"], ["/account/orders", "Orders"], ["/account/designs", "Designs"], ["/account/settings", "Settings"]]} />
        <ActionButton path="/api/auth/logout" then="/" className="min-h-11 px-2 font-semibold whitespace-nowrap text-soft hover:text-ink" busy="Logging out…">Log out</ActionButton>
      </div>{children}
    </div>
  );
}
