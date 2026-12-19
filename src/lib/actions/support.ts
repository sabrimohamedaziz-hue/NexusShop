"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, queryOne, transaction } from "@/lib/db";
import { getClientMeta, getCurrentUser } from "@/lib/auth";
import { formString, emailSchema, limitString, parsePositiveInt } from "@/lib/validation";
import { ticketNumber } from "@/lib/format";
import { recordAudit } from "@/lib/audit";
import { notifySupportTicket } from "@/lib/discord";

export async function createSupportTicketAction(formData: FormData) {
  const user = await getCurrentUser();
  const name = limitString(formString(formData, "name"), 120) || user?.name || "";
  const email = (formString(formData, "email") || user?.email || "").toLowerCase();
  const subject = limitString(formString(formData, "subject"), 180);
  const message = limitString(formString(formData, "message"), 5000);
  const orderReference = limitString(formString(formData, "orderReference"), 80);

  if (!name || !emailSchema.safeParse(email).success || !subject || !message) {
    redirect("/contact?error=Fill%20in%20your%20name,%20a%20valid%20email,%20subject%20and%20message.");
  }

  const recentCount =
    (
      await queryOne<{ count: number }>(
        `SELECT COUNT(*) AS count FROM support_tickets
         WHERE LOWER(email) = ? AND created_at >= NOW() - INTERVAL '15 minutes'`,
        [email],
      )
    )?.count ?? 0;
  const clientMeta = await getClientMeta();
  const recentFromIp = clientMeta.ip
    ? (
        await queryOne<{ count: number }>(
          `SELECT COUNT(*) AS count FROM audit_logs
           WHERE action = 'support.ticket.created' AND ip_address = ?
             AND created_at >= NOW() - INTERVAL '15 minutes'`,
          [clientMeta.ip],
        )
      )?.count ?? 0
    : 0;
  if (recentCount >= 5 || recentFromIp >= 10) {
    redirect("/contact?error=You%20have%20opened%20several%20tickets%20recently.%20Please%20wait%20a%20few%20minutes.");
  }

  // Only attach an order when ownership matches the signed-in user or submitted email.
  const order = orderReference
    ? user
      ? await queryOne<{ id: number }>(
          "SELECT id FROM orders WHERE order_number = ? AND (user_id = ? OR LOWER(customer_email) = ?)",
          [orderReference, user.id, email],
        )
      : await queryOne<{ id: number }>(
          "SELECT id FROM orders WHERE order_number = ? AND LOWER(customer_email) = ?",
          [orderReference, email],
        )
    : undefined;
  const meta = await getClientMeta();
  const number = ticketNumber();
  let ticketId = 0;
  await transaction(async () => {
    const ticket = await execute(
      `INSERT INTO support_tickets (ticket_number, user_id, email, name, subject, priority, order_id)
       VALUES (?, ?, ?, ?, ?, 'normal', ?)
       RETURNING id`,
      [number, user?.id ?? null, email, name, subject, order?.id ?? null],
    );
    ticketId = ticket.lastInsertRowid;
    await execute(
      `INSERT INTO support_messages (ticket_id, sender_user_id, sender_name, sender_type, message)
       VALUES (?, ?, ?, 'customer', ?)`,
      [ticketId, user?.id ?? null, name, message],
    );
    if (user) {
      await execute(
        "INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)",
        [user.id, "Support ticket created", `${number}: ${subject}`, `/account/support/${ticketId}`],
      );
    }
    await recordAudit({
      actorId: user?.id ?? null,
      action: "support.ticket.created",
      entityType: "support_ticket",
      entityId: ticketId,
      metadata: { ticketNumber: number, email, subject, linkedOrderId: order?.id ?? null },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });

  await notifySupportTicket({
    ticketId,
    ticketNumber: number,
    subject,
    hasLinkedOrder: Boolean(order?.id),
  });

  revalidatePath("/admin/support");
  revalidatePath("/account/support");
  if (user) {
    redirect(`/account/support/${ticketId}?success=${encodeURIComponent(`Ticket ${number} created.`)}`);
  }
  redirect(`/contact?success=${encodeURIComponent(`Ticket ${number} received. Keep this reference for follow-up.`)}`);
}

export async function customerReplyAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/support");
  const ticketId = parsePositiveInt(formData.get("ticketId"));
  if (!ticketId) redirect("/account/support?error=Ticket%20not%20found.");
  const message = limitString(formString(formData, "message"), 5000);
  if (!message) {
    redirect(`/account/support/${ticketId}?error=Write%20a%20message%20first.`);
  }
  const ticket = await queryOne<{ id: number; status: string; ticket_number: string }>(
    "SELECT id, status, ticket_number FROM support_tickets WHERE id = ? AND user_id = ?",
    [ticketId, user.id],
  );
  if (!ticket) redirect("/account/support?error=Ticket%20not%20found.");
  if (ticket.status === "closed") {
    redirect(`/account/support/${ticketId}?error=This%20ticket%20is%20closed.`);
  }

  const meta = await getClientMeta();
  await transaction(async () => {
    await execute(
      `INSERT INTO support_messages (ticket_id, sender_user_id, sender_name, sender_type, message)
       VALUES (?, ?, ?, 'customer', ?)`,
      [ticketId, user.id, user.name, message],
    );
    await execute(
      "UPDATE support_tickets SET status = CASE WHEN status = 'waiting_customer' THEN 'open' ELSE status END, updated_at = NOW() WHERE id = ?",
      [ticketId],
    );
    await recordAudit({
      actorId: user.id,
      action: "support.ticket.customer_replied",
      entityType: "support_ticket",
      entityId: ticketId,
      metadata: { ticketNumber: ticket.ticket_number },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });

  revalidatePath(`/account/support/${ticketId}`);
  revalidatePath("/admin/support");
  redirect(`/account/support/${ticketId}?success=Reply%20sent.`);
}
