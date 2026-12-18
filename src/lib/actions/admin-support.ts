"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, queryOne, transaction } from "@/lib/db";
import { getClientMeta, requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { formChecked, formString, parsePositiveInt } from "@/lib/validation";
import { recordAudit } from "@/lib/audit";
import { queueEmail } from "@/lib/email";

export async function adminReplyAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.supportManage);
  const ticketId = parsePositiveInt(formData.get("ticketId"));
  if (!ticketId) redirect("/admin/support?error=Ticket%20not%20found.");
  const message = formString(formData, "message").slice(0, 5000);
  const internal = formChecked(formData, "internal") ? 1 : 0;
  if (!message) redirect(`/admin/support/${ticketId}?error=Write%20a%20reply%20first.`);
  const ticket = await queryOne<{ id: number; ticket_number: string; user_id: number | null; email: string; subject: string }>(
    "SELECT id, ticket_number, user_id, email, subject FROM support_tickets WHERE id = ?",
    [ticketId],
  );
  if (!ticket) redirect("/admin/support?error=Ticket%20not%20found.");
  const meta = await getClientMeta();
  await transaction(async () => {
    await execute(
      `INSERT INTO support_messages (ticket_id, sender_user_id, sender_name, sender_type, message, is_internal)
       VALUES (?, ?, ?, 'staff', ?, ?)`,
      [ticketId, actor.id, actor.name, message, internal],
    );
    if (!internal) {
      await execute(
        "UPDATE support_tickets SET status = CASE WHEN status IN ('open','in_progress') THEN 'waiting_customer' ELSE status END, updated_at = NOW() WHERE id = ?",
        [ticketId],
      );
      if (ticket.user_id) {
        await execute(
          "INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)",
          [ticket.user_id, "Support replied", `A staff member replied to ${ticket.ticket_number}: ${ticket.subject}`, `/account/support/${ticketId}`],
        );
      }
    } else {
      await execute("UPDATE support_tickets SET updated_at = NOW() WHERE id = ?", [ticketId]);
    }
    await recordAudit({
      actorId: actor.id,
      action: internal ? "support.internal_note.added" : "support.staff_replied",
      entityType: "support_ticket",
      entityId: ticketId,
      metadata: { ticketNumber: ticket.ticket_number, internal },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  if (!internal && !ticket.user_id && ticket.email) {
    await queueEmail({
      to: ticket.email,
      subject: `[${ticket.ticket_number}] Reply from NEXUS SHOP support`,
      body: `Hello,\n\nA staff member replied to your ticket "${ticket.subject}":\n\n${message}`,
    });
  }
  revalidatePath(`/admin/support/${ticketId}`);
  revalidatePath(`/account/support/${ticketId}`);
  redirect(`/admin/support/${ticketId}?success=${internal ? "Internal%20note%20saved." : "Reply%20saved."}`);
}

export async function updateTicketAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.supportManage);
  const ticketId = parsePositiveInt(formData.get("ticketId"));
  if (!ticketId) redirect("/admin/support?error=Ticket%20not%20found.");
  const status = formString(formData, "status");
  const priority = formString(formData, "priority");
  const assignedToRaw = formString(formData, "assignedTo");
  let assignedTo: number | null = null;
  if (assignedToRaw) {
    assignedTo = parsePositiveInt(assignedToRaw);
    if (!assignedTo) {
      redirect(`/admin/support/${ticketId}?error=Invalid%20assignee.`);
    }
    const staffMember = await queryOne<{ id: number }>(
      `SELECT u.id FROM users u
       WHERE u.id = ? AND u.account_status = 'active'
         AND EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id)`,
      [assignedTo],
    );
    if (!staffMember) {
      redirect(`/admin/support/${ticketId}?error=Selected%20assignee%20is%20not%20an%20active%20staff%20member.`);
    }
  }
  if (!["open", "in_progress", "waiting_customer", "resolved", "closed"].includes(status)) {
    redirect(`/admin/support/${ticketId}?error=Invalid%20ticket%20status.`);
  }
  if (!["low", "normal", "high", "urgent"].includes(priority)) {
    redirect(`/admin/support/${ticketId}?error=Invalid%20priority.`);
  }
  const ticket = await queryOne<{ ticket_number: string; user_id: number | null }>(
    "SELECT ticket_number, user_id FROM support_tickets WHERE id = ?",
    [ticketId],
  );
  if (!ticket) redirect("/admin/support?error=Ticket%20not%20found.");
  const meta = await getClientMeta();
  await transaction(async () => {
    await execute("UPDATE support_tickets SET status = ?, priority = ?, assigned_to = ?, updated_at = NOW() WHERE id = ?", [status, priority, assignedTo, ticketId]);
    if (ticket.user_id && ["resolved", "closed"].includes(status)) {
      await execute(
        "INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)",
        [ticket.user_id, "Support ticket updated", `${ticket.ticket_number} is now ${status.replaceAll("_", " ")}.`, `/account/support/${ticketId}`],
      );
    }
    await recordAudit({
      actorId: actor.id,
      action: "support.ticket.updated",
      entityType: "support_ticket",
      entityId: ticketId,
      metadata: { ticketNumber: ticket.ticket_number, status, priority, assignedTo },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  revalidatePath(`/admin/support/${ticketId}`);
  redirect(`/admin/support/${ticketId}?success=Ticket%20updated.`);
}
