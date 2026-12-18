import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageSquareText, Send } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { parsePositiveInt } from "@/lib/validation";
import { customerReplyAction } from "@/lib/actions/support";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Support Conversation" };

type Ticket = {
  id: number;
  ticket_number: string;
  subject: string;
  status: string;
  priority: string;
  created_at: string;
  updated_at: string;
};

type Message = {
  id: number;
  sender_name: string;
  sender_type: string;
  message: string;
  created_at: string;
};

export default async function TicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const user = await requireUser("/account/support");
  const ticketId = parsePositiveInt(id);
  if (!ticketId) notFound();
  const ticket = await queryOne<Ticket>(
    "SELECT id, ticket_number, subject, status, priority, created_at, updated_at FROM support_tickets WHERE id = ? AND user_id = ?",
    [ticketId, user.id],
  );
  if (!ticket) notFound();
  const messages = await queryAll<Message>(
    "SELECT id, sender_name, sender_type, message, created_at FROM support_messages WHERE ticket_id = ? AND is_internal = 0 ORDER BY created_at, id",
    [ticket.id],
  );

  return (
    <>
      <Notice searchParams={query} />
      <Link href="/account/support" className="tiny muted row" style={{ gap: 5 }}><ArrowLeft size={12} /> All tickets</Link>
      <div className="row-between" style={{ margin: "10px 0 18px", alignItems: "flex-start", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 28 }}>{ticket.subject}</h1>
          <p className="muted tiny">{ticket.ticket_number} · opened {formatDateTime(ticket.created_at)}</p>
        </div>
        <div className="row wrap"><StatusBadge status={ticket.priority} label={`${ticket.priority} priority`} /><StatusBadge status={ticket.status} /></div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2><MessageSquareText size={15} /> Conversation</h2></div>
        <div className="panel-body stack">
          {messages.map((message) => (
            <div
              key={message.id}
              style={{
                alignSelf: message.sender_type === "customer" ? "flex-end" : "flex-start",
                maxWidth: "86%",
                padding: "12px 14px",
                borderRadius: 12,
                background: message.sender_type === "customer" ? "rgba(83,109,254,.13)" : "rgba(244,246,255,.05)",
                border: "1px solid var(--line)",
              }}
            >
              <div className="row-between" style={{ gap: 16, marginBottom: 5 }}>
                <strong style={{ fontSize: 11 }}>{message.sender_name}</strong>
                <span className="muted" style={{ fontSize: 9 }}>{formatDateTime(message.created_at)}</span>
              </div>
              <p style={{ whiteSpace: "pre-line", fontSize: 12, color: "#d4dbeb" }}>{message.message}</p>
            </div>
          ))}
          {messages.length === 0 && <p className="muted tiny">No messages yet.</p>}
        </div>
        {ticket.status !== "closed" ? (
          <div className="panel-body" style={{ borderTop: "1px solid var(--line)" }}>
            <form action={customerReplyAction} className="form" style={{ gap: 10 }}>
              <input type="hidden" name="ticketId" value={ticket.id} />
              <div className="field">
                <label htmlFor="message">Reply</label>
                <textarea id="message" name="message" className="textarea" rows={4} required maxLength={5000} placeholder="Add more details for the support team…" />
              </div>
              <button type="submit" className="btn btn-primary" style={{ alignSelf: "flex-start" }}><Send size={13} /> SEND REPLY</button>
            </form>
          </div>
        ) : (
          <div className="panel-body" style={{ borderTop: "1px solid var(--line)" }}>
            <div className="notice info">This ticket is closed. Open a new ticket if you need further assistance.</div>
          </div>
        )}
      </div>
    </>
  );
}
