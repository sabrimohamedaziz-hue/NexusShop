import Link from "next/link";
import { redirect } from "next/navigation";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { defaultAdminPath, getCurrentUser } from "@/lib/auth";
import { loginAction } from "@/lib/actions/auth";
import { Notice } from "@/components/Notice";
import { Logo } from "@/components/Logo";
import { PendingButton } from "@/components/PendingButton";
import { safeRedirectPath } from "@/lib/validation";

export const metadata = { title: "Admin Login" };

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (user && user.roles.length > 0) {
    const landing = defaultAdminPath(user);
    if (landing) redirect(landing);
  }
  const nextRaw = typeof params.next === "string" ? params.next : "/admin";
  const next = safeRedirectPath(nextRaw, "/admin");
  const safeNext = next.startsWith("/admin") && next !== "/admin/login" ? next : "/admin";

  return (
    <div className="admin-login-shell">
      <aside className="admin-login-art">
        <Logo />
        <div>
          <span className="eyebrow">NEXUS SHOP ADMIN CONSOLE</span>
          <h2>RUN THE STORE.<br />KEEP IT CLEAN.</h2>
          <p>Products, orders, payments, customers and support. Every action is permission-checked on the server and important changes are recorded in the audit trail.</p>
        </div>
        <div className="row wrap">
          <span className="chip"><ShieldCheck size={13} /> Role-based access</span>
          <span className="chip"><LockKeyhole size={13} /> Server-side sessions</span>
        </div>
      </aside>
      <div className="admin-login-panel">
        <div className="auth-card">
          <Logo />
          <h1>Admin sign in.</h1>
          <p>Authorized staff accounts only.</p>
          <Notice searchParams={params} />
          <form action={loginAction} className="form">
            <input type="hidden" name="next" value={safeNext} />
            <input type="hidden" name="portal" value="admin" />
            <div className="field">
              <label htmlFor="email">Staff email</label>
              <input id="email" name="email" type="email" autoComplete="email" className="input" required maxLength={254} />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input id="password" name="password" type="password" autoComplete="current-password" className="input" required maxLength={200} />
            </div>
            <PendingButton className="btn btn-primary btn-block btn-lg" pendingLabel="SIGNING IN…" icon={<LockKeyhole size={15} />}>
              SIGN IN TO ADMIN
            </PendingButton>
          </form>
          <p className="auth-footer"><Link href="/login">Customer login</Link> · <Link href="/superadmin/login">Super Admin</Link></p>
        </div>
      </div>
    </div>
  );
}
