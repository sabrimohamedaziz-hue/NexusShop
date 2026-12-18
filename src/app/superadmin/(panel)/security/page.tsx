import { KeyRound, Laptop, LogOut, ShieldAlert, ShieldCheck } from "lucide-react";
import { getCurrentSessionTokenHash, requireSuperAdmin } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatDateTime } from "@/lib/format";
import { revokeSessionAction, saveSecuritySettingsAction } from "@/lib/actions/admin-settings";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Security" };

export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireSuperAdmin();
  const currentHash = await getCurrentSessionTokenHash();
  const params = await searchParams;
  const [settings, sessions, attempts, securityEvents] = await Promise.all([
    getSettings(),
    queryAll<{ id: number; user_id: number; token_hash: string; name: string; email: string; roles: string | null; ip_address: string | null; user_agent: string | null; created_at: string; expires_at: string; last_seen_at: string }>(
      `SELECT s.id, s.user_id, s.token_hash, u.name, u.email,
              (SELECT STRING_AGG(r.name, ', ') FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id) AS roles,
              s.ip_address, s.user_agent, s.created_at, s.expires_at, s.last_seen_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.revoked_at IS NULL AND s.expires_at > NOW()
       ORDER BY s.last_seen_at DESC, s.id DESC LIMIT 100`,
    ),
    queryAll<{ id: number; email: string; ip_address: string | null; success: number; created_at: string }>(
      "SELECT id, email, ip_address, success, created_at FROM login_attempts ORDER BY created_at DESC, id DESC LIMIT 30",
    ),
    queryAll<{ id: number; action: string; actor_email: string | null; ip_address: string | null; created_at: string }>(
      "SELECT id, action, actor_email, ip_address, created_at FROM audit_logs WHERE action LIKE 'auth.%' OR action LIKE 'security.%' OR action LIKE 'admin.%' ORDER BY created_at DESC, id DESC LIMIT 20",
    ),
  ]);

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">DEFENSE</span>
          <h1>Security</h1>
          <p>Session lifetime, login lockout, active devices and recent security events.</p>
        </div>
        <div className="page-head-actions"><span className="badge success"><ShieldCheck size={10} /> Server-side sessions</span></div>
      </div>
      <Notice searchParams={params} />

      <div className="detail-grid">
        <div className="stack">
          <div className="panel">
            <div className="panel-head"><h2><KeyRound size={15} /> Security configuration</h2></div>
            <div className="panel-body">
              <form action={saveSecuritySettingsAction} className="form">
                <div className="form-grid">
                  <div className="field"><label>Session lifetime (hours)</label><input name="sessionHours" type="number" min={1} max={720} className="input" defaultValue={settings.session_hours ?? "168"} aria-label="Session lifetime (hours)"/></div>
                  <div className="field"><label>Login failure threshold</label><input name="lockoutThreshold" type="number" min={3} max={50} className="input" defaultValue={settings.lockout_threshold ?? "8"} aria-label="Login failure threshold"/></div>
                  <div className="field"><label>Lockout window (minutes)</label><input name="lockoutMinutes" type="number" min={1} max={1440} className="input" defaultValue={settings.lockout_minutes ?? "15"} aria-label="Lockout window (minutes)"/></div>
                  <label className="checkbox" style={{ alignSelf: "end" }}>
                    <input type="checkbox" name="emailVerificationRequired" defaultChecked={settings.email_verification_required === "true"} />
                    <span>Require verified email before login</span>
                  </label>
                </div>
                <div className="notice info">Two-factor authentication is not enabled. It would require a real authenticator or hardware-key integration before it can be offered as a working feature.</div>
                <button className="btn btn-primary" type="submit" style={{ alignSelf: "flex-start" }}>SAVE SECURITY SETTINGS</button>
              </form>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h2><Laptop size={15} /> Active sessions</h2><span className="badge neutral">{sessions.length}</span></div>
            <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
              <table className="data-table">
                <thead><tr><th>User</th><th>Network</th><th>Started</th><th>Expires</th><th></th></tr></thead>
                <tbody>
                  {sessions.map((session) => {
                    const isCurrent = Boolean(currentHash && session.token_hash === currentHash);
                    return (
                      <tr key={session.id}>
                        <td className="primary-cell">
                          {session.name} {isCurrent && <span className="badge success" style={{ marginLeft: 4 }}>Current</span>}
                          <span className="sub">{session.email} · {session.roles || "Customer"}</span>
                        </td>
                        <td>{session.ip_address || "unknown"}<span className="sub" title={session.user_agent ?? ""}>{session.user_agent ? session.user_agent.slice(0, 46) : "no user agent"}</span></td>
                        <td>{formatDateTime(session.created_at)}<span className="sub">seen {formatDateTime(session.last_seen_at)}</span></td>
                        <td>{formatDateTime(session.expires_at)}</td>
                        <td>
                          {isCurrent ? (
                            <span className="muted tiny">This device</span>
                          ) : (
                            <form action={revokeSessionAction}>
                              <input type="hidden" name="sessionId" value={session.id} />
                              <button className="btn btn-danger btn-sm" type="submit"><LogOut size={12} /> Revoke</button>
                            </form>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {sessions.length === 0 && <tr><td colSpan={5} className="muted">No active sessions.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className="stack">
          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}><ShieldAlert size={14} /> Recent login attempts</h3>
            <div className="timeline" style={{ marginTop: 12 }}>
              {attempts.map((attempt) => (
                <div className="timeline-item" key={attempt.id}>
                  <strong>{attempt.email}</strong>
                  <span>{attempt.ip_address || "no IP"} · {formatDateTime(attempt.created_at)}</span>
                  <p style={{ color: attempt.success ? "var(--success)" : "var(--danger)" }}>{attempt.success ? "Successful sign-in" : "Failed sign-in"}</p>
                </div>
              ))}
              {attempts.length === 0 && <p className="muted tiny">No sign-in attempts recorded.</p>}
            </div>
          </div>

          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}>Security events</h3>
            <div className="timeline" style={{ marginTop: 12 }}>
              {securityEvents.map((event) => (
                <div className="timeline-item" key={event.id}>
                  <strong>{event.action}</strong>
                  <span>{event.actor_email || "unknown"} · {event.ip_address || "no IP"}</span>
                  <p>{formatDateTime(event.created_at)}</p>
                </div>
              ))}
              {securityEvents.length === 0 && <p className="muted tiny">No security events yet.</p>}
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
