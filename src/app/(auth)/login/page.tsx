import Link from "next/link";
import { redirect } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { loginAction } from "@/lib/actions/auth";
import { Notice } from "@/components/Notice";
import { safeRedirectPath } from "@/lib/validation";
import { Logo } from "@/components/Logo";
import { PendingButton } from "@/components/PendingButton";

export const metadata = { title: "Login" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeRedirectPath(typeof params.next === "string" ? params.next : "/account");
  const user = await getCurrentUser();
  if (user) redirect(next);

  return (
    <>
      <Logo />
      <h1>Welcome back.</h1>
      <p>Sign in to continue to your NEXUS account.</p>
      <Notice searchParams={params} />
      <form action={loginAction} className="form">
        <input type="hidden" name="next" value={next} />
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="email" className="input" required maxLength={254} />
        </div>
        <div className="field">
          <div className="row-between">
            <label htmlFor="password">Password</label>
            <Link href="/forgot-password" className="tiny link">Forgot password?</Link>
          </div>
          <input id="password" name="password" type="password" autoComplete="current-password" className="input" required maxLength={200} />
        </div>
        <PendingButton
          className="btn btn-primary btn-block btn-lg"
          pendingLabel="SIGNING IN…"
          icon={<LockKeyhole size={15} />}
        >
          SIGN IN
        </PendingButton>
      </form>
      <p className="auth-footer">
        New to NEXUS SHOP? <Link href={`/register?next=${encodeURIComponent(next)}`}>Create an account</Link>
      </p>
      <p className="auth-footer" style={{ marginTop: 8 }}>
        Staff member? <Link href="/admin/login">Administration login</Link>
      </p>
    </>
  );
}
