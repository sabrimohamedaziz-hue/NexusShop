import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldAlert, UserRound } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { formatDate, formatDateTime, formatMoney, orderStatusLabel, orderStatusTone } from "@/lib/format";
import { parsePositiveInt } from "@/lib/validation";
import { setCustomerStatusAction } from "@/lib/actions/admin-people";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Customer Profile" };

export default async function CustomerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const actor = await requirePermission(PERMISSIONS.customersManage);
  const canOrders = actor.permissions.includes(PERMISSIONS.ordersManage);
  const canSupport = actor.permissions.includes(PERMISSIONS.supportManage);
  const userId = parsePositiveInt(id);
  if (!userId) notFound();
  const user = await queryOne<{ id: number; name: string; email: string; account_status: string; email_verified: number; created_at: string; last_login_at: string | null }>(
    "SELECT id, name, email, account_status, email_verified, created_at, last_login_at FROM users WHERE id = ?",
    [userId],
  );
  if (!user) notFound();
  const [settings, roles, orders, tickets] = await Promise.all([
    getSettings(),
    queryAll<{ name: string; slug: string }>(
      "SELECT r.name, r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?",
      [user.id],
    ),
    queryAll<{ id: number; order_number: string; total_minor: number; currency: string; payment_status: string; fulfillment_status: string; created_at: string }>(
      "SELECT id, order_number, total_minor, currency, payment_status, fulfillment_status, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC",
      [user.id],
    ),
    queryAll<{ id: number; ticket_number: string; subject: string; status: string; created_at: string }>(
      "SELECT id, ticket_number, subject, status, created_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC",
      [user.id],
    ),
  ]);
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const totalSpent = orders.filter((order) => order.payment_status === "paid").reduce((sum, order) => sum + order.total_minor, 0);
  const isStaff = roles.length > 0;

  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/admin/customers" className="tiny muted row" style={{ gap: 5 }}><ArrowLeft size={12} /> All customers</Link>
          <h1 style={{ marginTop: 8 }}>{user.name}</h1>
          <p>{user.email} · joined {formatDate(user.created_at)} · last login {formatDateTime(user.last_login_at)}</p>
        </div>
        <div className="page-head-actions">
          <StatusBadge status={user.account_status} />
          {user.email_verified ? <span className="badge success">Email verified</span> : <span className="badge warning">Email unverified</span>}
        </div>
      </div>
      <Notice searchParams={query} />

      <div className="detail-grid">
        <div className="stack">
          <div className="panel">
            <div className="panel-head"><h2>Orders</h2><span className="badge neutral">{orders.length}</span></div>
            {orders.length === 0 ? (
              <div className="panel-body"><p className="muted tiny">This customer has not placed an order.</p></div>
            ) : (
              <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
                <table className="data-table">
                  <thead><tr><th>Order</th><th>Date</th><th>Status</th><th>Total</th><th></th></tr></thead>
                  <tbody>
                    {orders.map((order) => (
                      <tr key={order.id}>
                        <td className="primary-cell">{order.order_number}</td>
                        <td>{formatDateTime(order.created_at)}</td>
                        <td><span className={`badge ${orderStatusTone(order.payment_status, order.fulfillment_status)}`}>{orderStatusLabel(order.payment_status, order.fulfillment_status)}</span></td>
                        <td>{formatMoney(order.total_minor, order.currency, symbol, exponent)}</td>
                        <td>{canOrders && <Link href={`/admin/orders/${order.id}`} className="btn btn-ghost btn-sm">Open</Link>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-head"><h2>Support tickets</h2><span className="badge neutral">{tickets.length}</span></div>
            <div className="panel-body stack" style={{ gap: 8 }}>
              {tickets.map((ticket) =>
                canSupport ? (
                  <Link href={`/admin/support/${ticket.id}`} key={ticket.id} className="list-row">
                    <div className="main"><strong>{ticket.subject}</strong><span>{ticket.ticket_number} · {formatDateTime(ticket.created_at)}</span></div>
                    <StatusBadge status={ticket.status} />
                  </Link>
                ) : (
                  <div key={ticket.id} className="list-row">
                    <div className="main"><strong>{ticket.subject}</strong><span>{ticket.ticket_number} · {formatDateTime(ticket.created_at)}</span></div>
                    <StatusBadge status={ticket.status} />
                  </div>
                ),
              )}
              {tickets.length === 0 && <p className="muted tiny">No support tickets.</p>}
            </div>
          </div>
        </div>

        <aside className="stack">
          <div className="panel panel-pad">
            <h3 style={{ fontSize: 15 }}><UserRound size={14} /> Account</h3>
            <div className="kv-list" style={{ marginTop: 10 }}>
              <div className="kv"><span>User ID</span><strong>{user.id}</strong></div>
              <div className="kv"><span>Name</span><strong>{user.name}</strong></div>
              <div className="kv"><span>Email</span><strong>{user.email}</strong></div>
              <div className="kv"><span>Joined</span><strong>{formatDate(user.created_at)}</strong></div>
              <div className="kv"><span>Lifetime paid</span><strong>{formatMoney(totalSpent, settings.currency, symbol, exponent)}</strong></div>
              <div className="kv"><span>Roles</span><strong>{roles.map((role) => role.name).join(", ") || "Customer"}</strong></div>
            </div>
          </div>

          {!isStaff && user.id !== actor.id ? (
            <div className="panel panel-pad">
              <h3 style={{ fontSize: 15 }}><ShieldAlert size={14} /> Access control</h3>
              <p className="muted tiny" style={{ marginTop: 8 }}>Suspending an account revokes its sessions immediately. It does not delete order history.</p>
              <form action={setCustomerStatusAction} style={{ marginTop: 12 }}>
                <input type="hidden" name="userId" value={user.id} />
                <input type="hidden" name="status" value={user.account_status === "active" ? "suspended" : "active"} />
                <button type="submit" className={`btn btn-sm ${user.account_status === "active" ? "btn-danger" : "btn-success"}`}>
                  {user.account_status === "active" ? "Suspend account" : "Reactivate account"}
                </button>
              </form>
            </div>
          ) : (
            <div className="notice info">Staff accounts are managed in the Super Admin area.</div>
          )}
        </aside>
      </div>
    </>
  );
}
