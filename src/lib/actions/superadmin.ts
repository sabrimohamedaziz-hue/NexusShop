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
  const validRoles: number[] = [];
  for (const roleId of roleIds) {
    if (await queryOne("SELECT id FROM roles WHERE id = ?", [roleId])) {
      validRoles.push(roleId);
    }
  }
  if (validRoles.length !== roleIds.length) redirect("/superadmin/administrators?error=One%20of%20the%20roles%20is%20invalid.");
  const meta = await getClientMeta();
  let newId = 0;
  let duplicate = false;
  await transaction(async () => {
    if (await queryOne("SELECT id FROM users WHERE LOWER(email) = ?", [email])) {
      duplicate = true;
      return;
    }
    const result = await execute(
      "INSERT INTO users (email, password_hash, name, email_verified) VALUES (?, ?, ?, 1) RETURNING id",
      [email, hashPassword(password), name],
    );
    newId = result.lastInsertRowid;
    for (const roleId of validRoles) {
      await execute("INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)", [newId, roleId, actor.id]);
    }
    await recordAudit({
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
  const validRoleIds: number[] = [];
  for (const roleId of roleIds) {
    if (await queryOne("SELECT id FROM roles WHERE id = ?", [roleId])) {
      validRoleIds.push(roleId);
    }
  }
  if (validRoleIds.length !== roleIds.length) {
    redirect("/superadmin/administrators?error=One%20of%20the%20roles%20is%20invalid.");
  }
  if (userId === actor.id) {
    const superRole = await queryOne<{ id: number }>("SELECT id FROM roles WHERE slug = 'super_admin'");
    if (!superRole || !validRoleIds.includes(superRole.id)) {
      redirect("/superadmin/administrators?error=You%20cannot%20remove%20your%20own%20Super%20Admin%20role.");
    }
  }
  const target = await queryOne<{ email: string }>("SELECT email FROM users WHERE id = ?", [userId]);
  if (!target) redirect("/superadmin/administrators?error=Administrator%20not%20found.");
  const meta = await getClientMeta();
  await transaction(async () => {
    await execute("UPDATE users SET name = ?, account_status = ?, updated_at = NOW() WHERE id = ?", [name, status, userId]);
    await execute("DELETE FROM user_roles WHERE user_id = ?", [userId]);
    for (const roleId of validRoleIds) {
      await execute("INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)", [userId, roleId, actor.id]);
    }
    if (status === "suspended") {
      await execute("UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL", [userId]);
    }
    await recordAudit({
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
  const target = await queryOne<{ email: string; name: string }>(
    `SELECT u.email, u.name FROM users u
     WHERE u.id = ? AND EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id)`,
    [userId],
  );
  if (!target) redirect("/superadmin/administrators?error=Administrator%20not%20found.");
  const meta = await getClientMeta();
  const token = randomToken(32);
  await transaction(async () => {
    await execute("UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL", [userId]);
    await execute(
      "UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL",
      [userId],
    );
    await execute(
      "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL '1 hour')",
      [userId, hashToken(token)],
    );
    await recordAudit({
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
  await queueEmail({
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
  if (await queryOne("SELECT id FROM roles WHERE slug = ?", [slug])) {
    redirect("/superadmin/roles?error=That%20role%20slug%20already%20exists.");
  }
  const meta = await getClientMeta();
  const result = await execute("INSERT INTO roles (name, slug, description, is_system) VALUES (?, ?, ?, 0) RETURNING id", [name, slug, description]);
  await recordAudit({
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
  const role = await queryOne<{ slug: string; name: string }>("SELECT slug, name FROM roles WHERE id = ?", [roleId]);
  if (!role) redirect("/superadmin/roles?error=Role%20not%20found.");
  if (role.slug === "super_admin") {
    redirect("/superadmin/roles?error=The%20Super%20Admin%20role%20always%20has%20every%20permission.");
  }
  const permissionIds = [
    ...new Set(formData.getAll("permissionIds").map(parsePositiveInt).filter((value): value is number => value !== null)),
  ];
  const validPermissionIds: number[] = [];
  for (const permissionId of permissionIds) {
    if (await queryOne("SELECT id FROM permissions WHERE id = ?", [permissionId])) {
      validPermissionIds.push(permissionId);
    }
  }
  if (validPermissionIds.length !== permissionIds.length) {
    redirect("/superadmin/roles?error=One%20of%20the%20permissions%20is%20invalid.");
  }
  const meta = await getClientMeta();
  await transaction(async () => {
    await execute("DELETE FROM role_permissions WHERE role_id = ?", [roleId]);
    for (const permissionId of validPermissionIds) {
      await execute("INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)", [roleId, permissionId]);
    }
    await recordAudit({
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
