import { Activity, Database, HardDrive, Mail, Server, ShieldCheck } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { getDbLabel, queryAll, queryOne } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatUptime } from "@/lib/format";
import { isStorageConfigured, UPLOAD_BUCKET } from "@/lib/uploads";

export const metadata = { title: "System Monitoring" };

export default async function SystemPage() {
  await requireSuperAdmin();
  const dbLabel = getDbLabel();
  const storageReady = isStorageConfigured();

  let dbHealthy = false;
  let dbSizeBytes: number | null = null;
  let tableCount = 0;
  try {
    const ping = await queryOne<{ ok: number; bytes: number }>(
      "SELECT 1 AS ok, pg_database_size(current_database()) AS bytes",
    );
    dbHealthy = ping?.ok === 1;
    dbSizeBytes = ping?.bytes ?? null;
    const tableRow = await queryOne<{ count: number }>(
      "SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = 'public'",
    );
    tableCount = tableRow?.count ?? 0;
  } catch {
    dbHealthy = false;
  }

  let migrations: { filename: string }[] = [];
  try {
    migrations = await queryAll<{ filename: string }>(
      "SELECT name AS filename FROM supabase_migrations.schema_migrations ORDER BY version",
    );
  } catch {
    migrations = [];
  }

  const [settings, outbox, usersRow, productsRow, ordersRow, sessionsRow, auditRow, ticketsRow] =
    await Promise.all([
      getSettings(),
      queryOne<{ pending: number; sent: number; failed: number }>(
        `SELECT COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END), 0) AS pending,
                COALESCE(SUM(CASE WHEN status='sent' THEN 1 ELSE 0 END), 0) AS sent,
                COALESCE(SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END), 0) AS failed FROM email_outbox`,
      ),
      queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM users"),
      queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM products"),
      queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM orders"),
      queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM sessions WHERE revoked_at IS NULL AND expires_at > NOW()"),
      queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM audit_logs"),
      queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM support_tickets"),
    ]);

  const counts = {
    users: usersRow?.count ?? 0,
    products: productsRow?.count ?? 0,
    orders: ordersRow?.count ?? 0,
    sessions: sessionsRow?.count ?? 0,
    audit: auditRow?.count ?? 0,
    tickets: ticketsRow?.count ?? 0,
  };
  const secretConfigured = Boolean(process.env.APP_SECRET && process.env.APP_SECRET.length >= 24);
  const memory = process.memoryUsage();
  const checks = [
    { label: "Database connection", value: dbHealthy ? "ok" : "unavailable", ok: dbHealthy },
    { label: "APP_SECRET", value: secretConfigured ? "Configured (≥24 chars)" : "Missing or too short", ok: secretConfigured },
    { label: "Object storage", value: storageReady ? `Configured · ${UPLOAD_BUCKET}` : "Not configured (URLs only)", ok: storageReady },
    {
      label: "Email delivery",
      value: (outbox?.failed ?? 0) > 0
        ? `${outbox?.failed} failed · ${outbox?.pending ?? 0} queued`
        : outbox?.pending
          ? `${outbox.pending} messages queued`
          : "No queued email",
      ok: (outbox?.failed ?? 0) === 0,
    },
    { label: "Maintenance mode", value: settings.maintenance_mode === "true" ? "Enabled" : "Disabled", ok: settings.maintenance_mode !== "true" },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">RUNTIME</span>
          <h1>System monitoring</h1>
          <p>Health, storage and database signals. Secret values are never displayed.</p>
        </div>
        <div className="page-head-actions"><span className={`badge ${dbHealthy ? "success" : "danger"}`}>{dbHealthy ? "Database healthy" : "Check required"}</span></div>
      </div>

      <div className="stat-grid">
        <div className="stat-card"><div className="stat-label"><Activity size={12} /> Node process</div><div className="stat-value" style={{ fontSize: 20 }}>{process.version}</div><div className="stat-note">Uptime {formatUptime(process.uptime())}</div></div>
        <div className="stat-card"><div className="stat-label"><Database size={12} /> Database</div><div className="stat-value" style={{ fontSize: 20 }}>{dbSizeBytes !== null ? `${(dbSizeBytes / 1024 / 1024).toFixed(1)} MB` : "Unavailable"}</div><div className="stat-note">{tableCount} public tables · {counts.orders} orders</div></div>
        <div className="stat-card"><div className="stat-label"><HardDrive size={12} /> Object storage</div><div className="stat-value" style={{ fontSize: 20 }}>{storageReady ? "Ready" : "URLs only"}</div><div className="stat-note">Bucket: {UPLOAD_BUCKET}</div></div>
        <div className="stat-card"><div className="stat-label"><Server size={12} /> Memory RSS</div><div className="stat-value" style={{ fontSize: 20 }}>{Math.round(memory.rss / 1024 / 1024)} MB</div><div className="stat-note">Heap {Math.round(memory.heapUsed / 1024 / 1024)} MB</div></div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-head"><h2><ShieldCheck size={15} /> Health checks</h2></div>
          <div className="panel-body kv-list">
            {checks.map((check) => (
              <div className="kv" key={check.label}><span>{check.label}</span><strong><span className={`badge ${check.ok ? "success" : "danger"}`}>{check.value}</span></strong></div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><h2><Database size={15} /> Database record counts</h2></div>
          <div className="panel-body kv-list">
            <div className="kv"><span>Users</span><strong>{counts.users}</strong></div>
            <div className="kv"><span>Products</span><strong>{counts.products}</strong></div>
            <div className="kv"><span>Orders</span><strong>{counts.orders}</strong></div>
            <div className="kv"><span>Active sessions</span><strong>{counts.sessions}</strong></div>
            <div className="kv"><span>Support tickets</span><strong>{counts.tickets}</strong></div>
            <div className="kv"><span>Audit records</span><strong>{counts.audit}</strong></div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><h2>Applied migrations</h2><span className="badge neutral">{migrations.length}</span></div>
          <div className="panel-body kv-list">
            {migrations.map((migration) => (
              <div className="kv" key={migration.filename}><span>{migration.filename}</span><strong>applied</strong></div>
            ))}
            {migrations.length === 0 && <p className="muted tiny">Managed via Supabase migrations.</p>}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><h2><Mail size={15} /> Email outbox</h2></div>
          <div className="panel-body">
            <div className="kv-list">
              <div className="kv"><span>Pending</span><strong>{outbox?.pending ?? 0}</strong></div>
              <div className="kv"><span>Sent</span><strong>{outbox?.sent ?? 0}</strong></div>
              <div className="kv"><span>Failed</span><strong>{outbox?.failed ?? 0}</strong></div>
            </div>
            <div className="notice info" style={{ marginTop: 14 }}>No email provider integration is configured. Messages stay in the outbox and development links are printed by the server until a provider is supplied.</div>
          </div>
        </div>
      </div>

      <div className="notice info" style={{ marginTop: 18 }}>
        <Server size={15} />
        <span>Runtime: {process.platform} · {process.arch} · Node {process.version}. Database: {dbLabel}. Storage bucket: {UPLOAD_BUCKET}.</span>
      </div>
    </>
  );
}
