import Link from "next/link";
import { LifeBuoy, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Support Tickets" };

type Ticket = {
  id: number;
  ticket_number: string;
  subject: string;
  status: string;
  priority: string;
  updated_at: string;
  message_count: number;
};

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const user = await requireUser("/account/support");
  const tickets = await queryAll<Ticket>(
    `SELECT t.id, t.ticket_number, t.subject, t.status, t.priority, t.updated_at,
            (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id = t.id AND m.is_internal = 0) AS message_count
     FROM support_tickets t WHERE t.user_id = ? ORDER BY t.updated_at DESC`,
    [user.id],
  );
  return (
    <>
      <Notice searchParams={params} />
      <div className="account-hero">
        <div>
          <span className="eyebrow">HELP CENTER</span>
          <h1>Support tickets</h1>
          <p>Your conversations with the NEXUS SHOP team.</p>
        </div>
        <Link href="/contact" className="btn btn-primary"><Plus size={14} /> New ticket</Link>
      </div>
      {tickets.length === 0 ? (
        <div className="empty-state">
          <span className="icon"><LifeBuoy size={22} /></span>
          <h3>No support tickets</h3>
          <p>Need help with an order or product? Open a ticket and we will reply.</p>
          <Link href="/contact" className="btn btn-secondary">Contact support</Link>
        </div>
      ) : (
        <div className="list-stack">
          {tickets.map((ticket) => (
            <Link href={`/account/support/${ticket.id}`} className="list-row" key={ticket.id}>
              <div className="main">
                <strong>{ticket.subject}</strong>
                <span>{ticket.ticket_number} · {ticket.message_count} message{ticket.message_count === 1 ? "" : "s"} · updated {formatDateTime(ticket.updated_at)}</span>
              </div>
              <div className="side row wrap">
                <StatusBadge status={ticket.priority} label={`${ticket.priority} priority`} />
                <StatusBadge status={ticket.status} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
