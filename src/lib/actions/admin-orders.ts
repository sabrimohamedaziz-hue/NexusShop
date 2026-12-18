"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, queryAll, queryOne, transaction } from "@/lib/db";
import { getClientMeta, requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { formString, formRawString, parsePositiveInt } from "@/lib/validation";
import { encryptSensitive } from "@/lib/password";
import { recordAudit } from "@/lib/audit";
import { addOrderEvent } from "@/lib/orders";

function orderBack(orderId: number, message: string): never {
  redirect(`/admin/orders/${orderId}?success=${encodeURIComponent(message)}`);
}

function orderErr(orderId: number, message: string): never {
  redirect(`/admin/orders/${orderId}?error=${encodeURIComponent(message)}`);
}

export async function approvePaymentAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.paymentsVerify);
  const orderId = parsePositiveInt(formData.get("orderId"));
  if (!orderId) redirect("/admin/orders?error=Order%20not%20found.");
  const meta = await getClientMeta();

  let autoDelivered = 0;
  let autoShortage = 0;
  const outcome = await transaction(async (): Promise<{ ok: true } | { ok: false; redirectTo: string }> => {
    const order = await queryOne<{
      id: number;
      order_number: string;
      user_id: number;
      payment_status: string;
      fulfillment_status: string;
      total_minor: number;
      currency: string;
    }>(
      "SELECT id, order_number, user_id, payment_status, fulfillment_status, total_minor, currency FROM orders WHERE id = ? FOR UPDATE",
      [orderId],
    );
    if (!order) return { ok: false, redirectTo: "/admin/orders?error=Order%20not%20found." };
    if (order.payment_status === "paid") {
      return { ok: false, redirectTo: `/admin/orders/${orderId}?success=Payment%20is%20already%20marked%20paid.` };
    }
    if (order.payment_status === "refunded") {
      return { ok: false, redirectTo: `/admin/orders/${orderId}?error=This%20order%20was%20refunded.` };
    }
    if (order.payment_status === "cancelled" || order.fulfillment_status === "cancelled") {
      return { ok: false, redirectTo: `/admin/orders/${orderId}?error=Cancelled%20orders%20cannot%20be%20approved.` };
    }
    const payment = await queryOne<{ id: number }>(
      "SELECT id FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE",
      [orderId],
    );
    if (!payment) return { ok: false, redirectTo: `/admin/orders/${orderId}?error=No%20payment%20record%20exists.` };

    await execute(
      "UPDATE payments SET status = 'paid', reviewed_by = ?, reviewed_at = NOW(), updated_at = NOW() WHERE id = ?",
      [actor.id, payment.id],
    );
    await execute(
      "UPDATE orders SET payment_status = 'paid', fulfillment_status = 'processing', updated_at = NOW() WHERE id = ? AND payment_status NOT IN ('paid','refunded','cancelled')",
      [orderId],
    );
    await execute(
      "INSERT INTO payment_transactions (payment_id, type, amount_minor, actor_id, metadata) VALUES (?, 'approved', ?, ?, ?)",
      [payment.id, order.total_minor, actor.id, JSON.stringify({ orderNumber: order.order_number })],
    );

    const automaticDeliveries = await queryAll<{ id: number; product_id: number | null }>(
      "SELECT id, product_id FROM deliveries WHERE order_id = ? AND delivery_type = 'automatic' AND status = 'pending' FOR UPDATE",
      [orderId],
    );
    for (const delivery of automaticDeliveries) {
      if (!delivery.product_id) {
        autoShortage += 1;
        continue;
      }
      const stock = await queryOne<{ id: number; encrypted_payload: string }>(
        "SELECT id, encrypted_payload FROM digital_stock WHERE product_id = ? AND status = 'available' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED",
        [delivery.product_id],
      );
      if (!stock) {
        autoShortage += 1;
        continue;
      }
      await execute(
        "UPDATE deliveries SET status = 'delivered', encrypted_payload = ?, payload_hint = 'Automatic digital delivery', delivered_by = ?, delivered_at = NOW() WHERE id = ?",
        [stock.encrypted_payload, actor.id, delivery.id],
      );
      await execute(
        "UPDATE digital_stock SET status = 'assigned', assigned_delivery_id = ?, assigned_at = NOW() WHERE id = ?",
        [delivery.id, stock.id],
      );
      autoDelivered += 1;
    }

    const remaining =
      (
        await queryOne<{ count: number }>(
          "SELECT COUNT(*) AS count FROM deliveries WHERE order_id = ? AND status = 'pending'",
          [orderId],
        )
      )?.count ?? 0;
    if (remaining === 0) {
      await execute("UPDATE orders SET fulfillment_status = 'ready', updated_at = NOW() WHERE id = ?", [orderId]);
    }
    if (autoShortage > 0) {
      await execute(
        "UPDATE orders SET internal_notes = COALESCE(internal_notes || E'\\n', '') || ? WHERE id = ?",
        [`[auto] ${autoShortage} automatic delivery item(s) could not be assigned due to missing stock.`, orderId],
      );
    }
    await execute(
      "INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)",
      [order.user_id, "Payment verified", `Payment for ${order.order_number} was verified. Fulfilment is in progress.`, `/account/orders/${orderId}`],
    );
    await addOrderEvent({
      orderId,
      eventType: "payment_verified",
      message: "Payment verified. Fulfilment has started.",
      actorId: actor.id,
      actorType: "staff",
    });
    if (autoDelivered > 0) {
      await addOrderEvent({
        orderId,
        eventType: "automatic_delivery",
        message: `${autoDelivered} item(s) were delivered automatically from verified stock.`,
        actorId: actor.id,
        actorType: "system",
      });
    }
    await recordAudit({
      actorId: actor.id,
      action: "payment.approved",
      entityType: "order",
      entityId: orderId,
      metadata: { orderNumber: order.order_number, amount: order.total_minor, autoDelivered, autoShortage },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  });

  if (!outcome.ok) redirect(outcome.redirectTo);
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/admin/payments");
  revalidatePath("/account/orders");
  orderBack(orderId, `Payment approved.${autoDelivered ? ` ${autoDelivered} automatic delivery item(s) fulfilled.` : ""}${autoShortage ? ` ${autoShortage} item(s) need manual stock.` : ""}`);
}

export async function rejectPaymentAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.paymentsVerify);
  const orderId = parsePositiveInt(formData.get("orderId"));
  if (!orderId) redirect("/admin/orders?error=Order%20not%20found.");
  const reason = formString(formData, "reason").slice(0, 500) || "Payment could not be verified.";
  const meta = await getClientMeta();

  const outcome = await transaction(async (): Promise<{ ok: true } | { ok: false; redirectTo: string }> => {
    const order = await queryOne<{ id: number; order_number: string; user_id: number; payment_status: string; fulfillment_status: string }>(
      "SELECT id, order_number, user_id, payment_status, fulfillment_status FROM orders WHERE id = ? FOR UPDATE",
      [orderId],
    );
    if (!order) return { ok: false, redirectTo: "/admin/orders?error=Order%20not%20found." };
    if (["paid", "refunded", "cancelled"].includes(order.payment_status) || order.fulfillment_status === "cancelled") {
      return { ok: false, redirectTo: `/admin/orders/${orderId}?error=Cannot%20reject%20a%20${order.payment_status}%20or%20cancelled%20order.` };
    }
    const payment = await queryOne<{ id: number }>("SELECT id FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE", [orderId]);
    if (payment) {
      await execute("UPDATE payments SET status = 'failed', reviewed_by = ?, reviewed_at = NOW(), notes = ?, updated_at = NOW() WHERE id = ?", [actor.id, reason, payment.id]);
      await execute("INSERT INTO payment_transactions (payment_id, type, actor_id, metadata) VALUES (?, 'rejected', ?, ?)", [payment.id, actor.id, JSON.stringify({ reason })]);
    }
    await execute("UPDATE orders SET payment_status = 'failed', updated_at = NOW() WHERE id = ?", [orderId]);
    await execute(
      "INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)",
      [order.user_id, "Payment needs attention", `We could not verify the payment for ${order.order_number}. Contact support with your payment reference.`, `/account/orders/${orderId}`],
    );
    await addOrderEvent({
      orderId,
      eventType: "payment_rejected",
      message: "Payment could not be verified. Contact support with your payment reference.",
      actorId: actor.id,
      actorType: "staff",
    });
    await recordAudit({
      actorId: actor.id,
      action: "payment.rejected",
      entityType: "order",
      entityId: orderId,
      metadata: { orderNumber: order.order_number, reason },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  });

  if (!outcome.ok) redirect(outcome.redirectTo);
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/admin/payments");
  revalidatePath("/account/orders");
  orderBack(orderId, "Payment marked as failed.");
}

export async function updateFulfillmentAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.ordersManage);
  const orderId = parsePositiveInt(formData.get("orderId"));
  if (!orderId) redirect("/admin/orders?error=Order%20not%20found.");
  const status = formString(formData, "status");
  if (!["processing", "ready", "completed", "cancelled"].includes(status)) {
    orderErr(orderId, "Invalid fulfilment status.");
  }
  const meta = await getClientMeta();
  const outcome = await transaction(async (): Promise<{ ok: true } | { ok: false; redirectTo: string }> => {
    const order = await queryOne<{ order_number: string; user_id: number; payment_status: string; fulfillment_status: string }>(
      "SELECT order_number, user_id, payment_status, fulfillment_status FROM orders WHERE id = ? FOR UPDATE",
      [orderId],
    );
    if (!order) return { ok: false, redirectTo: "/admin/orders?error=Order%20not%20found." };
    if (order.payment_status === "refunded") {
      return { ok: false, redirectTo: `/admin/orders/${orderId}?error=Refunded%20orders%20cannot%20change%20fulfilment%20status.` };
    }
    if (order.fulfillment_status === "cancelled") {
      return { ok: false, redirectTo: `/admin/orders/${orderId}?error=Cancelled%20orders%20cannot%20be%20reopened.` };
    }
    if (order.fulfillment_status === "completed" && status !== "completed") {
      return { ok: false, redirectTo: `/admin/orders/${orderId}?error=Completed%20orders%20cannot%20be%20reverted.` };
    }
    if (["processing", "ready", "completed"].includes(status) && order.payment_status !== "paid") {
      return { ok: false, redirectTo: `/admin/orders/${orderId}?error=Verify%20payment%20before%20advancing%20fulfilment.` };
    }
    if (status === "completed") {
      const pending =
        (
          await queryOne<{ count: number }>(
            "SELECT COUNT(*) AS count FROM deliveries WHERE order_id = ? AND status != 'delivered'",
            [orderId],
          )
        )?.count ?? 0;
      if (pending > 0) {
        return { ok: false, redirectTo: `/admin/orders/${orderId}?error=Deliver%20all%20items%20before%20completing%20the%20order.` };
      }
    }
    await execute("UPDATE orders SET fulfillment_status = ?, updated_at = NOW() WHERE id = ?", [status, orderId]);
    if (status === "cancelled") {
      if (["pending", "verification"].includes(order.payment_status)) {
        await execute("UPDATE orders SET payment_status = 'cancelled', updated_at = NOW() WHERE id = ?", [orderId]);
        await execute(
          "UPDATE payments SET status = 'cancelled', updated_at = NOW() WHERE order_id = ? AND status IN ('pending', 'verification')",
          [orderId],
        );
      }
      // Restore manual stock_quantity for products that track it.
      const items = await queryAll<{ product_id: number | null; quantity: number }>(
        "SELECT product_id, quantity FROM order_items WHERE order_id = ?",
        [orderId],
      );
      for (const item of items) {
        if (item.product_id) {
          await execute(
            `UPDATE products
             SET stock_quantity = CASE WHEN stock_quantity IS NOT NULL THEN stock_quantity + ? ELSE NULL END,
                 availability = CASE WHEN stock_quantity = 0 AND availability = 'out_of_stock' THEN 'in_stock' ELSE availability END,
                 updated_at = NOW()
             WHERE id = ?`,
            [item.quantity, item.product_id],
          );
        }
      }
    }
    await execute(
      "INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)",
      [order.user_id, "Order updated", `Order ${order.order_number} is now marked ${status}.`, `/account/orders/${orderId}`],
    );
    await addOrderEvent({
      orderId,
      eventType: "fulfillment_updated",
      message: `Order status changed to ${status.replaceAll("_", " ")}.`,
      actorId: actor.id,
      actorType: "staff",
    });
    await recordAudit({
      actorId: actor.id,
      action: "order.fulfillment.updated",
      entityType: "order",
      entityId: orderId,
      metadata: { orderNumber: order.order_number, status },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  });

  if (!outcome.ok) redirect(outcome.redirectTo);
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/admin/payments");
  revalidatePath("/account/orders");
  orderBack(orderId, "Fulfilment status updated.");
}

export async function fulfillDeliveryAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.ordersManage);
  const deliveryId = parsePositiveInt(formData.get("deliveryId"));
  const fallbackOrderId = parsePositiveInt(formData.get("orderId"));
  if (!deliveryId) {
    if (fallbackOrderId) orderErr(fallbackOrderId, "Delivery not found.");
    redirect("/admin/orders?error=Delivery%20not%20found.");
  }
  const payload = formRawString(formData, "payload").trim().slice(0, 10000);
  if (!payload) {
    if (fallbackOrderId) orderErr(fallbackOrderId, "Enter the delivery content.");
    redirect("/admin/orders?error=Enter%20the%20delivery%20content.");
  }
  const meta = await getClientMeta();
  const outcome = await transaction(async (): Promise<{ ok: true; orderId: number } | { ok: false; redirectTo: string }> => {
    const delivery = await queryOne<{ id: number; order_id: number; status: string; product_id: number | null }>(
      "SELECT id, order_id, status, product_id FROM deliveries WHERE id = ? FOR UPDATE",
      [deliveryId],
    );
    if (!delivery) return { ok: false, redirectTo: "/admin/orders?error=Delivery%20not%20found." };
    if (delivery.status === "delivered") {
      return { ok: false, redirectTo: `/admin/orders/${delivery.order_id}?error=This%20item%20is%20already%20delivered.` };
    }
    const order = await queryOne<{ order_number: string; user_id: number; payment_status: string; fulfillment_status: string }>(
      "SELECT order_number, user_id, payment_status, fulfillment_status FROM orders WHERE id = ? FOR UPDATE",
      [delivery.order_id],
    );
    if (!order) return { ok: false, redirectTo: "/admin/orders?error=Order%20not%20found." };
    if (order.payment_status !== "paid") {
      return { ok: false, redirectTo: `/admin/orders/${delivery.order_id}?error=Verify%20the%20payment%20before%20delivering%20this%20item.` };
    }
    if (order.fulfillment_status === "cancelled") {
      return { ok: false, redirectTo: `/admin/orders/${delivery.order_id}?error=This%20order%20is%20cancelled.` };
    }
    await execute(
      "UPDATE deliveries SET status = 'delivered', encrypted_payload = ?, payload_hint = 'Manual delivery', delivered_by = ?, delivered_at = NOW() WHERE id = ?",
      [encryptSensitive(payload), actor.id, deliveryId],
    );
    const pending =
      (
        await queryOne<{ count: number }>(
          "SELECT COUNT(*) AS count FROM deliveries WHERE order_id = ? AND status != 'delivered'",
          [delivery.order_id],
        )
      )?.count ?? 0;
    if (pending === 0) {
      await execute("UPDATE orders SET fulfillment_status = 'ready', updated_at = NOW() WHERE id = ?", [delivery.order_id]);
    }
    await execute(
      "INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)",
      [order.user_id, "Digital delivery available", `A delivery for ${order.order_number} is ready in your order details.`, `/account/orders/${delivery.order_id}`],
    );
    await addOrderEvent({
      orderId: delivery.order_id,
      eventType: "delivery_completed",
      message: "A digital item was delivered. Open your order details to view it.",
      actorId: actor.id,
      actorType: "staff",
    });
    await recordAudit({
      actorId: actor.id,
      action: "delivery.fulfilled",
      entityType: "delivery",
      entityId: deliveryId,
      metadata: { orderNumber: order.order_number, productId: delivery.product_id },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true, orderId: delivery.order_id };
  });

  if (!outcome.ok) redirect(outcome.redirectTo);
  revalidatePath(`/admin/orders/${outcome.orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/account/orders");
  orderBack(outcome.orderId, "Delivery completed.");
}

export async function addOrderNoteAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.ordersManage);
  const orderId = parsePositiveInt(formData.get("orderId"));
  if (!orderId) redirect("/admin/orders?error=Order%20not%20found.");
  const note = formString(formData, "note").slice(0, 2000);
  if (!note) orderErr(orderId, "Write a note first.");
  const meta = await getClientMeta();
  const exists = await transaction(async () => {
    const order = await queryOne<{ id: number }>("SELECT id FROM orders WHERE id = ? FOR UPDATE", [orderId]);
    if (!order) return false;
    await execute(
      "UPDATE orders SET internal_notes = COALESCE(internal_notes || E'\\n', '') || ?, updated_at = NOW() WHERE id = ?",
      [`[${new Date().toISOString().slice(0, 16)} · ${actor.name}] ${note}`, orderId],
    );
    await recordAudit({
      actorId: actor.id,
      action: "order.note.added",
      entityType: "order",
      entityId: orderId,
      metadata: { note },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    await addOrderEvent({
      orderId,
      eventType: "internal_note",
      message: note,
      actorId: actor.id,
      actorType: "staff",
      customerVisible: false,
    });
    return true;
  });
  if (!exists) redirect("/admin/orders?error=Order%20not%20found.");
  revalidatePath(`/admin/orders/${orderId}`);
  orderBack(orderId, "Internal note added.");
}

export async function recordRefundAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.paymentsVerify);
  const orderId = parsePositiveInt(formData.get("orderId"));
  if (!orderId) redirect("/admin/orders?error=Order%20not%20found.");
  const reason = formString(formData, "reason").slice(0, 500);
  if (!reason) orderErr(orderId, "Add a refund reason.");
  const meta = await getClientMeta();
  const outcome = await transaction(async (): Promise<{ ok: true } | { ok: false; redirectTo: string }> => {
    const order = await queryOne<{ order_number: string; user_id: number; payment_status: string; total_minor: number }>(
      "SELECT order_number, user_id, payment_status, total_minor FROM orders WHERE id = ? FOR UPDATE",
      [orderId],
    );
    if (!order) return { ok: false, redirectTo: "/admin/orders?error=Order%20not%20found." };
    if (order.payment_status !== "paid") {
      return { ok: false, redirectTo: `/admin/orders/${orderId}?error=Only%20paid%20orders%20can%20be%20refunded.` };
    }
    const payment = await queryOne<{ id: number }>("SELECT id FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE", [orderId]);
    if (payment) {
      await execute("UPDATE payments SET status = 'refunded', notes = ?, updated_at = NOW() WHERE id = ?", [reason, payment.id]);
      await execute("INSERT INTO payment_transactions (payment_id, type, amount_minor, actor_id, metadata) VALUES (?, 'refund_recorded', ?, ?, ?)", [payment.id, order.total_minor, actor.id, JSON.stringify({ reason })]);
    }
    await execute("UPDATE orders SET payment_status = 'refunded', fulfillment_status = 'cancelled', updated_at = NOW() WHERE id = ?", [orderId]);
    await execute(
      "INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)",
      [order.user_id, "Refund recorded", `A refund has been recorded for ${order.order_number}. Contact support if you have questions about the payment provider.`, `/account/orders/${orderId}`],
    );
    await addOrderEvent({
      orderId,
      eventType: "refund_recorded",
      message: "A refund has been recorded for this order.",
      actorId: actor.id,
      actorType: "staff",
    });
    await recordAudit({
      actorId: actor.id,
      action: "payment.refund.recorded",
      entityType: "order",
      entityId: orderId,
      metadata: { orderNumber: order.order_number, amount: order.total_minor, reason, externalProcessing: "manual" },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  });
  if (!outcome.ok) redirect(outcome.redirectTo);
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/admin/payments");
  revalidatePath("/account/orders");
  orderBack(orderId, "Refund recorded. Complete the actual refund in your payment provider if applicable.");
}
