import { requireAdmin } from "@/lib/auth";
import { DashboardChrome } from "@/components/DashboardChrome";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return (
    <DashboardChrome
      variant="admin"
      user={{ name: user.name, email: user.email, roles: user.roles }}
      permissions={user.permissions}
    >
      {children}
    </DashboardChrome>
  );
}
