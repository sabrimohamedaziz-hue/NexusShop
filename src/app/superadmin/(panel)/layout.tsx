import { requireSuperAdmin } from "@/lib/auth";
import { DashboardChrome } from "@/components/DashboardChrome";

export default async function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin();
  return (
    <DashboardChrome
      variant="superadmin"
      user={{ name: user.name, email: user.email, roles: user.roles }}
      permissions={user.permissions}
    >
      {children}
    </DashboardChrome>
  );
}
