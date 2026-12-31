import { ChartColumn, ClipboardList, Mail, Package, Users } from "lucide-react";
import { SectionNav } from "@/components/section-nav";
import { requirePage } from "@/server/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePage("/admin", "admin");
  return <div className="wrap max-w-[92rem] pt-6"><div className="mb-7 border-b border-line"><SectionNav label="Production" links={[["/admin", "Jobs", <ClipboardList key="i" />], ["/admin/reports", "Reports", <ChartColumn key="i" />], ["/admin/products", "Products", <Package key="i" />], ["/admin/users", "Users", <Users key="i" />], ["/admin/emails", "Emails", <Mail key="i" />]]} /></div>{children}</div>;
}
