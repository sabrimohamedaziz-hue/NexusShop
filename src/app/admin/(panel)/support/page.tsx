import Link from "next/link";
import { LifeBuoy, Search } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { formatDateTime } from "@/lib/format";
import { escapeLike } from "@/lib/validation";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Support" };

type Ticket = {
  id: number; ticket_number: string; subject: string; name: string; email: string;
  status: string; priority: string; assigned_name: string | null; updated_at: string; message_count: number;
};

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.supportManage);
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const status = typeof params.status === "string" ? params.status : "";
  const where = ["1=1"];
  const values: string[] = [];
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    where.push("(t.ticket_number ILIKE ? ESCAPE '\\' OR t.subject ILIKE ? ESCAPE '\\' OR t.email ILIKE ? ESCAPE '\\' OR t.name ILIKE ? ESCAPE '\\')");
    values.push(pattern, pattern, pattern, pattern);
  }
  if (status) { where.push("t.status = ?"); values.push(status); }
  const tickets = await queryAll<Ticket>(
    `SELECT t.id, t.ticket_number, t.subject, t.name, t.email, t.status, t.priority,
            u.name AS assigned_name, t.updated_at,
            (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id = t.id AND m.is_internal = 0) AS message_count
     FROM support_tickets t LEFT JOIN users u ON u.id = t.assigned_to
     WHERE ${where.join(" AND ")} ORDER BY
       CASE WHEN t.status IN ('resolved', 'closed') THEN 1 ELSE 0 END,
       CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
       t.updated_at DESC, t.id DESC LIMIT 200`,
    values,
  );
  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">CUSTOMER CARE</span>
          <h1>Support tickets</h1>
          <p>Reply to customers, keep internal notes and track each conversation to resolution.</p>
        </div>
      </div>
      <Notice searchParams={params} />
      <div className="table-wrap">
        <div className="table-toolbar">
          <form method="get" action="/admin/support">
            <div className="search-form">
              <Search size={14} />
              <input className="input" name="q" defaultValue={q} placeholder="Ticket, subject, name or email…" aria-label="Search tickets" />
            </div>
            <select className="select" name="status" defaultValue={status} aria-label="Ticket status" style={{ width: 165 }}>
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In progress</option>
              <option value="waiting_customer">Waiting for customer</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
            <button className="btn btn-secondary btn-sm" type="submit">Filter</button>
            <Link href="/admin/support" className="btn btn-ghost btn-sm">Reset</Link>
          </form>
          <span className="muted tiny">{tickets.length} tickets</span>
        </div>
        {tickets.length === 0 ? (
          <div className="empty-state" style={{ margin: 14 }}>
            <span className="icon"><LifeBuoy size={22} /></span>
            <h3>No tickets matched</h3>
            <p>Support tickets from the contact form and customer accounts appear here.</p>
          </div>
        ) : (
          <table className="data-table">
            <thead><tr><th>Ticket</th><th>Customer</th><th>Priority</th><th>Status</th><th>Assigned</th><th>Updated</th><th></th></tr></thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.id}>
                  <td className="primary-cell">{ticket.subject}<span className="sub">{ticket.ticket_number} · {ticket.message_count} messages</span></td>
                  <td>{ticket.name}<span className="sub">{ticket.email}</span></td>
                  <td><StatusBadge status={ticket.priority} /></td>
                  <td><StatusBadge status={ticket.status} /></td>
                  <td>{ticket.assigned_name || <span className="muted">Unassigned</span>}</td>
                  <td>{formatDateTime(ticket.updated_at)}</td>
                  <td><Link href={`/admin/support/${ticket.id}`} className="btn btn-secondary btn-sm">Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
