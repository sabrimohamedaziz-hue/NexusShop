"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { parsePositiveInt } from "@/lib/validation";

export async function markNotificationsReadAction() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await execute("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0", [user.id]);
  revalidatePath("/account");
  revalidatePath("/account/notifications");
  redirect("/account/notifications");
}

export async function markNotificationReadAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const id = parsePositiveInt(formData.get("notificationId"));
  if (id) {
    await execute("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?", [id, user.id]);
  }
  revalidatePath("/account");
  revalidatePath("/account/notifications");
  redirect("/account/notifications");
}
