import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, LockKeyhole, Send, UserRound } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { formatDateTime } from "@/lib/format";
import { parsePositiveInt } from "@/lib/validation";
import { adminReplyAction, updateTicketAction } from "@/lib/actions/admin-support";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Support Ticket" };

export default async function AdminTicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const actor = await requirePermission(PERMISSIONS.supportManage);
  const canCustomers = actor.permissions.includes(PERMISSIONS.customersManage);
  const canOrders = actor.permissions.includes(PERMISSIONS.ordersManage);
  const ticketId = parsePositiveInt(id);
  if (!ticketId) notFound();
  const ticket = await queryOne<{ id: number; ticket_number: string; subject: string; status: string; priority: string; name: string; email: string; user_id: number | null; order_id: number | null; order_number: string | null; assigned_to: number | null; created_at: string; updated_at: string }>(
    `SELECT t.id, t.ticket_number, t.subject, t.status, t.priority, t.name, t.email, t.user_id,
            t.order_id, o.order_number, t.assigned_to, t.created_at, t.updated_at
     FROM support_tickets t LEFT JOIN orders o ON o.id = t.order_id WHERE t.id = ?`,
    [ticketId],
  );
  if (!ticket) notFound();
  const [messages, staff] = await Promise.all([
    queryAll<{ id: number; sender_name: string; sender_type: string; message: string; is_internal: number; created_at: string }>(
      "SELECT id, sender_name, sender_type, message, is_internal, created_at FROM support_messages WHERE ticket_id = ? ORDER BY created_at, id",
      [ticket.id],
    ),
    queryAll<{ id: number; name: string }>(
      `SELECT DISTINCT u.id, u.name FROM users u JOIN user_roles ur ON ur.user_id = u.id
       WHERE u.account_status = 'active' ORDER BY u.name`,
    ),
  ]);

  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/admin/support" className="tiny muted row" style={{ gap: 5 }}><ArrowLeft size={12} /> All tickets</Link>
          <h1 style={{ marginTop: 8 }}>{ticket.subject}</h1>
          <p>{ticket.ticket_number} · {ticket.name} ({ticket.email}) · opened {formatDateTime(ticket.created_at)}</p>
        </div>
        <div className="page-head-actions"><StatusBadge status={ticket.priority} /><StatusBadge status={ticket.status} /></div>
      </div>
      <Notice searchParams={query} />

      <div className="detail-grid">
        <div className="stack">
          <div className="panel">
            <div className="panel-head"><h2>Conversation</h2><span className="badge neutral">{messages.length} messages</span></div>
            <div className="panel-body stack">
              {messages.map((message) => (
                <div
                  key={message.id}
                  style={{
                    maxWidth: "90%",
                    alignSelf: message.sender_type === "staff" ? "flex-end" : "flex-start",
                    padding: "12px 14px",
                    borderRadius: 12,
                    border: message.is_internal ? "1px dashed rgba(244,184,96,.4)" : "1px solid var(--line)",
                    background: message.is_internal ? "rgba(244,184,96,.07)" : message.sender_type === "staff" ? "rgba(137,91,255,.1)" : "rgba(244,246,255,.04)",
                  }}
                >
                  <div className="row-between" style={{ gap: 16, marginBottom: 5 }}>
                    <strong style={{ fontSize: 11 }}>{message.sender_name} {message.is_internal ? "· internal note" : ""}</strong>
                    <span className="muted" style={{ fontSize: 9 }}>{formatDateTime(message.created_at)}</span>
                  </div>
                  <p style={{ whiteSpace: "pre-line", fontSize: 12, color: "#d4dbeb" }}>{message.message}</p>
                </div>
              ))}
            </div>
            <div className="panel-body" style={{ borderTop: "1px solid var(--line)" }}>
              <form action={adminReplyAction} className="form" style={{ gap: 10 }}>
                <input type="hidden" name="ticketId" value={ticket.id} />
                <div className="field">
                  <label htmlFor="message">Staff reply</label>
                  <textarea id="message" name="message" className="textarea" rows={4} required maxLength={5000} placeholder="Reply to the customer or add an internal note…" />
                </div>
                <div className="row-between wrap">
                  <label className="checkbox"><input type="checkbox" name="internal" /><span><LockKeyhole size={12} /> Internal note (not visible to the customer)</span></label>
                  <button className="btn btn-primary btn-sm" type="submit"><Send size={13} /> SAVE REPLY</button>
                </div>
              </form>
            </div>
          </div>
        </div>

        <aside className="stack">
          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}>Ticket controls</h3>
            <form action={updateTicketAction} className="form" style={{ marginTop: 12, gap: 10 }}>
              <input type="hidden" name="ticketId" value={ticket.id} />
              <div className="field">
                <label>Status</label>
                <select name="status" aria-label="Status" className="select" defaultValue={ticket.status}>
                  <option value="open">Open</option>
                  <option value="in_progress">In progress</option>
                  <option value="waiting_customer">Waiting for customer</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div className="field">
                <label>Priority</label>
                <select name="priority" aria-label="Priority" className="select" defaultValue={ticket.priority}>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div className="field">
                <label>Assign to</label>
                <select name="assignedTo" aria-label="Assign to" className="select" defaultValue={ticket.assigned_to ?? ""}>
                  <option value="">Unassigned</option>
                  {staff.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select>
              </div>
              <button className="btn btn-secondary btn-sm" type="submit">Update ticket</button>
            </form>
          </div>

          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}><UserRound size={14} /> Customer</h3>
            <div className="kv-list" style={{ marginTop: 10 }}>
              <div className="kv"><span>Name</span><strong>{ticket.name}</strong></div>
              <div className="kv"><span>Email</span><strong>{ticket.email}</strong></div>
              <div className="kv"><span>Opened</span><strong>{formatDateTime(ticket.created_at)}</strong></div>
              <div className="kv"><span>Updated</span><strong>{formatDateTime(ticket.updated_at)}</strong></div>
            </div>
            {ticket.user_id && canCustomers && <Link href={`/admin/customers/${ticket.user_id}`} className="btn btn-ghost btn-sm" style={{ marginTop: 8 }}>Customer profile</Link>}
            {ticket.order_id && canOrders && <Link href={`/admin/orders/${ticket.order_id}`} className="btn btn-ghost btn-sm">Order {ticket.order_number}</Link>}
          </div>
        </aside>
      </div>
    </>
  );
}
