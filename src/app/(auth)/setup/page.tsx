import Link from "next/link";
import { ShieldCheck, KeyRound } from "lucide-react";
import { queryOne } from "@/lib/db";
import { setupSuperAdminAction } from "@/lib/actions/setup";
import { Notice } from "@/components/Notice";
import { Logo } from "@/components/Logo";
import { PendingButton } from "@/components/PendingButton";

export const metadata = { title: "Initial Setup" };

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const existing = await queryOne<{ count: number }>(
    "SELECT COUNT(*) AS count FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.slug = 'super_admin'",
  );
  const alreadyDone = (existing?.count ?? 0) > 0;

  return (
    <>
      <Logo />
      <h1>Initialize NEXUS.</h1>
      <p>Create the first Super Admin. This one-time screen stops working once a Super Admin exists.</p>
      <Notice searchParams={params} />
      {alreadyDone ? (
        <div className="stack">
          <div className="notice success"><ShieldCheck size={16} /><span>Setup is complete. Sign in from the Super Admin control room.</span></div>
          <Link href="/superadmin/login" className="btn btn-primary">Go to Super Admin login</Link>
          <Link href="/" className="btn btn-ghost">Back to storefront</Link>
        </div>
      ) : (
        <form action={setupSuperAdminAction} className="form">
          <div className="notice info">Requires the one-time setup token configured on the server (or run <code>npm run create-superadmin</code> from the CLI).</div>
          <div className="field"><label htmlFor="setupToken">Setup token</label><input id="setupToken" name="setupToken" type="password" className="input" required autoComplete="off" /></div>
          <div className="field"><label htmlFor="name">Your name</label><input id="name" name="name" className="input" required minLength={2} maxLength={120} autoComplete="name" /></div>
          <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" className="input" required maxLength={254} autoComplete="email" /></div>
          <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" className="input" required minLength={10} maxLength={200} autoComplete="new-password" aria-describedby="setup-pw-hint" /><small id="setup-pw-hint" className="field-hint">At least 10 characters with a letter and a number.</small></div>
          <div className="field"><label htmlFor="confirmPassword">Confirm password</label><input id="confirmPassword" name="confirmPassword" type="password" className="input" required minLength={10} maxLength={200} autoComplete="new-password" /></div>
          <PendingButton className="btn btn-primary btn-block btn-lg" pendingLabel="CREATING…" icon={<KeyRound size={15} />}>
            CREATE SUPER ADMIN
          </PendingButton>
        </form>
      )}
    </>
  );
}
