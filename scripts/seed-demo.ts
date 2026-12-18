import "dotenv/config";
import { execute, getDb, queryOne, transaction } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";
import { recordAudit } from "../src/lib/audit";
import { firstError, passwordSchema } from "../src/lib/validation";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed demo data in production.");
  process.exit(1);
}

const password = process.env.DEMO_PASSWORD ?? "";
const passwordCheck = passwordSchema.safeParse(password);
if (!passwordCheck.success) {
  console.error(`Set DEMO_PASSWORD before running this development-only seed: ${firstError(passwordCheck.error)}`);
  process.exit(1);
}
const demoPassword: string = password;

getDb();

function ensureUser(name: string, email: string): number {
  const existing = queryOne<{ id: number }>("SELECT id FROM users WHERE email = ?", [email]);
  if (existing) return existing.id;
  return execute(
    "INSERT INTO users (name, email, password_hash, email_verified) VALUES (?, ?, ?, 1)",
    [name, email, hashPassword(demoPassword)],
  ).lastInsertRowid;
}

transaction(() => {
  const customerId = ensureUser("Demo Customer", "demo@nexusshop.test");
  const adminId = ensureUser("Demo Store Admin", "demo-admin@nexusshop.test");
  const storeRole = queryOne<{ id: number }>("SELECT id FROM roles WHERE slug = 'store_admin'");
  if (storeRole) {
    execute("INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)", [adminId, storeRole.id]);
  }
  execute(
    `INSERT OR IGNORE INTO coupons
      (code, description, discount_type, discount_value, min_order_minor, usage_limit, per_user_limit, is_active)
     VALUES ('NEXUS10', 'Development demo coupon: 10% off.', 'percent', 10, 10000, 100, 1, 1)`,
  );
  recordAudit({
    actorId: null,
    action: "demo.seeded",
    entityType: "system",
    metadata: { customerId, adminId, environment: "development" },
    ip: "cli",
  });
});

console.log("Development demo data ready:");
console.log("  Customer: demo@nexusshop.test");
console.log("  Store Admin: demo-admin@nexusshop.test");
console.log("  Coupon: NEXUS10 (10% off, minimum 10 DT)");
console.log("Passwords use DEMO_PASSWORD from the environment. Never run this in production.");
