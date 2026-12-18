import Link from "next/link";
import { Download, BarChart3 } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { formatDateTime, formatMoney } from "@/lib/format";
import { BarChart, DonutChart, HorizontalBars } from "@/components/Charts";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Sales Reports" };

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function nextDayUtc(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.reportsView);
  const params = await searchParams;
  const settings = await getSettings();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent ?? 3);
  const money = (minor: number) => formatMoney(minor, settings.currency, symbol, exponent);
  const rawFrom = typeof params.from === "string" && isIsoDate(params.from) ? params.from : "";
  const rawTo = typeof params.to === "string" && isIsoDate(params.to) ? params.to : "";
  const invalidOrder = Boolean(rawFrom && rawTo && rawFrom > rawTo);
  const from = invalidOrder ? rawTo : rawFrom;
  const to = invalidOrder ? rawFrom : rawTo;

  const dateClauses: string[] = [];
  const dateParams: string[] = [];
  if (from) {
    dateClauses.push("o.created_at >= ?");
    dateParams.push(`${from}T00:00:00Z`);
  }
  if (to) {
    dateClauses.push("o.created_at < ?");
    dateParams.push(`${nextDayUtc(to)}T00:00:00Z`);
  }
  const range = dateClauses.length ? dateClauses.join(" AND ") : "1=1";
  const rangeO2 = range.replaceAll("o.", "o2.");

  const [totals, refunds, monthlyDesc, byCategory, topProducts, paymentDistribution, paidOrders] = await Promise.all([
    queryOne<{ revenue: number; orders: number; discounts: number; tax: number; units: number }>(
      `SELECT COALESCE(SUM(o.total_minor),0) AS revenue, COUNT(*) AS orders,
              COALESCE(SUM(o.discount_minor),0) AS discounts, COALESCE(SUM(o.tax_minor),0) AS tax,
              COALESCE((SELECT SUM(oi.quantity) FROM order_items oi JOIN orders o2 ON o2.id = oi.order_id WHERE o2.payment_status='paid' AND ${rangeO2}),0) AS units
       FROM orders o WHERE o.payment_status = 'paid' AND ${range}`,
      [...dateParams, ...dateParams],
    ),
    queryOne<{ total: number; count: number }>(
      `SELECT COALESCE(SUM(o.total_minor),0) AS total, COUNT(*) AS count FROM orders o WHERE o.payment_status = 'refunded' AND ${range}`,
      dateParams,
    ),
    queryAll<{ month: string; total: number }>(
      `SELECT TO_CHAR(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month, SUM(o.total_minor) AS total
       FROM orders o WHERE o.payment_status = 'paid' AND ${range}
       GROUP BY month ORDER BY month DESC LIMIT 12`,
      dateParams,
    ),
    queryAll<{ label: string; value: number }>(
      `SELECT COALESCE(c.name, 'Uncategorized') AS label, SUM(oi.line_total_minor) AS value
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       LEFT JOIN products p ON p.id = oi.product_id LEFT JOIN categories c ON c.id = p.category_id
       WHERE o.payment_status = 'paid' AND ${range}
       GROUP BY label ORDER BY value DESC`,
      dateParams,
    ),
    queryAll<{ label: string; value: number }>(
      `SELECT oi.product_name AS label, SUM(oi.line_total_minor) AS value
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.payment_status = 'paid' AND ${range}
       GROUP BY oi.product_name ORDER BY value DESC LIMIT 8`,
      dateParams,
    ),
    queryAll<{ label: string; value: number }>(
      `SELECT o.payment_status AS label, COUNT(*) AS value FROM orders o WHERE ${range} GROUP BY o.payment_status`,
      dateParams,
    ),
    queryAll<{ id: number; order_number: string; customer_name: string; total_minor: number; currency: string; created_at: string }>(
      `SELECT o.id, o.order_number, o.customer_name, o.total_minor, o.currency, o.created_at FROM orders o
       WHERE o.payment_status = 'paid' AND ${range} ORDER BY o.created_at DESC, o.id DESC LIMIT 12`,
      dateParams,
    ),
  ]);
  const monthly = monthlyDesc.reverse();
  const averageOrder = totals?.orders ? Math.round(totals.revenue / totals.orders) : 0;
  const csvParams = new URLSearchParams();
  if (from) csvParams.set("from", from);
  if (to) csvParams.set("to", to);
  const csvHref = `/api/admin/reports/csv${csvParams.toString() ? `?${csvParams.toString()}` : ""}`;

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">BUSINESS INTELLIGENCE</span>
          <h1>Sales reports</h1>
          <p>Revenue is based on paid orders in the database. Refunds are reported separately.</p>
        </div>
        <div className="page-head-actions">
          <span className="badge neutral">{!from && !to ? "All time" : `${from || "start"} → ${to || "now"}`}</span>
          <a href={csvHref} className="btn btn-secondary btn-sm"><Download size={13} /> Export CSV</a>
        </div>
      </div>
      <Notice searchParams={params} />

      <form className="filter-bar" method="get" action="/admin/reports">
        <input type="date" name="from" className="input" defaultValue={from} aria-label="From date" />
        <input type="date" name="to" className="input" defaultValue={to} aria-label="To date" />
        <button className="btn btn-secondary" type="submit">Apply range</button>
        <Link href="/admin/reports" className="btn btn-ghost">Reset</Link>
      </form>

      <div className="stat-grid">
        <div className="stat-card"><div className="stat-label">Gross paid revenue</div><div className="stat-value">{money(totals?.revenue ?? 0)}</div><div className="stat-note">Paid orders in range</div></div>
        <div className="stat-card"><div className="stat-label">Paid orders</div><div className="stat-value">{totals?.orders ?? 0}</div><div className="stat-note">{totals?.units ?? 0} digital units</div></div>
        <div className="stat-card"><div className="stat-label">Average order</div><div className="stat-value">{money(averageOrder)}</div><div className="stat-note">Revenue ÷ paid orders</div></div>
        <div className="stat-card"><div className="stat-label">Discounts given</div><div className="stat-value">{money(totals?.discounts ?? 0)}</div><div className="stat-note">Coupon discounts</div></div>
        <div className="stat-card"><div className="stat-label">Tax collected</div><div className="stat-value">{money(totals?.tax ?? 0)}</div><div className="stat-note">Configured tax only</div></div>
        <div className="stat-card"><div className="stat-label">Refunded</div><div className="stat-value">{money(refunds?.total ?? 0)}</div><div className="stat-note">{refunds?.count ?? 0} orders recorded</div></div>
      </div>

      <div className="chart-grid">
        <div className="chart-card wide">
          <div className="chart-head"><div><h3>Monthly revenue</h3><p>Paid orders · up to 12 months</p></div></div>
          <BarChart data={monthly.map((row) => ({ label: row.month.slice(2), value: row.total }))} valueLabel={money} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Revenue by category</h3><p>Paid order lines</p></div></div>
          <HorizontalBars data={byCategory.map((row) => ({ ...row, display: money(row.value) }))} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Top products</h3><p>By paid revenue</p></div></div>
          <HorizontalBars data={topProducts.map((row) => ({ ...row, display: money(row.value) }))} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Payment status mix</h3><p>All orders in range</p></div></div>
          <DonutChart
            data={paymentDistribution.map((row) => ({ label: row.label, value: row.value }))}
            centerLabel="ORDERS"
            centerValue={String(paymentDistribution.reduce((sum, row) => sum + row.value, 0))}
          />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Report notes</h3><p>What the numbers mean</p></div><BarChart3 size={16} /></div>
          <ul className="stack muted" style={{ gap: 10, fontSize: 11 }}>
            <li>• Revenue counts orders with payment status “paid”.</li>
            <li>• Refunded orders are excluded from paid revenue and shown separately.</li>
            <li>• Tax is only included when a tax rate is configured.</li>
            <li>• No projected or fabricated figures are used.</li>
          </ul>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>Recent paid orders</h2><span className="badge neutral">{paidOrders.length}</span></div>
        <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
          <table className="data-table">
            <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th></th></tr></thead>
            <tbody>
              {paidOrders.map((order) => (
                <tr key={order.id}>
                  <td className="primary-cell">{order.order_number}</td>
                  <td>{order.customer_name}</td>
                  <td>{formatDateTime(order.created_at)}</td>
                  <td>{formatMoney(order.total_minor, order.currency, symbol, exponent)}</td>
                  <td><Link href={`/admin/orders/${order.id}`} className="btn btn-ghost btn-sm">Open</Link></td>
                </tr>
              ))}
              {paidOrders.length === 0 && <tr><td colSpan={5} className="muted">No paid orders in this range.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
