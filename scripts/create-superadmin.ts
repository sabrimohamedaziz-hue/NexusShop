import "dotenv/config";
import { execute, getDb, queryOne, transaction } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";
import { emailSchema, nameSchema, passwordSchema } from "../src/lib/validation";
import { recordAudit } from "../src/lib/audit";

getDb();

const email = (process.env.SUPERADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.SUPERADMIN_PASSWORD || "";
const name = (process.env.SUPERADMIN_NAME || "Super Admin").trim();

if (!email || !password) {
  console.error(`
Provision a Super Admin without any built-in default password:

  SUPERADMIN_EMAIL=you@example.com \\
  SUPERADMIN_PASSWORD='a-long-unique-password' \\
  SUPERADMIN_NAME='Your Name' \\
  npm run create-superadmin

On PowerShell:
  $env:SUPERADMIN_EMAIL="you@example.com"
  $env:SUPERADMIN_PASSWORD="a-long-unique-password"
  npm run create-superadmin
`);
  process.exit(1);
}

const emailCheck = emailSchema.safeParse(email);
const passwordCheck = passwordSchema.safeParse(password);
const nameCheck = nameSchema.safeParse(name);
if (!emailCheck.success || !passwordCheck.success || !nameCheck.success) {
  console.error(
    (!emailCheck.success && emailCheck.error.issues[0]?.message) ||
      (!passwordCheck.success && passwordCheck.error.issues[0]?.message) ||
      (!nameCheck.success && nameCheck.error.issues[0]?.message),
  );
  process.exit(1);
}

const existing = queryOne<{ id: number; email: string }>(
  "SELECT id, email FROM users WHERE email = ?",
  [email],
);
if (existing) {
  const role = queryOne<{ slug: string }>(
    `SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = ? AND r.slug = 'super_admin'`,
    [existing.id],
  );
  if (role) {
    console.error(`${email} is already a Super Admin.`);
  } else {
    console.error(
      `${email} already belongs to another account. Use the Super Admin panel to assign roles, or choose a different email.`,
    );
  }
  process.exit(1);
}

const superRole = queryOne<{ id: number }>("SELECT id FROM roles WHERE slug = 'super_admin'");
if (!superRole) {
  throw new Error("Roles are not seeded. Run npm run db:init first.");
}

transaction(() => {
  const result = execute(
    "INSERT INTO users (email, password_hash, name, email_verified) VALUES (?, ?, ?, 1)",
    [email, hashPassword(password), name],
  );
  execute("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)", [
    result.lastInsertRowid,
    superRole.id,
  ]);
  recordAudit({
    actorId: null,
    action: "admin.bootstrap.created",
    entityType: "user",
    entityId: result.lastInsertRowid,
    metadata: { email, source: "cli" },
    ip: "cli",
  });
});

console.log(`Super Admin provisioned: ${email}`);
console.log("You can now sign in at /superadmin/login and at /admin/login.");
