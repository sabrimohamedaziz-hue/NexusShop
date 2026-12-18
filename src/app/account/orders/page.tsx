import Link from "next/link";
import { Package, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { formatDateTime, formatMoney, orderStatusLabel, orderStatusTone } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { Notice } from "@/components/Notice";

export const metadata = { title: "My Orders" };

type Order = {
  id: number;
  order_number: string;
  total_minor: number;
  currency: string;
  payment_status: string;
  fulfillment_status: string;
  created_at: string;
  item_count: number;
};

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const user = await requireUser("/account/orders");
  const [settings, orders] = await Promise.all([
    getSettings(),
    queryAll<Order>(
      `SELECT o.id, o.order_number, o.total_minor, o.currency, o.payment_status,
              o.fulfillment_status, o.created_at,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
       FROM orders o WHERE o.user_id = ? ORDER BY o.created_at DESC, o.id DESC LIMIT 100`,
      [user.id],
    ),
  ]);
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);

  return (
    <>
      <Notice searchParams={params} />
      <div className="account-hero">
        <div>
          <span className="eyebrow">ORDER HISTORY</span>
          <h1>My orders</h1>
          <p>Track payment, processing and digital delivery.</p>
        </div>
        <span className="badge neutral">{orders.length} total</span>
      </div>

      {orders.length === 0 ? (
        <div className="empty-state">
          <span className="icon"><Package size={22} /></span>
          <h3>No orders yet</h3>
          <p>Your purchases will be listed here with their status and delivery details.</p>
          <Link href="/store" className="btn btn-primary">Explore the store</Link>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Order</th><th>Placed</th><th>Items</th><th>Status</th><th>Total</th><th></th></tr></thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="primary-cell">{order.order_number}</td>
                  <td>{formatDateTime(order.created_at)}</td>
                  <td>{order.item_count}</td>
                  <td><span className={`badge ${orderStatusTone(order.payment_status, order.fulfillment_status)}`}>{orderStatusLabel(order.payment_status, order.fulfillment_status)}</span></td>
                  <td>{formatMoney(order.total_minor, order.currency, symbol, exponent)}</td>
                  <td><Link href={`/account/orders/${order.id}`} className="btn btn-ghost btn-sm">Details <ChevronRight size={12} /></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
