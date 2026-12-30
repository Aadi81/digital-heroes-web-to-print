import { SectionNav } from "@/components/section-nav";
import { requirePage } from "@/server/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePage("/admin", "admin");
  return <div className="wrap max-w-[92rem] pt-6"><div className="mb-7 border-b border-line"><SectionNav label="Production" links={[["/admin", "Jobs"], ["/admin/reports", "Reports"], ["/admin/products", "Products"], ["/admin/users", "Users"], ["/admin/emails", "Emails"]]} /></div>{children}</div>;
}
