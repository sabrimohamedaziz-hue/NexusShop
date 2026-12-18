import Link from "next/link";
import { KeyRound } from "lucide-react";
import { resetPasswordAction } from "@/lib/actions/auth";
import { Notice } from "@/components/Notice";
import { Logo } from "@/components/Logo";
import { PendingButton } from "@/components/PendingButton";

export const metadata = { title: "Reset Password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  return (
    <>
      <Logo />
      <h1>Choose a new password.</h1>
      <p>Your reset link is single-use and expires after one hour.</p>
      <Notice searchParams={params} />
      {!token ? (
        <div className="notice error">This reset link is missing its token. <Link href="/forgot-password" className="link">Request a new one.</Link></div>
      ) : (
        <form action={resetPasswordAction} className="form">
          <input type="hidden" name="token" value={token} />
          <div className="field">
            <label htmlFor="password">New password</label>
            <input id="password" name="password" type="password" autoComplete="new-password" className="input" required minLength={10} maxLength={200} aria-describedby="reset-pw-hint" />
            <small id="reset-pw-hint" className="field-hint">At least 10 characters, including a letter and a number.</small>
          </div>
          <div className="field">
            <label htmlFor="confirmPassword">Confirm new password</label>
            <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" className="input" required minLength={10} maxLength={200} />
          </div>
          <PendingButton className="btn btn-primary btn-block btn-lg" pendingLabel="UPDATING…" icon={<KeyRound size={15} />}>
            UPDATE PASSWORD
          </PendingButton>
        </form>
      )}
      <p className="auth-footer"><Link href="/login">← Back to sign in</Link></p>
    </>
  );
}
