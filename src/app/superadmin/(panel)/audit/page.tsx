import Link from "next/link";
import { ScrollText, Search, ShieldCheck } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { escapeLike } from "@/lib/validation";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Audit Logs" };

const PAGE_SIZE = 50;

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function nextDayUtc(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

type AuditRow = {
  id: number; actor_id: number | null; actor_email: string | null; action: string;
  entity_type: string | null; entity_id: string | null; metadata: string | null;
  ip_address: string | null; user_agent: string | null; created_at: string;
};

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const action = typeof params.action === "string" ? params.action : "";
  const from = typeof params.from === "string" && isIsoDate(params.from) ? params.from : "";
  const to = typeof params.to === "string" && isIsoDate(params.to) ? params.to : "";
  const rawPage = Number(params.page);
  const requestedPage = Number.isFinite(rawPage) ? Math.max(1, Math.trunc(rawPage)) : 1;
  const where = ["1=1"];
  const values: (string | number)[] = [];
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    where.push("(action ILIKE ? ESCAPE '\\' OR actor_email ILIKE ? ESCAPE '\\' OR entity_type ILIKE ? ESCAPE '\\' OR entity_id ILIKE ? ESCAPE '\\' OR metadata ILIKE ? ESCAPE '\\')");
    values.push(pattern, pattern, pattern, pattern, pattern);
  }
  if (action) { where.push("action = ?"); values.push(action); }
  if (from) { where.push("created_at >= ?"); values.push(`${from}T00:00:00Z`); }
  if (to) { where.push("created_at < ?"); values.push(`${nextDayUtc(to)}T00:00:00Z`); }
  const total =
    (await queryOne<{ count: number }>(`SELECT COUNT(*) AS count FROM audit_logs WHERE ${where.join(" AND ")}`, values))?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, pages);
  const [logs, actions] = await Promise.all([
    queryAll<AuditRow>(
      `SELECT id, actor_id, actor_email, action, entity_type, entity_id, metadata,
              ip_address, user_agent, created_at
       FROM audit_logs WHERE ${where.join(" AND ")} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...values, PAGE_SIZE, (page - 1) * PAGE_SIZE],
    ),
    queryAll<{ action: string }>("SELECT DISTINCT action FROM audit_logs ORDER BY action"),
  ]);
  const linkFor = (nextPage: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (action) sp.set("action", action);
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    sp.set("page", String(nextPage));
    return `/superadmin/audit?${sp}`;
  };

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">IMMUTABLE TRAIL</span>
          <h1>Audit logs</h1>
          <p>Administrative logins, product and order changes, payment decisions, permission changes and global settings. Database triggers prevent edits and deletion.</p>
        </div>
        <div className="page-head-actions"><span className="badge success"><ShieldCheck size={10} /> Append-only</span><span className="badge neutral">{total} records</span></div>
      </div>
      <Notice searchParams={params} />

      <div className="table-wrap">
        <div className="table-toolbar">
          <form method="get" action="/superadmin/audit">
            <div className="search-form">
              <Search size={14} />
              <input className="input" name="q" defaultValue={q} placeholder="Action, actor, entity…" aria-label="Search audit logs" />
            </div>
            <select name="action" className="select" defaultValue={action} aria-label="Action" style={{ width: 220 }}>
              <option value="">All actions</option>
              {actions.map((item) => <option key={item.action} value={item.action}>{item.action}</option>)}
            </select>
            <input type="date" name="from" className="input" defaultValue={from} aria-label="From date" style={{ width: 140 }} />
            <input type="date" name="to" className="input" defaultValue={to} aria-label="To date" style={{ width: 140 }} />
            <button className="btn btn-secondary btn-sm" type="submit">Filter</button>
            <Link href="/superadmin/audit" className="btn btn-ghost btn-sm">Reset</Link>
          </form>
        </div>
        {logs.length === 0 ? (
          <div className="empty-state" style={{ margin: 14 }}>
            <span className="icon"><ScrollText size={22} /></span>
            <h3>No audit records matched</h3>
            <p>Change the filters or perform an administrative action.</p>
          </div>
        ) : (
          <table className="data-table" style={{ whiteSpace: "normal" }}>
            <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Metadata</th><th>Network</th></tr></thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{formatDateTime(log.created_at)}<span className="sub">#{log.id}</span></td>
                  <td>{log.actor_email || <span className="muted">system / guest</span>}<span className="sub">ID: {log.actor_id ?? "—"}</span></td>
                  <td className="primary-cell mono-cell">{log.action}</td>
                  <td>{log.entity_type || "—"}<span className="sub">{log.entity_id || ""}</span></td>
                  <td style={{ maxWidth: 300, wordBreak: "break-word" }}>
                    {log.metadata ? <code style={{ fontSize: 9, color: "var(--muted)" }}>{log.metadata}</code> : <span className="muted">—</span>}
                  </td>
                  <td>{log.ip_address || "—"}<span className="sub" title={log.user_agent ?? ""}>{log.user_agent ? log.user_agent.slice(0, 40) : ""}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="table-footer">
          <span>Page {page} of {pages}</span>
          <div className="row">
            {page > 1 && <Link href={linkFor(page - 1)} className="btn btn-ghost btn-sm">← Prev</Link>}
            {page < pages && <Link href={linkFor(page + 1)} className="btn btn-ghost btn-sm">Next →</Link>}
          </div>
        </div>
      </div>
    </>
  );
}
