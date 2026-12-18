"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, queryOne, transaction } from "@/lib/db";
import { getClientMeta, requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { formString, parsePositiveInt } from "@/lib/validation";
import { recordAudit } from "@/lib/audit";

export async function setCustomerStatusAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.customersManage);
  const userId = parsePositiveInt(formData.get("userId"));
  if (!userId) redirect("/admin/customers?error=Customer%20not%20found.");
  const status = formString(formData, "status");
  if (!["active", "suspended"].includes(status)) {
    redirect(`/admin/customers/${userId}?error=Invalid%20account%20status.`);
  }
  if (userId === actor.id) {
    redirect(`/admin/customers/${userId}?error=You%20cannot%20change%20your%20own%20account%20status.`);
  }
  const target = await queryOne<{ email: string; name: string }>("SELECT email, name FROM users WHERE id = ?", [userId]);
  if (!target) redirect("/admin/customers?error=Customer%20not%20found.");
  const staffRole = await queryOne<{ slug: string }>(
    "SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ? LIMIT 1",
    [userId],
  );
  if (staffRole) {
    redirect(`/admin/customers/${userId}?error=This%20account%20is%20staff.%20Use%20Super%20Admin%20administrator%20management.`);
  }
  const meta = await getClientMeta();
  await transaction(async () => {
    await execute("UPDATE users SET account_status = ?, updated_at = NOW() WHERE id = ?", [status, userId]);
    if (status === "suspended") {
      await execute("UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL", [userId]);
    }
    await recordAudit({
      actorId: actor.id,
      action: status === "suspended" ? "customer.suspended" : "customer.reactivated",
      entityType: "user",
      entityId: userId,
      metadata: { email: target.email, name: target.name },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  revalidatePath(`/admin/customers/${userId}`);
  revalidatePath("/admin/customers");
  redirect(`/admin/customers/${userId}?success=${encodeURIComponent(`Account ${status === "suspended" ? "suspended" : "reactivated"}.`)}`);
}
