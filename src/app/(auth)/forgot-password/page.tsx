import Link from "next/link";
import { Mail } from "lucide-react";
import { forgotPasswordAction } from "@/lib/actions/auth";
import { Notice } from "@/components/Notice";
import { Logo } from "@/components/Logo";
import { PendingButton } from "@/components/PendingButton";

export const metadata = { title: "Forgot Password" };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <>
      <Logo />
      <h1>Reset your password.</h1>
      <p>Enter your account email and we will queue a secure reset link.</p>
      <Notice searchParams={params} />
      <form action={forgotPasswordAction} className="form">
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="email" className="input" required maxLength={254} />
        </div>
        <PendingButton className="btn btn-primary btn-block btn-lg" pendingLabel="SENDING…" icon={<Mail size={15} />}>
          SEND RESET LINK
        </PendingButton>
      </form>
      <div className="notice info" style={{ marginTop: 18 }}>
        Email delivery must be configured by the store owner. In development, the reset link is shown on this page after submitting.
      </div>
      <p className="auth-footer"><Link href="/login">← Back to sign in</Link></p>
    </>
  );
}
