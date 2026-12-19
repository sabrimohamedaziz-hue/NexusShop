"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, queryAll, queryOne, transaction } from "@/lib/db";
import {
  createSession,
  destroySession,
  getClientMeta,
  getCurrentSessionTokenHash,
  getCurrentUser,
} from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { SUPER_ADMIN_ROLE } from "@/lib/permissions";
import { hashToken, randomToken } from "@/lib/tokens";
import { mergeGuestCart } from "@/lib/cart";
import { recordAudit } from "@/lib/audit";
import { appUrl, devMagicLinksEnabled, queueEmail } from "@/lib/email";
import { getSetting } from "@/lib/settings";
import {
  appendQueryParam,
  emailSchema,
  firstError,
  formChecked,
  formRawString,
  formString,
  nameSchema,
  passwordSchema,
  safeRedirectPath,
} from "@/lib/validation";

// Precomputed dummy hash to equalize scrypt work when an email does not exist.
const DUMMY_PASSWORD_HASH = hashPassword("nexus-timing-equalizer-never-matches-000");

function loginError(message: string, next: string, portal = ""): never {
  const path =
    portal === "admin"
      ? "/admin/login"
      : portal === "superadmin"
        ? "/superadmin/login"
        : "/login";
  return redirect(
    `${path}?error=${encodeURIComponent(message)}&next=${encodeURIComponent(next)}`,
  );
}

export async function loginAction(formData: FormData) {
  const email = formString(formData, "email").toLowerCase();
  const password = formRawString(formData, "password");
  const portal = formString(formData, "portal");
  const fallback =
    portal === "admin"
      ? "/admin"
      : portal === "superadmin"
        ? "/superadmin"
        : "/account";
  const next = safeRedirectPath(formString(formData, "next"), fallback);
  const emailResult = emailSchema.safeParse(email);
  if (!emailResult.success || !password) {
    loginError("Enter your email and password.", next, portal);
  }

  const meta = await getClientMeta();
  const rawThreshold = Number(await getSetting("lockout_threshold", "8"));
  const threshold = Number.isFinite(rawThreshold) ? Math.max(3, Math.trunc(rawThreshold)) : 8;
  const rawMinutes = Number(await getSetting("lockout_minutes", "15"));
  const minutes = Number.isFinite(rawMinutes) ? Math.max(1, Math.trunc(rawMinutes)) : 15;
  const emailFailures = await queryOne<{ count: number }>(
    `SELECT COUNT(*) AS count FROM login_attempts
     WHERE success = 0
       AND created_at >= NOW() - (?)::interval
       AND LOWER(email) = ?
       AND id > COALESCE((SELECT MAX(id) FROM login_attempts WHERE LOWER(email) = ? AND success = 1), 0)`,
    [`${minutes} minutes`, email, email],
  );
  const ipFailures = meta.ip
    ? await queryOne<{ count: number }>(
        `SELECT COUNT(*) AS count FROM login_attempts
         WHERE success = 0
           AND created_at >= NOW() - (?)::interval
           AND ip_address = ?`,
        [`${minutes} minutes`, meta.ip],
      )
    : undefined;
  if (
    (emailFailures?.count ?? 0) >= threshold ||
    (ipFailures?.count ?? 0) >= threshold * 3
  ) {
    loginError(
      `Too many failed attempts. Try again in ${minutes} minutes.`,
      next,
      portal,
    );
  }

  const user = await queryOne<{
    id: number;
    password_hash: string;
    account_status: string;
    email_verified: number;
  }>(
    "SELECT id, password_hash, account_status, email_verified FROM users WHERE LOWER(email) = ?",
    [email],
  );

  // Always run scrypt to avoid timing differences between existing and missing accounts.
  const valid = verifyPassword(password, user?.password_hash ?? DUMMY_PASSWORD_HASH) && Boolean(user);

  if (!valid || !user) {
    await execute(
      "INSERT INTO login_attempts (email, ip_address, success, user_agent) VALUES (?, ?, 0, ?)",
      [email, meta.ip, meta.userAgent],
    );
    await recordAudit({
      actorId: user?.id ?? null,
      action: "auth.login.failed",
      entityType: "user",
      entityId: user?.id ?? null,
      metadata: { email, portal: portal || "customer" },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    loginError("Email or password is incorrect.", next, portal);
  }
  if (user.account_status !== "active") {
    await execute(
      "INSERT INTO login_attempts (email, ip_address, success, user_agent) VALUES (?, ?, 0, ?)",
      [email, meta.ip, meta.userAgent],
    );
    loginError("This account is suspended. Contact support.", next, portal);
  }
  if (
    (await getSetting("email_verification_required", "false")) === "true" &&
    !user.email_verified
  ) {
    await execute(
      "INSERT INTO login_attempts (email, ip_address, success, user_agent) VALUES (?, ?, 0, ?)",
      [email, meta.ip, meta.userAgent],
    );
    loginError("Verify your email address before signing in.", next, portal);
  }
  if (portal === "admin" || portal === "superadmin") {
    const roles = (
      await queryAll<{ slug: string }>(
        `SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?`,
        [user.id],
      )
    ).map((row) => row.slug);
    if (portal === "admin" && roles.length === 0) {
      await execute(
        "INSERT INTO login_attempts (email, ip_address, success, user_agent) VALUES (?, ?, 0, ?)",
        [email, meta.ip, meta.userAgent],
      );
      await recordAudit({
        actorId: user.id,
        action: "auth.login.denied",
        entityType: "user",
        entityId: user.id,
        metadata: { email, portal },
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
      loginError("This account does not have staff access.", next, portal);
    }
    if (portal === "superadmin" && !roles.includes(SUPER_ADMIN_ROLE)) {
      await execute(
        "INSERT INTO login_attempts (email, ip_address, success, user_agent) VALUES (?, ?, 0, ?)",
        [email, meta.ip, meta.userAgent],
      );
      await recordAudit({
        actorId: user.id,
        action: "auth.login.denied",
        entityType: "user",
        entityId: user.id,
        metadata: { email, portal },
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
      loginError("Only Super Admin accounts can sign in here.", next, portal);
    }
  }

  await execute(
    "INSERT INTO login_attempts (email, ip_address, success, user_agent) VALUES (?, ?, 1, ?)",
    [email, meta.ip, meta.userAgent],
  );
  await createSession(user.id);
  await mergeGuestCart(user.id);
  await recordAudit({
    actorId: user.id,
    action: "auth.login.success",
    entityType: "user",
    entityId: user.id,
    metadata: { portal: portal || "customer" },
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
  revalidatePath("/");
  redirect(next);
}

export async function registerAction(formData: FormData) {
  const name = formString(formData, "name");
  const email = formString(formData, "email").toLowerCase();
  const password = formRawString(formData, "password");
  const confirm = formRawString(formData, "confirmPassword");
  const acceptedTerms = formChecked(formData, "terms");
  const next = safeRedirectPath(formString(formData, "next"), "/account");

  const nameResult = nameSchema.safeParse(name);
  const emailResult = emailSchema.safeParse(email);
  const passwordResult = passwordSchema.safeParse(password);
  if (!nameResult.success || !emailResult.success || !passwordResult.success) {
    const message =
      (!nameResult.success && firstError(nameResult.error)) ||
      (!emailResult.success && firstError(emailResult.error)) ||
      (!passwordResult.success && firstError(passwordResult.error)) ||
      "Check your details.";
    redirect(`/register?error=${encodeURIComponent(message)}&next=${encodeURIComponent(next)}`);
  }
  if (password !== confirm) {
    redirect(`/register?error=${encodeURIComponent("Passwords do not match.")}&next=${encodeURIComponent(next)}`);
  }
  if (!acceptedTerms) {
    redirect(`/register?error=${encodeURIComponent("Accept the terms to create an account.")}&next=${encodeURIComponent(next)}`);
  }

  const meta = await getClientMeta();
  if (meta.ip) {
    // Throttle bulk account creation from a single address.
    const recentSignups =
      (
        await queryOne<{ count: number }>(
          `SELECT COUNT(*) AS count FROM audit_logs
           WHERE action = 'auth.register' AND ip_address = ?
             AND created_at >= NOW() - INTERVAL '1 hour'`,
          [meta.ip],
        )
      )?.count ?? 0;
    if (recentSignups >= 5) {
      redirect(`/register?error=${encodeURIComponent("Too many accounts were created from this network. Try again later.")}&next=${encodeURIComponent(next)}`);
    }
  }
  const verificationToken = randomToken(32);
  let userId = 0;
  let duplicateEmail = false;
  try {
    await transaction(async () => {
      if (await queryOne("SELECT id FROM users WHERE LOWER(email) = ?", [email])) {
        duplicateEmail = true;
        return;
      }
      const result = await execute(
        "INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?) RETURNING id",
        [email, hashPassword(password), name],
      );
      userId = result.lastInsertRowid;
      await execute(
        "INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL '24 hours')",
        [userId, hashToken(verificationToken)],
      );
      await recordAudit({
        actorId: userId,
        action: "auth.register",
        entityType: "user",
        entityId: userId,
        metadata: { email },
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
    });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "23505" || String(error).includes("unique")) {
      duplicateEmail = true;
    } else {
      throw error;
    }
  }
  if (duplicateEmail || !userId) {
    redirect(`/register?error=${encodeURIComponent("An account with that email already exists.")}&next=${encodeURIComponent(next)}`);
  }

  const verifyLink = appUrl(`/verify-email?token=${verificationToken}`);
  await queueEmail({
    to: email,
    subject: "Verify your NEXUS SHOP account",
    body: `Welcome to NEXUS SHOP, ${name}.\n\nVerify your email address:\n${verifyLink}\n\nThis link expires in 24 hours.`,
  });

  await createSession(userId);
  await mergeGuestCart(userId);
  revalidatePath("/");
  redirect(appendQueryParam(next, "welcome", "1"));
}

export async function logoutAction() {
  await destroySession();
  revalidatePath("/");
  redirect("/");
}

export async function forgotPasswordAction(formData: FormData) {
  const email = formString(formData, "email").toLowerCase();
  if (!emailSchema.safeParse(email).success) {
    redirect("/forgot-password?error=Enter%20a%20valid%20email%20address.");
  }
  const user = await queryOne<{ id: number; name: string }>(
    "SELECT id, name FROM users WHERE LOWER(email) = ?",
    [email],
  );
  let resetPath: string | null = null;
  if (user) {
    const recentCount =
      (
        await queryOne<{ count: number }>(
          `SELECT COUNT(*) AS count FROM password_reset_tokens
           WHERE user_id = ? AND created_at >= NOW() - INTERVAL '1 hour'`,
          [user.id],
        )
      )?.count ?? 0;
    if (recentCount < 5) {
      const token = randomToken(32);
      await transaction(async () => {
        await execute(
          "UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL",
          [user.id],
        );
        await execute(
          "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL '1 hour')",
          [user.id, hashToken(token)],
        );
      });
      resetPath = `/reset-password?token=${token}`;
      await queueEmail({
        to: email,
        subject: "Reset your NEXUS SHOP password",
        body: `Hello ${user.name},\n\nReset your password here:\n${appUrl(resetPath)}\n\nThis link expires in one hour. If you did not request this, ignore this email.`,
      });
    }
  }

  const devLink =
    resetPath && devMagicLinksEnabled()
      ? `&devLink=${encodeURIComponent(resetPath)}`
      : "";
  redirect(`/forgot-password?sent=1${devLink}`);
}

export async function resetPasswordAction(formData: FormData) {
  const token = formString(formData, "token");
  const password = formRawString(formData, "password");
  const confirm = formRawString(formData, "confirmPassword");
  const passwordResult = passwordSchema.safeParse(password);
  if (!token) redirect("/reset-password?error=Missing%20reset%20token.");
  if (!passwordResult.success) {
    redirect(
      `/reset-password?token=${encodeURIComponent(token)}&error=${encodeURIComponent(firstError(passwordResult.error))}`,
    );
  }
  if (password !== confirm) {
    redirect(
      `/reset-password?token=${encodeURIComponent(token)}&error=Passwords%20do%20not%20match.`,
    );
  }
  const meta = await getClientMeta();
  const updated = await transaction(async () => {
    const row = await queryOne<{ id: number; user_id: number }>(
      `SELECT id, user_id FROM password_reset_tokens
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()`,
      [hashToken(token)],
    );
    if (!row) return false;
    const consumed = await execute(
      "UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ? AND used_at IS NULL",
      [row.id],
    );
    if (consumed.changes !== 1) return false;
    await execute("UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?", [
      hashPassword(password),
      row.user_id,
    ]);
    await execute(
      "UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL",
      [row.user_id],
    );
    await recordAudit({
      actorId: row.user_id,
      action: "auth.password.reset",
      entityType: "user",
      entityId: row.user_id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return true;
  });
  if (!updated) {
    redirect("/reset-password?error=That%20reset%20link%20is%20invalid%20or%20expired.");
  }
  redirect("/login?success=Password%20updated.%20Sign%20in%20again.");
}

export async function verifyEmailAction(formData: FormData) {
  const token = formString(formData, "token");
  if (!token) redirect("/verify-email?error=Missing%20verification%20token.");
  const meta = await getClientMeta();
  const verified = await transaction(async () => {
    const row = await queryOne<{ id: number; user_id: number }>(
      `SELECT id, user_id FROM email_verification_tokens
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()`,
      [hashToken(token)],
    );
    if (!row) return false;
    const consumed = await execute(
      "UPDATE email_verification_tokens SET used_at = NOW() WHERE id = ? AND used_at IS NULL",
      [row.id],
    );
    if (consumed.changes !== 1) return false;
    await execute("UPDATE users SET email_verified = 1, updated_at = NOW() WHERE id = ?", [
      row.user_id,
    ]);
    await recordAudit({
      actorId: row.user_id,
      action: "auth.email.verified",
      entityType: "user",
      entityId: row.user_id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return true;
  });
  if (!verified) {
    redirect("/verify-email?error=That%20verification%20link%20is%20invalid%20or%20expired.");
  }
  redirect("/account?success=Email%20verified.");
}

export async function resendVerificationAction() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.email_verified) redirect("/account?success=Your%20email%20is%20already%20verified.");
  const recentCount =
    (
      await queryOne<{ count: number }>(
        `SELECT COUNT(*) AS count FROM email_verification_tokens
         WHERE user_id = ? AND created_at >= NOW() - INTERVAL '1 hour'`,
        [user.id],
      )
    )?.count ?? 0;
  if (recentCount >= 5) {
    redirect("/account?error=Too%20many%20verification%20requests.%20Try%20again%20later.");
  }
  const token = randomToken(32);
  await transaction(async () => {
    await execute(
      "UPDATE email_verification_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL",
      [user.id],
    );
    await execute(
      "INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL '24 hours')",
      [user.id, hashToken(token)],
    );
  });
  await queueEmail({
    to: user.email,
    subject: "Verify your NEXUS SHOP account",
    body: `Verify your email address:\n${appUrl(`/verify-email?token=${token}`)}`,
  });
  redirect("/account?success=Verification%20email%20queued.");
}

export async function updateProfileAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/profile");
  const name = formString(formData, "name");
  const nameResult = nameSchema.safeParse(name);
  if (!nameResult.success) {
    redirect(`/account/profile?error=${encodeURIComponent(firstError(nameResult.error))}`);
  }
  const meta = await getClientMeta();
  await execute("UPDATE users SET name = ?, updated_at = NOW() WHERE id = ?", [
    name,
    user.id,
  ]);
  await recordAudit({
    actorId: user.id,
    action: "account.profile.updated",
    entityType: "user",
    entityId: user.id,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
  revalidatePath("/account");
  redirect("/account/profile?success=Profile%20updated.");
}

export async function changePasswordAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/password");
  const current = formRawString(formData, "currentPassword");
  const password = formRawString(formData, "password");
  const confirm = formRawString(formData, "confirmPassword");
  const result = passwordSchema.safeParse(password);
  if (!result.success) {
    redirect(`/account/password?error=${encodeURIComponent(firstError(result.error))}`);
  }
  if (password !== confirm) {
    redirect("/account/password?error=Passwords%20do%20not%20match.");
  }
  const stored = await queryOne<{ password_hash: string }>(
    "SELECT password_hash FROM users WHERE id = ?",
    [user.id],
  );
  if (!stored || !verifyPassword(current, stored.password_hash)) {
    redirect("/account/password?error=Your%20current%20password%20is%20incorrect.");
  }
  const currentTokenHash = await getCurrentSessionTokenHash();
  const meta = await getClientMeta();
  await transaction(async () => {
    await execute("UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?", [
      hashPassword(password),
      user.id,
    ]);
    if (currentTokenHash) {
      await execute(
        "UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL AND token_hash != ?",
        [user.id, currentTokenHash],
      );
    } else {
      await execute(
        "UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL",
        [user.id],
      );
    }
    await recordAudit({
      actorId: user.id,
      action: "account.password.changed",
      entityType: "user",
      entityId: user.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  redirect("/account/password?success=Password%20changed.%20Other%20active%20sessions%20were%20signed%20out.");
}
