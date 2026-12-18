import Link from "next/link";
import { Bell, ChevronRight, LifeBuoy, Package, Settings, ShieldCheck, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { formatDateTime, formatMoney, orderStatusLabel } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { Notice } from "@/components/Notice";

export const metadata = { title: "My Account" };

type MiniOrder = {
  id: number;
  order_number: string;
  total_minor: number;
  currency: string;
  payment_status: string;
  fulfillment_status: string;
  created_at: string;
};

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const user = await requireUser();
  const [settings, orders, orderCountRow, openTicketsRow, unreadRow] = await Promise.all([
    getSettings(),
    queryAll<MiniOrder>(
      "SELECT id, order_number, total_minor, currency, payment_status, fulfillment_status, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 4",
      [user.id],
    ),
    queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM orders WHERE user_id = ?", [user.id]),
    queryOne<{ count: number }>(
      "SELECT COUNT(*) AS count FROM support_tickets WHERE user_id = ? AND status NOT IN ('resolved','closed')",
      [user.id],
    ),
    queryOne<{ count: number }>(
      "SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0",
      [user.id],
    ),
  ]);
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const orderCount = orderCountRow?.count ?? 0;
  const openTickets = openTicketsRow?.count ?? 0;
  const unread = unreadRow?.count ?? 0;
  const isStaff = user.roles.length > 0;

  return (
    <>
      <Notice searchParams={params} />
      <div className="account-hero">
        <div>
          <span className="eyebrow">MY NEXUS</span>
          <h1>Hey, {user.name.split(" ")[0]}.</h1>
          <p>Your orders, account security and support in one place.</p>
        </div>
        <span className="avatar" style={{ width: 62, height: 62, fontSize: 20 }}>{user.name.slice(0, 1).toUpperCase()}</span>
      </div>

      <div className="quick-grid" style={{ marginBottom: 20 }}>
        <Link href="/account/orders" className="quick-card">
          <span className="icon"><Package size={16} /></span>
          <strong>{orderCount} order{orderCount === 1 ? "" : "s"}</strong>
          <span>View your order history</span>
        </Link>
        <Link href="/account/support" className="quick-card">
          <span className="icon"><LifeBuoy size={16} /></span>
          <strong>{openTickets} open ticket{openTickets === 1 ? "" : "s"}</strong>
          <span>Support conversations</span>
        </Link>
        <Link href="/account/notifications" className="quick-card">
          <span className="icon"><Bell size={16} /></span>
          <strong>{unread} unread</strong>
          <span>Order and account notices</span>
        </Link>
      </div>

      {isStaff && (
        <div className="notice info" style={{ marginBottom: 20 }}>
          <ShieldCheck size={16} />
          <div style={{ flex: 1 }}>
            Your account has staff access: {user.roles.map((role) => role.replaceAll("_", " ")).join(", ")}.
          </div>
          <Link href="/admin" className="btn btn-secondary btn-sm">Open admin</Link>
          {user.roles.includes("super_admin") && <Link href="/superadmin" className="btn btn-primary btn-sm">Super Admin</Link>}
        </div>
      )}

      <div className="panel">
        <div className="panel-head">
          <h2>Recent orders</h2>
          <Link href="/account/orders" className="tiny link">View all</Link>
        </div>
        {orders.length === 0 ? (
          <div className="panel-body">
            <div className="empty-state" style={{ minHeight: 160 }}>
              <span className="icon"><Package size={20} /></span>
              <h3>No orders yet</h3>
              <p>When you buy something, it will appear here.</p>
              <Link href="/store" className="btn btn-primary btn-sm">Explore the store</Link>
            </div>
          </div>
        ) : (
          <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
            <table className="data-table">
              <thead><tr><th>Order</th><th>Date</th><th>Status</th><th>Total</th><th></th></tr></thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="primary-cell">{order.order_number}</td>
                    <td>{formatDateTime(order.created_at)}</td>
                    <td><span className="badge neutral">{orderStatusLabel(order.payment_status, order.fulfillment_status)}</span></td>
                    <td>{formatMoney(order.total_minor, order.currency, symbol, exponent)}</td>
                    <td><Link href={`/account/orders/${order.id}`} className="btn btn-ghost btn-sm">Details <ChevronRight size={12} /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid-2" style={{ marginTop: 18 }}>
        <Link href="/account/profile" className="panel panel-pad row-between">
          <div className="row"><UserRound size={17} style={{ color: "var(--blue-bright)" }} /><div><strong style={{ fontSize: 13, display: "block" }}>Profile</strong><span className="muted tiny">Name, email and verification</span></div></div>
          <ChevronRight size={15} />
        </Link>
        <Link href="/account/password" className="panel panel-pad row-between">
          <div className="row"><Settings size={17} style={{ color: "var(--purple-bright)" }} /><div><strong style={{ fontSize: 13, display: "block" }}>Security</strong><span className="muted tiny">Change your password</span></div></div>
          <ChevronRight size={15} />
        </Link>
      </div>
    </>
  );
}
