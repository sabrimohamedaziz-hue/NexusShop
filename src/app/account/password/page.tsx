import { KeyRound, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { changePasswordAction } from "@/lib/actions/auth";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Change Password" };

export default async function PasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  await requireUser("/account/password");
  return (
    <>
      <div className="account-hero">
        <div>
          <span className="eyebrow">ACCOUNT SECURITY</span>
          <h1>Change password</h1>
          <p>Use a unique password that you do not reuse on gaming accounts.</p>
        </div>
        <ShieldCheck size={34} style={{ color: "var(--success)" }} />
      </div>
      <Notice searchParams={params} />
      <div className="panel panel-pad" style={{ maxWidth: 600 }}>
        <form action={changePasswordAction} className="form">
          <div className="field">
            <label htmlFor="currentPassword">Current password</label>
            <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" className="input" required maxLength={200} />
          </div>
          <div className="field">
            <label htmlFor="password">New password</label>
            <input id="password" name="password" type="password" autoComplete="new-password" className="input" required minLength={10} maxLength={200} />
            <small className="field-hint">At least 10 characters, including a letter and a number.</small>
          </div>
          <div className="field">
            <label htmlFor="confirmPassword">Confirm new password</label>
            <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" className="input" required minLength={10} maxLength={200} />
          </div>
          <button className="btn btn-primary" type="submit" style={{ alignSelf: "flex-start" }}><KeyRound size={14} /> UPDATE PASSWORD</button>
        </form>
      </div>
    </>
  );
}
