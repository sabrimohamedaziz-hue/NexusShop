import Link from "next/link";
import { redirect } from "next/navigation";
import { UserPlus } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { registerAction } from "@/lib/actions/auth";
import { Notice } from "@/components/Notice";
import { safeRedirectPath } from "@/lib/validation";
import { Logo } from "@/components/Logo";
import { PendingButton } from "@/components/PendingButton";

export const metadata = { title: "Create Account" };

export default async function RegisterPage({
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
      <h1>Join the Nexus.</h1>
      <p>Create an account for order history, saved carts and support.</p>
      <Notice searchParams={params} />
      <form action={registerAction} className="form">
        <input type="hidden" name="next" value={next} />
        <div className="field">
          <label htmlFor="name">Full name</label>
          <input id="name" name="name" autoComplete="name" className="input" required minLength={2} maxLength={120} />
        </div>
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="email" className="input" required maxLength={254} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="new-password" className="input" required minLength={10} maxLength={200} aria-describedby="password-hint" />
          <small id="password-hint" className="field-hint">At least 10 characters, including a letter and a number.</small>
        </div>
        <div className="field">
          <label htmlFor="confirmPassword">Confirm password</label>
          <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" className="input" required minLength={10} maxLength={200} />
        </div>
        <label className="checkbox">
          <input type="checkbox" name="terms" required />
          <span>I agree to the <Link href="/terms" className="link">terms</Link> and <Link href="/privacy" className="link">privacy policy</Link>.</span>
        </label>
        <PendingButton
          className="btn btn-primary btn-block btn-lg"
          pendingLabel="CREATING ACCOUNT…"
          icon={<UserPlus size={15} />}
        >
          CREATE ACCOUNT
        </PendingButton>
      </form>
      <p className="auth-footer">
        Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link>
      </p>
    </>
  );
}
