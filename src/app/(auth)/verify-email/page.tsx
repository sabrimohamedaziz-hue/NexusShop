import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { verifyEmailAction } from "@/lib/actions/auth";
import { Notice } from "@/components/Notice";
import { Logo } from "@/components/Logo";
import { PendingButton } from "@/components/PendingButton";

export const metadata = { title: "Verify Email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  return (
    <>
      <Logo />
      <h1>Verify your email.</h1>
      <p>Confirm the address attached to your NEXUS SHOP account.</p>
      <Notice searchParams={params} />
      {token ? (
        <form action={verifyEmailAction} className="form">
          <input type="hidden" name="token" value={token} />
          <PendingButton className="btn btn-primary btn-block btn-lg" pendingLabel="VERIFYING…" icon={<BadgeCheck size={15} />}>
            VERIFY EMAIL
          </PendingButton>
        </form>
      ) : (
        <div className="notice error">
          This verification link is missing its token. Sign in and request a new one from your <Link href="/account" className="link">account page</Link>.
        </div>
      )}
      <p className="auth-footer"><Link href="/account">Go to my account</Link></p>
    </>
  );
}
