import Link from "next/link";
import { Search, ShoppingBag } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { formatDateTime, formatMoney, orderStatusLabel } from "@/lib/format";
import { escapeLike } from "@/lib/validation";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Orders" };

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function nextDayUtc(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

type Order = {
  id: number; order_number: string; customer_name: string; customer_email: string;
  total_minor: number; currency: string; payment_status: string; fulfillment_status: string;
  payment_method: string; created_at: string;
};

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.ordersManage);
  const params = await searchParams;
  const settings = await getSettings();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent ?? 3);
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const payment = typeof params.payment === "string" ? params.payment : "";
  const fulfillment = typeof params.fulfillment === "string" ? params.fulfillment : "";
  const from = typeof params.from === "string" && isIsoDate(params.from) ? params.from : "";
  const to = typeof params.to === "string" && isIsoDate(params.to) ? params.to : "";

  const where = ["1=1"];
  const values: (string | number)[] = [];
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    where.push("(o.order_number ILIKE ? ESCAPE '\\' OR o.customer_email ILIKE ? ESCAPE '\\' OR o.customer_name ILIKE ? ESCAPE '\\')");
    values.push(pattern, pattern, pattern);
  }
  if (payment) { where.push("o.payment_status = ?"); values.push(payment); }
  if (fulfillment) { where.push("o.fulfillment_status = ?"); values.push(fulfillment); }
  if (from) { where.push("o.created_at >= ?"); values.push(`${from}T00:00:00Z`); }
  if (to) { where.push("o.created_at < ?"); values.push(`${nextDayUtc(to)}T00:00:00Z`); }

  const orders = await queryAll<Order>(
    `SELECT o.id, o.order_number, o.customer_name, o.customer_email, o.total_minor, o.currency,
            o.payment_status, o.fulfillment_status, o.payment_method, o.created_at
     FROM orders o WHERE ${where.join(" AND ")} ORDER BY o.created_at DESC, o.id DESC LIMIT 200`,
    values,
  );

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">COMMERCE</span>
          <h1>Orders</h1>
          <p>Review every order, verify payments, fulfil digital items and keep an internal trail.</p>
        </div>
        <div className="page-head-actions">
          <Link href="/admin/payments" className="btn btn-secondary btn-sm">Payment queue</Link>
        </div>
      </div>
      <Notice searchParams={params} />

      <div className="table-wrap">
        <div className="table-toolbar">
          <form method="get" action="/admin/orders">
            <div className="search-form">
              <Search size={14} />
              <input className="input" name="q" defaultValue={q} placeholder="Order, name or email…" aria-label="Search orders" />
            </div>
            <select className="select" name="payment" defaultValue={payment} aria-label="Payment status" style={{ width: 145 }}>
              <option value="">Payment: all</option>
              <option value="pending">Pending</option>
              <option value="verification">Verification</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
            </select>
            <select className="select" name="fulfillment" defaultValue={fulfillment} aria-label="Fulfilment status" style={{ width: 145 }}>
              <option value="">Fulfilment: all</option>
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
              <option value="ready">Ready</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <input className="input" type="date" name="from" defaultValue={from} aria-label="From date" style={{ width: 140 }} />
            <input className="input" type="date" name="to" defaultValue={to} aria-label="To date" style={{ width: 140 }} />
            <button className="btn btn-secondary btn-sm" type="submit">Filter</button>
            <Link href="/admin/orders" className="btn btn-ghost btn-sm">Reset</Link>
          </form>
          <span className="muted tiny">{orders.length} order{orders.length === 1 ? "" : "s"}</span>
        </div>

        {orders.length === 0 ? (
          <div className="empty-state" style={{ margin: 14 }}>
            <span className="icon"><ShoppingBag size={22} /></span>
            <h3>No orders matched</h3>
            <p>Try clearing the filters. New orders appear here automatically.</p>
          </div>
        ) : (
          <table className="data-table">
            <thead><tr><th>Order</th><th>Customer</th><th>Placed</th><th>Payment</th><th>Fulfilment</th><th>Total</th><th></th></tr></thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="primary-cell">{order.order_number}<span className="sub">{order.payment_method.replaceAll("_", " ")}</span></td>
                  <td>{order.customer_name}<span className="sub">{order.customer_email}</span></td>
                  <td>{formatDateTime(order.created_at)}</td>
                  <td><StatusBadge status={order.payment_status} /></td>
                  <td><StatusBadge status={order.fulfillment_status} /></td>
                  <td>{formatMoney(order.total_minor, order.currency, symbol, exponent)}<span className="sub">{orderStatusLabel(order.payment_status, order.fulfillment_status)}</span></td>
                  <td><Link href={`/admin/orders/${order.id}`} className="btn btn-secondary btn-sm">Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
