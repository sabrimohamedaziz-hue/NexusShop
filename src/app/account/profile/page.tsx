import { BadgeCheck, Mail, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { updateProfileAction, resendVerificationAction } from "@/lib/actions/auth";
import { formatDateTime } from "@/lib/format";
import { Notice } from "@/components/Notice";

export const metadata = { title: "My Profile" };

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const user = await requireUser("/account/profile");
  return (
    <>
      <div className="account-hero">
        <div>
          <span className="eyebrow">ACCOUNT DETAILS</span>
          <h1>My profile</h1>
          <p>Keep your account information up to date.</p>
        </div>
        <span className="avatar" style={{ width: 52, height: 52, fontSize: 17 }}>{user.name.slice(0, 1).toUpperCase()}</span>
      </div>
      <Notice searchParams={params} />
      <div className="grid-2">
        <div className="panel panel-pad">
          <h2 style={{ fontSize: 18 }}><UserRound size={17} style={{ display: "inline", marginRight: 7 }} /> Personal information</h2>
          <form action={updateProfileAction} className="form" style={{ marginTop: 18 }}>
            <div className="field">
              <label htmlFor="name">Full name</label>
              <input id="name" name="name" className="input" defaultValue={user.name} required minLength={2} maxLength={120} />
            </div>
            <div className="field">
              <label htmlFor="email">Email address</label>
              <input id="email" className="input" value={user.email} readOnly />
              <small className="field-hint">Email changes require support assistance.</small>
            </div>
            <button className="btn btn-primary" type="submit" style={{ alignSelf: "flex-start" }}>SAVE PROFILE</button>
          </form>
        </div>
        <div className="panel panel-pad">
          <h2 style={{ fontSize: 18 }}><Mail size={17} style={{ display: "inline", marginRight: 7 }} /> Email verification</h2>
          <div className="stack" style={{ marginTop: 18 }}>
            <div className="row-between">
              <span className="muted tiny">Status</span>
              {user.email_verified ? <span className="badge success">Verified</span> : <span className="badge warning">Not verified</span>}
            </div>
            <div className="row-between">
              <span className="muted tiny">Member since</span>
              <span className="tiny">{formatDateTime(user.created_at)}</span>
            </div>
            <div className="row-between">
              <span className="muted tiny">Last sign-in</span>
              <span className="tiny">{formatDateTime(user.last_login_at)}</span>
            </div>
            {!user.email_verified && (
              <form action={resendVerificationAction}>
                <button className="btn btn-secondary btn-sm" type="submit"><BadgeCheck size={13} /> Resend verification</button>
              </form>
            )}
            <p className="field-hint">Verification is required only when the store enables it. Email delivery must be configured by the store owner.</p>
          </div>
        </div>
      </div>
    </>
  );
}
