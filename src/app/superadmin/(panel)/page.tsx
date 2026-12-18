import Link from "next/link";
import { Activity, ArrowUpRight, CreditCard, Package, ShieldAlert, ShoppingBag, UserCog, Users, Wallet } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatDateTime, formatMoney } from "@/lib/format";
import { BarChart, DonutChart } from "@/components/Charts";

export const metadata = { title: "Super Admin Overview" };

export default async function SuperAdminOverview() {
  await requireSuperAdmin();
  const [
    settings,
    revenueRow,
    ordersRow,
    customersRow,
    adminsRow,
    productsRow,
    pendingPayments,
    refundedRow,
    activeSessionsRow,
    revenueByDay,
    paymentMix,
    adminActivity,
    securityEvents,
  ] = await Promise.all([
    getSettings(),
    queryOne<{ total: number }>("SELECT COALESCE(SUM(total_minor),0) AS total FROM orders WHERE payment_status = 'paid'"),
    queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM orders"),
    queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM users u WHERE NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id=u.id)"),
    queryOne<{ count: number }>("SELECT COUNT(DISTINCT user_id) AS count FROM user_roles"),
    queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM products WHERE is_archived = 0"),
    queryOne<{ count: number; total: number }>("SELECT COUNT(*) AS count, COALESCE(SUM(amount_minor),0) AS total FROM payments WHERE status IN ('pending','verification')"),
    queryOne<{ total: number }>("SELECT COALESCE(SUM(total_minor),0) AS total FROM orders WHERE payment_status = 'refunded'"),
    queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM sessions WHERE revoked_at IS NULL AND expires_at > NOW()"),
    queryAll<{ day: string; total: number }>(
      "SELECT (created_at AT TIME ZONE 'UTC')::date::text AS day, SUM(total_minor) AS total FROM orders WHERE payment_status='paid' AND created_at >= NOW() - INTERVAL '13 days' GROUP BY (created_at AT TIME ZONE 'UTC')::date",
    ),
    queryAll<{ label: string; value: number }>("SELECT status AS label, COUNT(*) AS value FROM payments GROUP BY status ORDER BY value DESC"),
    queryAll<{ id: number; actor_email: string | null; action: string; entity_type: string | null; created_at: string }>(
      "SELECT id, actor_email, action, entity_type, created_at FROM audit_logs WHERE actor_id IN (SELECT user_id FROM user_roles) ORDER BY created_at DESC LIMIT 8",
    ),
    queryAll<{ id: number; action: string; actor_email: string | null; ip_address: string | null; created_at: string }>(
      "SELECT id, action, actor_email, ip_address, created_at FROM audit_logs WHERE action LIKE 'auth.%failed%' OR action LIKE 'security.%' OR action LIKE 'admin.%' ORDER BY created_at DESC LIMIT 8",
    ),
  ]);
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const money = (minor: number) => formatMoney(minor, settings.currency, symbol, exponent);
  const revenue = revenueRow?.total ?? 0;
  const orders = ordersRow?.count ?? 0;
  const customers = customersRow?.count ?? 0;
  const admins = adminsRow?.count ?? 0;
  const products = productsRow?.count ?? 0;
  const refunded = refundedRow?.total ?? 0;
  const activeSessions = activeSessionsRow?.count ?? 0;
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - (13 - index));
    return date.toISOString().slice(0, 10);
  });
  const revenueMap = new Map(revenueByDay.map((row) => [row.day, row.total]));
  const revenueSeries = days.map((day) => ({ label: day.slice(8), value: revenueMap.get(day) ?? 0 }));

  const cards = [
    { label: "Store revenue", value: money(revenue), note: "Paid orders", icon: Wallet, color: "var(--purple)" },
    { label: "Total orders", value: String(orders), note: "All time", icon: ShoppingBag, color: "var(--blue)" },
    { label: "Customers", value: String(customers), note: "Non-staff accounts", icon: Users, color: "var(--blue-bright)" },
    { label: "Administrators", value: String(admins), note: "Accounts with roles", icon: UserCog, color: "var(--purple-bright)" },
    { label: "Active products", value: String(products), note: "Published catalog", icon: Package, color: "var(--success)" },
    { label: "Pending payments", value: String(pendingPayments?.count ?? 0), note: money(pendingPayments?.total ?? 0), icon: CreditCard, color: "var(--warning)" },
    { label: "Refunded", value: money(refunded), note: "Recorded refunds", icon: ArrowUpRight, color: "var(--danger)" },
    { label: "Active sessions", value: String(activeSessions), note: "Signed-in devices", icon: Activity, color: "var(--success)" },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">CONTROL ROOM</span>
          <h1>Super Admin overview</h1>
          <p>Store-wide health, access and financial signals from the live database.</p>
        </div>
        <div className="page-head-actions">
          <Link href="/superadmin/audit" className="btn btn-secondary btn-sm">Audit trail</Link>
          <Link href="/superadmin/administrators" className="btn btn-primary btn-sm">Manage admins</Link>
        </div>
      </div>

      <div className="stat-grid">
        {cards.map((card) => {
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

      <div className="chart-grid">
        <div className="chart-card wide">
          <div className="chart-head"><div><h3>Revenue · last 14 days</h3><p>Paid orders only</p></div><span className="badge purple">All-time {money(revenue)}</span></div>
          <BarChart data={revenueSeries} valueLabel={money} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Payment mix</h3><p>Every payment record</p></div></div>
          <DonutChart data={paymentMix} centerLabel="PAYMENTS" centerValue={String(paymentMix.reduce((sum, row) => sum + row.value, 0))} />
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Recent admin activity</h3><p>Latest audited staff actions</p></div></div>
          <div className="timeline">
            {adminActivity.map((event) => (
              <div className="timeline-item" key={event.id}>
                <strong>{event.action}</strong>
                <span>{event.actor_email || "system"} · {formatDateTime(event.created_at)}</span>
                {event.entity_type && <p>{event.entity_type}</p>}
              </div>
            ))}
            {adminActivity.length === 0 && <p className="muted tiny">No admin actions yet.</p>}
          </div>
        </div>
        <div className="chart-card">
          <div className="chart-head"><div><h3>Recent security events</h3><p>Failed logins, access changes and security actions</p></div><ShieldAlert size={16} /></div>
          <div className="timeline">
            {securityEvents.map((event) => (
              <div className="timeline-item" key={event.id}>
                <strong>{event.action}</strong>
                <span>{event.actor_email || "unknown"} · {event.ip_address || "no IP"} · {formatDateTime(event.created_at)}</span>
              </div>
            ))}
            {securityEvents.length === 0 && <p className="muted tiny">No security events recorded.</p>}
          </div>
        </div>
      </div>
    </>
  );
}
