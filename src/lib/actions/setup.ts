"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { execute, queryOne, transaction } from "@/lib/db";
import { getClientMeta } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import {
  emailSchema,
  firstError,
  formRawString,
  formString,
  nameSchema,
  passwordSchema,
} from "@/lib/validation";
import { recordAudit } from "@/lib/audit";

function tokenMatches(submitted: string, expected: string): boolean {
  const a = createHash("sha256").update(submitted).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function setupSuperAdminAction(formData: FormData) {
  const meta = await getClientMeta();
  const recentFailures =
    (
      await queryOne<{ count: number }>(
        `SELECT COUNT(*) AS count FROM login_attempts
         WHERE email = '__setup__' AND success = 0
           AND created_at >= NOW() - INTERVAL '15 minutes'`,
      )
    )?.count ?? 0;
  if (recentFailures >= 5) {
    redirect("/setup?error=Too%20many%20invalid%20setup%20attempts.%20Try%20again%20in%2015%20minutes.");
  }

  const expected = process.env.SETUP_TOKEN;
  if (!expected || expected.length < 16) {
    redirect("/setup?error=Initial%20setup%20is%20not%20available.%20Check%20server%20configuration.");
  }
  const submitted = formRawString(formData, "setupToken").trim();
  if (!tokenMatches(submitted, expected)) {
    await execute(
      "INSERT INTO login_attempts (email, ip_address, success, user_agent) VALUES ('__setup__', ?, 0, ?)",
      [meta.ip, meta.userAgent],
    );
    await recordAudit({
      action: "admin.bootstrap.failed",
      entityType: "setup",
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    redirect("/setup?error=Invalid%20setup%20token.");
  }
  const name = formString(formData, "name");
  const email = formString(formData, "email").toLowerCase();
  const password = formRawString(formData, "password");
  const confirm = formRawString(formData, "confirmPassword");
  const nameCheck = nameSchema.safeParse(name);
  const emailCheck = emailSchema.safeParse(email);
  const passwordCheck = passwordSchema.safeParse(password);
  if (!nameCheck.success || !emailCheck.success || !passwordCheck.success) {
    const message =
      (!nameCheck.success && firstError(nameCheck.error)) ||
      (!emailCheck.success && firstError(emailCheck.error)) ||
      (!passwordCheck.success && firstError(passwordCheck.error)) ||
      "Check the form.";
    redirect(`/setup?error=${encodeURIComponent(message)}`);
  }
  if (confirm && password !== confirm) {
    redirect("/setup?error=Passwords%20do%20not%20match.");
  }

  const outcome = await transaction(async () => {
    const existing = await queryOne<{ count: number }>(
      "SELECT COUNT(*) AS count FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.slug = 'super_admin'",
    );
    if ((existing?.count ?? 0) > 0) return "already_done" as const;
    if (await queryOne("SELECT id FROM users WHERE LOWER(email) = ?", [email])) return "email_exists" as const;
    const role = await queryOne<{ id: number }>("SELECT id FROM roles WHERE slug = 'super_admin'");
    if (!role) return "missing_role" as const;

    const user = await execute(
      "INSERT INTO users (email, password_hash, name, email_verified) VALUES (?, ?, ?, 1) RETURNING id",
      [email, hashPassword(password), name],
    );
    await execute("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)", [user.lastInsertRowid, role.id]);
    await execute(
      "INSERT INTO login_attempts (email, ip_address, success, user_agent) VALUES ('__setup__', ?, 1, ?)",
      [meta.ip, meta.userAgent],
    );
    await recordAudit({
      actorId: user.lastInsertRowid,
      action: "admin.bootstrap.created",
      entityType: "user",
      entityId: user.lastInsertRowid,
      metadata: { email, source: "setup_page" },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return "ok" as const;
  });

  if (outcome === "already_done") redirect("/setup?error=Setup%20has%20already%20been%20completed.");
  if (outcome === "email_exists") redirect("/setup?error=An%20account%20with%20that%20email%20already%20exists.");
  if (outcome === "missing_role") redirect("/setup?error=The%20Super%20Admin%20role%20is%20missing.%20Run%20database%20setup.");
  redirect("/superadmin/login?success=Super%20Admin%20created.%20Sign%20in%20to%20continue.");
}
