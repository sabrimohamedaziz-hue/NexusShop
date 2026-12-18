import Link from "next/link";
import { redirect } from "next/navigation";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { loginAction } from "@/lib/actions/auth";
import { Notice } from "@/components/Notice";
import { Logo } from "@/components/Logo";
import { PendingButton } from "@/components/PendingButton";
import { safeRedirectPath } from "@/lib/validation";

export const metadata = { title: "Super Admin Login" };

export default async function SuperAdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (user?.roles.includes("super_admin")) redirect("/superadmin");
  const nextRaw = typeof params.next === "string" ? params.next : "/superadmin";
  const next = safeRedirectPath(nextRaw, "/superadmin");
  const safeNext = next.startsWith("/superadmin") && next !== "/superadmin/login" ? next : "/superadmin";
  return (
    <div className="admin-login-shell">
      <aside className="admin-login-art" style={{ background: "radial-gradient(700px 500px at 20% 40%, rgba(137,91,255,.28), transparent 65%), radial-gradient(500px 400px at 80% 80%, rgba(83,109,254,.15), transparent 60%), #131525" }}>
        <Logo />
        <div>
          <span className="super-badge"><ShieldCheck size={9} /> Highest access level</span>
          <h2 style={{ marginTop: 18 }}>THE NEXUS<br />CONTROL ROOM.</h2>
          <p>Administrator roles, permissions, global configuration, security and the immutable audit trail. Access is restricted to Super Admin accounts.</p>
        </div>
        <div className="row wrap"><span className="chip"><ShieldCheck size={13} /> RBAC</span><span className="chip"><LockKeyhole size={13} /> Audited access</span></div>
      </aside>
      <div className="admin-login-panel">
        <div className="auth-card">
          <Logo />
          <span className="super-badge">SUPER ADMIN</span>
          <h1 style={{ marginTop: 12 }}>Control room login.</h1>
          <p>Only Super Admin accounts may continue.</p>
          <Notice searchParams={params} />
          <form action={loginAction} className="form">
            <input type="hidden" name="next" value={safeNext} />
            <input type="hidden" name="portal" value="superadmin" />
            <div className="field"><label htmlFor="email">Super Admin email</label><input id="email" name="email" type="email" autoComplete="email" className="input" required maxLength={254} /></div>
            <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" className="input" required maxLength={200} /></div>
            <PendingButton className="btn btn-primary btn-block btn-lg" pendingLabel="ENTERING…" icon={<LockKeyhole size={15} />}>
              ENTER CONTROL ROOM
            </PendingButton>
          </form>
          <p className="auth-footer"><Link href="/admin/login">Admin login</Link> · <Link href="/login">Customer login</Link></p>
        </div>
      </div>
    </div>
  );
}
