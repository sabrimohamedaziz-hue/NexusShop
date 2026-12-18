import { KeyRound, ShieldPlus, UserCog } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { createAdministratorAction, resetAdminAccessAction, updateAdministratorAction } from "@/lib/actions/superadmin";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Administrators" };

type StaffUser = {
  id: number; name: string; email: string; account_status: string;
  last_login_at: string | null; created_at: string;
};

export default async function AdministratorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireSuperAdmin();
  const params = await searchParams;
  const [staff, roles, allAssignments] = await Promise.all([
    queryAll<StaffUser>(
      `SELECT u.id, u.name, u.email, u.account_status, u.last_login_at, u.created_at
       FROM users u WHERE EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id)
       ORDER BY u.created_at`,
    ),
    queryAll<{ id: number; name: string; slug: string }>("SELECT id, name, slug FROM roles ORDER BY name"),
    queryAll<{ user_id: number; id: number; name: string }>(
      "SELECT ur.user_id, r.id, r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id ORDER BY r.name",
    ),
  ]);
  const roleMap = new Map<number, { id: number; name: string }[]>();
  for (const row of allAssignments) {
    const list = roleMap.get(row.user_id) ?? [];
    list.push({ id: row.id, name: row.name });
    roleMap.set(row.user_id, list);
  }

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">PEOPLE & ACCESS</span>
          <h1>Administrators</h1>
          <p>Create staff accounts, assign roles, suspend access and force secure password resets.</p>
        </div>
        <div className="page-head-actions"><span className="badge purple">{staff.length} staff accounts</span></div>
      </div>
      <Notice searchParams={params} />

      <div className="panel" style={{ marginBottom: 22 }}>
        <div className="panel-head"><h2><ShieldPlus size={15} /> Create administrator</h2><span className="badge neutral">Super Admin only</span></div>
        <div className="panel-body">
          <form action={createAdministratorAction} className="form">
            <div className="form-grid">
              <div className="field"><label>Name</label><input name="name" className="input" required minLength={2} maxLength={120} aria-label="Name"/></div>
              <div className="field"><label>Email</label><input name="email" type="email" className="input" required maxLength={254} aria-label="Email"/></div>
              <div className="field"><label>Temporary password</label><input name="password" type="password" className="input" required minLength={10} maxLength={200} aria-label="Temporary password"/><small className="field-hint">At least 10 characters with a letter and a number. Ask the administrator to change it after first sign-in.</small></div>
              <div className="field">
                <label>Roles</label>
                <div className="stack" style={{ gap: 6 }}>
                  {roles.map((role) => (
                    <label className="checkbox" key={role.id}><input type="checkbox" name="roleIds" value={role.id} /><span>{role.name}</span></label>
                  ))}
                </div>
              </div>
            </div>
            <button className="btn btn-primary" type="submit" style={{ alignSelf: "flex-start" }}>CREATE ADMINISTRATOR</button>
          </form>
        </div>
      </div>

      <div className="stack">
        {staff.map((user) => {
          const userRoles = roleMap.get(user.id) ?? [];
          const roleIds = new Set(userRoles.map((role) => role.id));
          return (
            <details className="detail-section" key={user.id}>
              <summary>
                <span className="row wrap" style={{ gap: 9 }}>
                  <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
                  <span>{user.name}{user.id === actor.id ? " (you)" : ""}</span>
                  {userRoles.map((role) => <span className="badge purple" key={role.id}>{role.name}</span>)}
                  <StatusBadge status={user.account_status} />
                </span>
              </summary>
              <div className="detail-body">
                <div className="grid-2">
                  <form action={updateAdministratorAction} className="form">
                    <input type="hidden" name="userId" value={user.id} />
                    <div className="field"><label>Name</label><input name="name" className="input" defaultValue={user.name} required minLength={2} maxLength={120} aria-label="Name"/></div>
                    <div className="field"><label>Account status</label><select name="status" className="select" defaultValue={user.account_status} aria-label="Account status"><option value="active">Active</option><option value="suspended">Suspended</option></select></div>
                    <div className="field">
                      <label>Roles</label>
                      <div className="stack" style={{ gap: 6 }}>
                        {roles.map((role) => (
                          <label className="checkbox" key={role.id}><input type="checkbox" name="roleIds" value={role.id} defaultChecked={roleIds.has(role.id)} /><span>{role.name}</span></label>
                        ))}
                      </div>
                    </div>
                    <button className="btn btn-secondary btn-sm" type="submit" style={{ alignSelf: "flex-start" }}><UserCog size={13} /> SAVE ADMINISTRATOR</button>
                  </form>
                  <div className="stack">
                    <div className="kv-list">
                      <div className="kv"><span>Email</span><strong>{user.email}</strong></div>
                      <div className="kv"><span>Created</span><strong>{formatDateTime(user.created_at)}</strong></div>
                      <div className="kv"><span>Last login</span><strong>{formatDateTime(user.last_login_at)}</strong></div>
                      <div className="kv"><span>User ID</span><strong>{user.id}</strong></div>
                    </div>
                    <div className="panel panel-pad" style={{ background: "rgba(10,14,26,.25)" }}>
                      <h3 style={{ fontSize: 13 }}><KeyRound size={13} /> Reset access</h3>
                      <p className="muted tiny" style={{ marginTop: 6 }}>Revokes all sessions and creates a one-time password reset link. The link is emailed if email delivery is configured.</p>
                      <form action={resetAdminAccessAction} style={{ marginTop: 12 }}>
                        <input type="hidden" name="userId" value={user.id} />
                        <button className="btn btn-danger btn-sm" type="submit">Generate reset link</button>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </>
  );
}
