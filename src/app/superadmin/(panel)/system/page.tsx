import fs from "node:fs";
import path from "node:path";
import { Activity, Database, HardDrive, Mail, Server, ShieldCheck } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { databasePath, queryAll, queryOne } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatDateTime, formatUptime } from "@/lib/format";

export const metadata = { title: "System Monitoring" };

export default async function SystemPage() {
  await requireSuperAdmin();
  const settings = getSettings();
  const dbMainSize = fs.existsSync(databasePath) ? fs.statSync(databasePath).size : null;
  const walSize = fs.existsSync(`${databasePath}-wal`) ? fs.statSync(`${databasePath}-wal`).size : 0;
  const dbTotalSize = dbMainSize !== null ? dbMainSize + walSize : null;
  const uploadDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.UPLOAD_DIR || "data/uploads");
  let uploadWritable = false;
  let uploadFiles = 0;
  try {
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.accessSync(uploadDir, fs.constants.W_OK);
    uploadWritable = true;
    uploadFiles = fs
      .readdirSync(/*turbopackIgnore: true*/ uploadDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name !== ".gitkeep").length;
  } catch {
    uploadWritable = false;
  }
  const integrityRows = queryAll<{ quick_check: string }>("PRAGMA quick_check");
  const integrity =
    integrityRows.length === 1 && integrityRows[0]?.quick_check === "ok"
      ? "ok"
      : integrityRows.map((row) => row.quick_check).join("; ") || "unknown";
  const secretConfigured = Boolean(process.env.APP_SECRET && process.env.APP_SECRET.length >= 24);
  const migrations = queryAll<{ filename: string; applied_at: string }>("SELECT filename, applied_at FROM schema_migrations ORDER BY filename");
  const outbox = queryOne<{ pending: number; sent: number; failed: number }>(
    `SELECT COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END), 0) AS pending,
            COALESCE(SUM(CASE WHEN status='sent' THEN 1 ELSE 0 END), 0) AS sent,
            COALESCE(SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END), 0) AS failed FROM email_outbox`,
  );
  const counts = {
    users: queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM users")?.count ?? 0,
    products: queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM products")?.count ?? 0,
    orders: queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM orders")?.count ?? 0,
    sessions: queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM sessions WHERE revoked_at IS NULL AND expires_at > datetime('now')")?.count ?? 0,
    audit: queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM audit_logs")?.count ?? 0,
    tickets: queryOne<{ count: number }>("SELECT COUNT(*) AS count FROM support_tickets")?.count ?? 0,
  };
  const memory = process.memoryUsage();
  const checks = [
    { label: "Database integrity", value: integrity, ok: integrity === "ok" },
    { label: "APP_SECRET", value: secretConfigured ? "Configured (≥24 chars)" : "Missing or too short", ok: secretConfigured },
    { label: "Upload storage", value: uploadWritable ? `Writable · ${uploadFiles} files` : "Not writable", ok: uploadWritable },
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
        <div className="page-head-actions"><span className={`badge ${integrity === "ok" ? "success" : "danger"}`}>{integrity === "ok" ? "Database healthy" : "Check required"}</span></div>
      </div>

      <div className="stat-grid">
        <div className="stat-card"><div className="stat-label"><Activity size={12} /> Node process</div><div className="stat-value" style={{ fontSize: 20 }}>{process.version}</div><div className="stat-note">Uptime {formatUptime(process.uptime())}</div></div>
        <div className="stat-card"><div className="stat-label"><Database size={12} /> Database</div><div className="stat-value" style={{ fontSize: 20 }}>{dbTotalSize !== null ? `${(dbTotalSize / 1024).toFixed(1)} KB` : "Missing"}</div><div className="stat-note">{counts.orders} orders · {counts.users} users</div></div>
        <div className="stat-card"><div className="stat-label"><HardDrive size={12} /> Disk storage</div><div className="stat-value" style={{ fontSize: 20 }}>{uploadFiles} files</div><div className="stat-note">{uploadWritable ? "Upload directory writable" : "Upload directory unavailable"}</div></div>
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
              <div className="kv" key={migration.filename}><span>{migration.filename}</span><strong>{formatDateTime(migration.applied_at)}</strong></div>
            ))}
            {migrations.length === 0 && <p className="muted tiny">No migrations recorded.</p>}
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

      <div className="notice warning" style={{ marginTop: 18 }}>
        <Server size={15} />
        <span>Runtime: {process.platform} · {process.arch} · Node {process.version}. Database file: {databasePath}. Keep the database and uploads on persistent storage with restricted filesystem access.</span>
      </div>
    </>
  );
}
