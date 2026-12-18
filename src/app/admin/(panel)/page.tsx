import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  Clock3,
  CreditCard,
  Headphones,
  Package,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatDateTime, formatMoney, orderStatusLabel, orderStatusTone } from "@/lib/format";
import { PERMISSIONS } from "@/lib/permissions";
import { BarChart, DonutChart, HorizontalBars } from "@/components/Charts";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Admin Overview" };

export default async function AdminDashboard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const actor = await requirePermission(PERMISSIONS.dashboardView);
  const settings = await getSettings();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const money = (minor: number) => formatMoney(minor, settings.currency || "TND", symbol, exponent);

  const canSeeCommerce = [
    PERMISSIONS.ordersManage,
    PERMISSIONS.reportsView,
    PERMISSIONS.financeView,
  ].some((permission) => actor.permissions.includes(permission));
  const canOrders = actor.permissions.includes(PERMISSIONS.ordersManage);
  const canCustomers = actor.permissions.includes(PERMISSIONS.customersManage);
  const canProducts = actor.permissions.includes(PERMISSIONS.productsManage);
  const canSupport = actor.permissions.includes(PERMISSIONS.supportManage);

  const totalSales = canOrders || canSeeCommerce
    ? (await queryOne<{ total: number }>("SELECT COALESCE(SUM(total_minor),0) AS total FROM orders WHERE payment_status = 'paid'"))?.total ?? 0
    : 0;
  const todaySales = canOrders
    ? (await queryOne<{ total: number }>("SELECT COALESCE(SUM(total_minor),0) AS total FROM orders WHERE payment_status = 'paid' AND created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC')"))?.total ?? 0
    : 0;
  const totalOrders = canOrders || canSeeCommerce
    ? (await queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM orders"))?.count ?? 0
    : 0;
  const pendingOrders = canOrders
    ? (await queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM orders WHERE payment_status IN ('pending','verification')"))?.count ?? 0
    : 0;
  const completedOrders = canOrders
    ? (await queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM orders WHERE fulfillment_status = 'completed'"))?.count ?? 0
    : 0;
  const customers = canCustomers
    ? (await queryOne<{ count: number }>(
        "SELECT COUNT(*) AS count FROM users u WHERE NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id)",
      ))?.count ?? 0
    : 0;
  const activeProducts = canProducts
    ? (await queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM products WHERE is_archived = 0"))?.count ?? 0
    : 0;
  const lowStock = canProducts
    ? (await queryOne<{ count: number }>(
        `SELECT COUNT(*) AS count FROM products p
         WHERE p.is_archived = 0 AND (
           (p.stock_quantity IS NOT NULL AND p.stock_quantity <= 5)
           OR (p.delivery_type = 'automatic' AND
               (SELECT COUNT(*) FROM digital_stock ds WHERE ds.product_id = p.id AND ds.status = 'available') <= 5)
         )`,
      ))?.count ?? 0
    : 0;

  const salesByDay = canSeeCommerce
    ? await queryAll<{ day: string; total: number }>(
        "SELECT (created_at AT TIME ZONE 'UTC')::date::text AS day, SUM(total_minor) AS total FROM orders WHERE payment_status = 'paid' AND created_at >= NOW() - INTERVAL '13 days' GROUP BY (created_at AT TIME ZONE 'UTC')::date",
      )
    : [];
  const ordersByDay = canSeeCommerce
    ? await queryAll<{ day: string; count: number }>(
        "SELECT (created_at AT TIME ZONE 'UTC')::date::text AS day, COUNT(*) AS count FROM orders WHERE created_at >= NOW() - INTERVAL '13 days' GROUP BY (created_at AT TIME ZONE 'UTC')::date",
      )
    : [];
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - (13 - index));
    return date.toISOString().slice(0, 10);
  });
  const salesMap = new Map(salesByDay.map((row) => [row.day, row.total]));
  const ordersMap = new Map(ordersByDay.map((row) => [row.day, row.count]));
  const salesSeries = days.map((day) => ({ label: day.slice(8), value: salesMap.get(day) ?? 0 }));
  const ordersSeries = days.map((day) => ({ label: day.slice(8), value: ordersMap.get(day) ?? 0 }));

  const bestSellers = canSeeCommerce
    ? await queryAll<{ label: string; value: number }>(
        `SELECT oi.product_name AS label, SUM(oi.quantity) AS value
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE o.payment_status NOT IN ('cancelled', 'failed') AND o.fulfillment_status != 'cancelled'
         GROUP BY oi.product_name ORDER BY value DESC LIMIT 5`,
      )
    : [];
  const revenueByCategory = canSeeCommerce
    ? await queryAll<{ label: string; value: number }>(
        `SELECT COALESCE(c.name, 'Uncategorized') AS label, SUM(oi.line_total_minor) AS value
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         LEFT JOIN products p ON p.id = oi.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE o.payment_status = 'paid'
         GROUP BY label ORDER BY value DESC LIMIT 6`,
      )
    : [];
  const statusDistribution = canSeeCommerce
    ? await queryAll<{ label: string; value: number }>(
        `SELECT CASE
           WHEN payment_status = 'refunded' THEN 'Refunded'
           WHEN payment_status = 'pending' THEN 'Pending Payment'
           WHEN payment_status = 'verification' THEN 'Payment Verification'
           WHEN fulfillment_status = 'completed' THEN 'Completed'
           WHEN fulfillment_status = 'cancelled' OR payment_status IN ('failed','cancelled') THEN 'Cancelled'
           WHEN fulfillment_status = 'ready' THEN 'Ready for Delivery'
           WHEN fulfillment_status = 'processing' THEN 'Processing'
           ELSE 'Paid'
         END AS label, COUNT(*) AS value
         FROM orders GROUP BY label ORDER BY value DESC`,
      )
    : [];
  const recentOrders = canOrders
    ? await queryAll<{
        id: number; order_number: string; customer_name: string; total_minor: number;
        currency: string; payment_status: string; fulfillment_status: string; created_at: string;
      }>(
        "SELECT id, order_number, customer_name, total_minor, currency, payment_status, fulfillment_status, created_at FROM orders ORDER BY created_at DESC, id DESC LIMIT 8",
      )
    : [];
  const supportOpen = canSupport ? (await queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM support_tickets WHERE status IN ('open','in_progress')"))?.count ?? 0 : 0;
  const supportWaiting = canSupport ? (await queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM support_tickets WHERE status = 'waiting_customer'"))?.count ?? 0 : 0;
  const supportUnassigned = canSupport ? (await queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM support_tickets WHERE assigned_to IS NULL AND status NOT IN ('resolved','closed')"))?.count ?? 0 : 0;
  const supportUrgent = canSupport ? (await queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM support_tickets WHERE priority IN ('high','urgent') AND status NOT IN ('resolved','closed')"))?.count ?? 0 : 0;

  const cards = [
    { label: "Total sales", value: money(totalSales), note: "Paid orders only", icon: Wallet, color: "var(--blue)", permission: PERMISSIONS.ordersManage },
    { label: "Today's sales", value: money(todaySales), note: "Since midnight UTC", icon: ArrowUpRight, color: "var(--success)", permission: PERMISSIONS.ordersManage },
    { label: "Total orders", value: String(totalOrders), note: `${pendingOrders} awaiting attention`, icon: ShoppingBag, color: "var(--purple)", permission: PERMISSIONS.ordersManage },
    { label: "Completed", value: String(completedOrders), note: "Fulfilment completed", icon: Package, color: "var(--success)", permission: PERMISSIONS.ordersManage },
    { label: "Customers", value: String(customers), note: "Non-staff accounts", icon: Users, color: "var(--blue-bright)", permission: PERMISSIONS.customersManage },
    { label: "Active products", value: String(activeProducts), note: "Published in catalog", icon: Boxes, color: "var(--purple-bright)", permission: PERMISSIONS.productsManage },
    { label: "Low stock", value: String(lowStock), note: "At or below 5 units", icon: AlertTriangle, color: "var(--warning)", permission: PERMISSIONS.productsManage },
    { label: "Pending orders", value: String(pendingOrders), note: "Payment or verification", icon: CreditCard, color: "var(--warning)", permission: PERMISSIONS.ordersManage },
    { label: "Open tickets", value: String(supportOpen), note: "Open or in progress", icon: Headphones, color: "var(--blue)", permission: PERMISSIONS.supportManage },
    { label: "Waiting on customer", value: String(supportWaiting), note: "Support queue", icon: Clock3, color: "var(--warning)", permission: PERMISSIONS.supportManage },
    { label: "Unassigned tickets", value: String(supportUnassigned), note: "Needs an owner", icon: Users, color: "var(--purple)", permission: PERMISSIONS.supportManage },
    { label: "High priority", value: String(supportUrgent), note: "High or urgent", icon: AlertTriangle, color: "var(--danger)", permission: PERMISSIONS.supportManage },
  ];
  const visibleCards = cards.filter(
    (card) => !card.permission || actor.permissions.includes(card.permission),
  );

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">ADMIN CONSOLE</span>
          <h1>Store overview</h1>
          <p>Live figures from the NEXUS SHOP database. No sample statistics.</p>
        </div>
        <div className="page-head-actions">
          {actor.permissions.includes(PERMISSIONS.ordersManage) && <Link href="/admin/orders" className="btn btn-secondary btn-sm">Manage orders</Link>}
          {actor.permissions.includes(PERMISSIONS.productsManage) && <Link href="/admin/products/new" className="btn btn-primary btn-sm">Add product</Link>}
        </div>
      </div>

      <Notice searchParams={params} />

      <div className="stat-grid">
        {visibleCards.map((card) => {
          const Icon = card.icon;
          return (
            <div className="stat-card" key={card.label} style={{ "--stat-color": card.color } as React.CSSProperties}>
              <div className="stat-label"><Icon size={12} /> {card.label}</div>
              <div className="stat-value">{card.value}</div>
              <div className="stat-note">{card.note}</div>
            </div>
          );
        })}
      </div>

      {canSeeCommerce && (
        <div className="chart-grid">
        <div className="chart-card wide">
          <div className="chart-head"><div><h3>Sales over time</h3><p>Paid revenue, last 14 days · {settings.currency || "TND"}</p></div><span className="badge success">{money(totalSales)}</span></div>
          <BarChart data={salesSeries} valueLabel={money} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Orders over time</h3><p>All orders, last 14 days</p></div></div>
          <BarChart data={ordersSeries} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Order status distribution</h3><p>Across all orders</p></div></div>
          <DonutChart data={statusDistribution} centerLabel="ORDERS" centerValue={String(totalOrders)} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Best-selling products</h3><p>By units in non-cancelled orders</p></div></div>
          <HorizontalBars data={bestSellers.map((item) => ({ ...item, display: `${item.value} units` }))} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Revenue by category</h3><p>Paid order lines (pre-discount)</p></div></div>
          <HorizontalBars data={revenueByCategory.map((item) => ({ ...item, display: money(item.value) }))} />
        </div>
        </div>
      )}

      {canOrders && (
        <div className="panel">
        <div className="panel-head">
          <h2>Recent orders</h2>
          <Link href="/admin/orders" className="tiny link">View all</Link>
        </div>
        {recentOrders.length > 0 ? (
          <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
            <table className="data-table">
              <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Status</th><th>Total</th><th></th></tr></thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td className="primary-cell">{order.order_number}</td>
                    <td>{order.customer_name}</td>
                    <td>{formatDateTime(order.created_at)}</td>
                    <td><span className={`badge ${orderStatusTone(order.payment_status, order.fulfillment_status)}`}>{orderStatusLabel(order.payment_status, order.fulfillment_status)}</span></td>
                    <td>{formatMoney(order.total_minor, order.currency, symbol, exponent)}</td>
                    <td><Link href={`/admin/orders/${order.id}`} className="btn btn-ghost btn-sm">Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="panel-body"><p className="muted tiny">No orders yet.</p></div>
        )}
        </div>
      )}
    </>
  );
}
