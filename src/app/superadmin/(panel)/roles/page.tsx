import { KeyRound, Plus } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { createRoleAction, updateRolePermissionsAction } from "@/lib/actions/superadmin";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Roles & Permissions" };

type Role = {
  id: number; name: string; slug: string; description: string | null;
  is_system: number; user_count: number; permission_count: number;
};

type Permission = { id: number; name: string; slug: string; description: string | null };

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const [roles, permissions, allRolePermissions] = await Promise.all([
    queryAll<Role>(
      `SELECT r.*,
         (SELECT COUNT(*) FROM user_roles ur WHERE ur.role_id = r.id) AS user_count,
         (SELECT COUNT(*) FROM role_permissions rp WHERE rp.role_id = r.id) AS permission_count
       FROM roles r ORDER BY r.is_system DESC, r.name`,
    ),
    queryAll<Permission>("SELECT id, name, slug, description FROM permissions ORDER BY name"),
    queryAll<{ role_id: number; permission_id: number }>(
      "SELECT role_id, permission_id FROM role_permissions",
    ),
  ]);
  const rolePermissionsMap = new Map<number, Set<number>>();
  for (const row of allRolePermissions) {
    const set = rolePermissionsMap.get(row.role_id) ?? new Set<number>();
    set.add(row.permission_id);
    rolePermissionsMap.set(row.role_id, set);
  }

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">ACCESS CONTROL</span>
          <h1>Roles & permissions</h1>
          <p>Permissions are enforced by the backend on every protected action, not just hidden in the interface.</p>
        </div>
        <div className="page-head-actions"><span className="badge purple">{roles.length} roles · {permissions.length} permissions</span></div>
      </div>
      <Notice searchParams={params} />

      <div className="panel" style={{ marginBottom: 22 }}>
        <div className="panel-head"><h2><Plus size={15} /> Create custom role</h2></div>
        <div className="panel-body">
          <form action={createRoleAction} className="form">
            <div className="form-grid">
              <div className="field"><label>Role name</label><input name="name" className="input" required maxLength={100} aria-label="Role name"/></div>
              <div className="field"><label>Slug</label><input name="slug" className="input" maxLength={100} placeholder="auto from name" aria-label="Slug"/></div>
              <div className="field full"><label>Description</label><input name="description" className="input" maxLength={500} aria-label="Description"/></div>
            </div>
            <button className="btn btn-primary" type="submit" style={{ alignSelf: "flex-start" }}>CREATE ROLE</button>
          </form>
        </div>
      </div>

      <div className="grid-2">
        {roles.map((role) => {
          const current = rolePermissionsMap.get(role.id) ?? new Set<number>();
          const locked = role.slug === "super_admin";
          return (
            <details className="detail-section" key={role.id} open={locked}>
              <summary>
                <span className="row wrap" style={{ gap: 8 }}>
                  <KeyRound size={14} /> {role.name}
                  <span className="badge neutral">{role.user_count} users</span>
                  <span className="badge purple">{role.permission_count} permissions</span>
                  {role.is_system ? <span className="badge warning">System</span> : null}
                </span>
              </summary>
              <div className="detail-body">
                <p className="muted tiny" style={{ marginBottom: 14 }}>{role.description || "No description."}</p>
                {locked ? (
                  <div className="notice warning">The Super Admin role always receives every permission and cannot be reduced.</div>
                ) : (
                  <form action={updateRolePermissionsAction} className="form">
                    <input type="hidden" name="roleId" value={role.id} />
                    <div className="grid-2" style={{ gap: 5 }}>
                      {permissions.map((permission) => (
                        <label className="checkbox" key={permission.id} title={permission.description ?? ""}>
                          <input type="checkbox" name="permissionIds" value={permission.id} defaultChecked={current.has(permission.id)} />
                          <span>{permission.name}<small className="sub" style={{ marginTop: 1 }}>{permission.slug}</small></span>
                        </label>
                      ))}
                    </div>
                    <button className="btn btn-secondary btn-sm" type="submit" style={{ alignSelf: "flex-start" }}>SAVE PERMISSIONS</button>
                  </form>
                )}
              </div>
            </details>
          );
        })}
      </div>
    </>
  );
}
