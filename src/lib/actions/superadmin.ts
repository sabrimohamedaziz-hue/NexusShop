"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, queryOne, transaction } from "@/lib/db";
import { getClientMeta, requireSuperAdmin } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { hashToken, randomToken } from "@/lib/tokens";
import { appUrl, devMagicLinksEnabled, queueEmail } from "@/lib/email";
import {
  emailSchema,
  firstError,
  formRawString,
  formString,
  nameSchema,
  parsePositiveInt,
  passwordSchema,
} from "@/lib/validation";
import { recordAudit } from "@/lib/audit";
import { slugify } from "@/lib/format";

function parseRoleIds(formData: FormData): number[] {
  return [...new Set(formData.getAll("roleIds").map(parsePositiveInt).filter((value): value is number => value !== null))];
}

export async function createAdministratorAction(formData: FormData) {
  const actor = await requireSuperAdmin();
  const name = formString(formData, "name");
  const email = formString(formData, "email").toLowerCase();
  const password = formRawString(formData, "password");
  const roleIds = parseRoleIds(formData);
  const nameCheck = nameSchema.safeParse(name);
  const emailCheck = emailSchema.safeParse(email);
  const passwordCheck = passwordSchema.safeParse(password);
  if (!nameCheck.success || !emailCheck.success || !passwordCheck.success) {
    const message =
      (!nameCheck.success && firstError(nameCheck.error)) ||
      (!emailCheck.success && firstError(emailCheck.error)) ||
      (!passwordCheck.success && firstError(passwordCheck.error)) ||
      "Check the administrator details.";
    redirect(`/superadmin/administrators?error=${encodeURIComponent(message)}`);
  }
  if (roleIds.length === 0) redirect("/superadmin/administrators?error=Choose%20at%20least%20one%20role.");
  const validRoles = roleIds.filter((roleId) => queryOne("SELECT id FROM roles WHERE id = ?", [roleId]));
  if (validRoles.length !== roleIds.length) redirect("/superadmin/administrators?error=One%20of%20the%20roles%20is%20invalid.");
  const meta = await getClientMeta();
  let newId = 0;
  let duplicate = false;
  transaction(() => {
    if (queryOne("SELECT id FROM users WHERE email = ?", [email])) {
      duplicate = true;
      return;
    }
    const result = execute(
      "INSERT INTO users (email, password_hash, name, email_verified) VALUES (?, ?, ?, 1)",
      [email, hashPassword(password), name],
    );
    newId = result.lastInsertRowid;
    for (const roleId of validRoles) {
      execute("INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)", [newId, roleId, actor.id]);
    }
    recordAudit({
      actorId: actor.id,
      action: "admin.created",
      entityType: "user",
      entityId: newId,
      metadata: { email, name, roleIds: validRoles },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  if (duplicate) {
    redirect("/superadmin/administrators?error=An%20account%20with%20that%20email%20already%20exists.");
  }
  revalidatePath("/superadmin/administrators");
  redirect("/superadmin/administrators?success=Administrator%20created.");
}

export async function updateAdministratorAction(formData: FormData) {
  const actor = await requireSuperAdmin();
  const userId = parsePositiveInt(formData.get("userId"));
  if (!userId) redirect("/superadmin/administrators?error=Administrator%20not%20found.");
  const name = formString(formData, "name");
  const status = formString(formData, "status");
  const roleIds = parseRoleIds(formData);
  const nameCheck = nameSchema.safeParse(name);
  if (!nameCheck.success) {
    redirect(`/superadmin/administrators?error=${encodeURIComponent(firstError(nameCheck.error))}`);
  }
  if (!["active", "suspended"].includes(status)) {
    redirect("/superadmin/administrators?error=Invalid%20account%20status.");
  }
  if (userId === actor.id && status !== "active") {
    redirect("/superadmin/administrators?error=You%20cannot%20suspend%20your%20own%20account.");
  }
  if (roleIds.length === 0) {
    redirect("/superadmin/administrators?error=Administrators%20need%20at%20least%20one%20role.");
  }
  const validRoleIds = roleIds.filter((roleId) => queryOne("SELECT id FROM roles WHERE id = ?", [roleId]));
  if (validRoleIds.length !== roleIds.length) {
    redirect("/superadmin/administrators?error=One%20of%20the%20roles%20is%20invalid.");
  }
  if (userId === actor.id) {
    const superRole = queryOne<{ id: number }>("SELECT id FROM roles WHERE slug = 'super_admin'");
    if (!superRole || !validRoleIds.includes(superRole.id)) {
      redirect("/superadmin/administrators?error=You%20cannot%20remove%20your%20own%20Super%20Admin%20role.");
    }
  }
  const target = queryOne<{ email: string }>("SELECT email FROM users WHERE id = ?", [userId]);
  if (!target) redirect("/superadmin/administrators?error=Administrator%20not%20found.");
  const meta = await getClientMeta();
  transaction(() => {
    execute("UPDATE users SET name = ?, account_status = ?, updated_at = datetime('now') WHERE id = ?", [name, status, userId]);
    execute("DELETE FROM user_roles WHERE user_id = ?", [userId]);
    for (const roleId of validRoleIds) {
      execute("INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)", [userId, roleId, actor.id]);
    }
    if (status === "suspended") {
      execute("UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL", [userId]);
    }
    recordAudit({
      actorId: actor.id,
      action: "admin.updated",
      entityType: "user",
      entityId: userId,
      metadata: { email: target.email, status, roleIds: validRoleIds },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  revalidatePath("/superadmin/administrators");
  redirect("/superadmin/administrators?success=Administrator%20updated.");
}

export async function resetAdminAccessAction(formData: FormData) {
  const actor = await requireSuperAdmin();
  const userId = parsePositiveInt(formData.get("userId"));
  if (!userId) redirect("/superadmin/administrators?error=Administrator%20not%20found.");
  const target = queryOne<{ email: string; name: string }>(
    `SELECT u.email, u.name FROM users u
     WHERE u.id = ? AND EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id)`,
    [userId],
  );
  if (!target) redirect("/superadmin/administrators?error=Administrator%20not%20found.");
  const meta = await getClientMeta();
  const token = randomToken(32);
  transaction(() => {
    execute("UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL", [userId]);
    execute(
      "UPDATE password_reset_tokens SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL",
      [userId],
    );
    execute(
      "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, datetime('now', '+1 hour'))",
      [userId, hashToken(token)],
    );
    recordAudit({
      actorId: actor.id,
      action: "admin.access_reset",
      entityType: "user",
      entityId: userId,
      metadata: { email: target.email },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  const link = `/reset-password?token=${token}`;
  queueEmail({
    to: target.email,
    subject: "NEXUS SHOP administrator access reset",
    body: `A Super Admin generated a one-time password reset for your account.\n\n${appUrl(link)}\n\nThis link expires in one hour.`,
  });
  revalidatePath("/superadmin/administrators");
  const dev = devMagicLinksEnabled() ? `&devLink=${encodeURIComponent(link)}` : "";
  redirect(`/superadmin/administrators?success=${encodeURIComponent("Access reset link generated.")}${dev}`);
}

export async function createRoleAction(formData: FormData) {
  const actor = await requireSuperAdmin();
  const name = formString(formData, "name").slice(0, 100);
  const slug = slugify(formString(formData, "slug") || name);
  const description = formString(formData, "description").slice(0, 500);
  if (!name || !slug) redirect("/superadmin/roles?error=Role%20name%20is%20required.");
  if (slug === "super_admin" || slug === "super-admin") {
    redirect("/superadmin/roles?error=That%20role%20slug%20is%20reserved.");
  }
  if (queryOne("SELECT id FROM roles WHERE slug = ?", [slug])) {
    redirect("/superadmin/roles?error=That%20role%20slug%20already%20exists.");
  }
  const meta = await getClientMeta();
  const result = execute("INSERT INTO roles (name, slug, description, is_system) VALUES (?, ?, ?, 0)", [name, slug, description]);
  recordAudit({
    actorId: actor.id,
    action: "role.created",
    entityType: "role",
    entityId: result.lastInsertRowid,
    metadata: { name, slug },
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
  revalidatePath("/superadmin/roles");
  redirect("/superadmin/roles?success=Role%20created.");
}

export async function updateRolePermissionsAction(formData: FormData) {
  const actor = await requireSuperAdmin();
  const roleId = parsePositiveInt(formData.get("roleId"));
  if (!roleId) redirect("/superadmin/roles?error=Role%20not%20found.");
  const role = queryOne<{ slug: string; name: string }>("SELECT slug, name FROM roles WHERE id = ?", [roleId]);
  if (!role) redirect("/superadmin/roles?error=Role%20not%20found.");
  if (role.slug === "super_admin") {
    redirect("/superadmin/roles?error=The%20Super%20Admin%20role%20always%20has%20every%20permission.");
  }
  const permissionIds = [
    ...new Set(formData.getAll("permissionIds").map(parsePositiveInt).filter((value): value is number => value !== null)),
  ];
  const validPermissionIds = permissionIds.filter((permissionId) =>
    queryOne("SELECT id FROM permissions WHERE id = ?", [permissionId]),
  );
  if (validPermissionIds.length !== permissionIds.length) {
    redirect("/superadmin/roles?error=One%20of%20the%20permissions%20is%20invalid.");
  }
  const meta = await getClientMeta();
  transaction(() => {
    execute("DELETE FROM role_permissions WHERE role_id = ?", [roleId]);
    for (const permissionId of validPermissionIds) {
      execute("INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)", [roleId, permissionId]);
    }
    recordAudit({
      actorId: actor.id,
      action: "role.permissions.updated",
      entityType: "role",
      entityId: roleId,
      metadata: { role: role.slug, permissionIds: validPermissionIds },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  revalidatePath("/superadmin/roles");
  redirect("/superadmin/roles?success=Role%20permissions%20updated.");
}
