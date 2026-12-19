"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, queryAll, queryOne, transaction } from "@/lib/db";
import { clearCart, findCart } from "@/lib/cart";
import { getClientMeta, getCurrentUser } from "@/lib/auth";
import { validateCoupon } from "@/lib/coupons";
import { getSettings } from "@/lib/settings";
import { formString, parsePositiveInt } from "@/lib/validation";
import { formatMoney, orderNumber } from "@/lib/format";
import { recordAudit } from "@/lib/audit";
import { addOrderEvent } from "@/lib/orders";
import { appUrl, queueEmail } from "@/lib/email";
import { notifyNewOrder, notifyPaymentReference } from "@/lib/discord";

const MAX_OPEN_UNPAID_ORDERS = 3;

type CheckoutItem = {
  product_id: number;
  name: string;
  slug: string;
  product_type: string;
  platform: string | null;
  region: string | null;
  price_minor: number;
  quantity: number;
  category_id: number | null;
  delivery_type: string;
  availability: string;
  is_archived: number;
  stock_quantity: number | null;
};

export async function placeOrderAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/checkout");
  if (user.account_status !== "active") redirect("/checkout?error=Your%20account%20is%20suspended.");

  const settings = await getSettings();
  if (settings.maintenance_mode === "true" && user.roles.length === 0) {
    redirect("/checkout?error=Checkout%20is%20temporarily%20paused%20for%20maintenance.");
  }
  if (settings.email_verification_required === "true" && !user.email_verified) {
    redirect("/checkout?error=Verify%20your%20email%20address%20before%20placing%20an%20order.");
  }

  const cart = await findCart();
  if (!cart) redirect("/cart?error=Your%20cart%20is%20empty.");

  const paymentMethod = formString(formData, "paymentMethod").slice(0, 80);
  const customerName = formString(formData, "customerName").slice(0, 120) || user.name;
  const customerNote = formString(formData, "customerNote").slice(0, 1000);
  const accepted = formData.get("terms") === "on";
  if (!accepted) redirect("/checkout?error=Accept%20the%20terms%20to%20place%20an%20order.");

  const rawTax = Number(settings.tax_rate || 0);
  const taxRate = Number.isFinite(rawTax) ? Math.max(0, Math.min(100, rawTax)) : 0;
  const meta = await getClientMeta();
  const number = orderNumber();
  const instructions = [
    settings.payment_instructions,
    settings.payment_bank_name && `Bank: ${settings.payment_bank_name}`,
    settings.payment_account_name && `Account name: ${settings.payment_account_name}`,
    settings.payment_account_number && `Account number: ${settings.payment_account_number}`,
    settings.payment_iban && `IBAN: ${settings.payment_iban}`,
  ]
    .filter(Boolean)
    .join("\n");

  const outcome = await transaction(async (): Promise<{ ok: true; orderId: number; total: number; itemCount: number; paymentMethod: string } | { ok: false; redirectTo: string }> => {
    // Lock the cart first so a double-submitted checkout cannot turn one cart into two orders.
    const lockedCart = await queryOne<{ id: number }>(
      "SELECT id FROM carts WHERE id = ? FOR UPDATE",
      [cart.id],
    );
    if (!lockedCart) {
      return { ok: false, redirectTo: "/cart?error=Your%20cart%20is%20empty." };
    }

    // Unpaid orders hold stock, so cap how many a single account can keep open.
    const openOrders =
      (
        await queryOne<{ count: number }>(
          `SELECT COUNT(*) AS count FROM orders
           WHERE user_id = ? AND payment_status IN ('pending', 'verification')
             AND fulfillment_status != 'cancelled'`,
          [user.id],
        )
      )?.count ?? 0;
    if (openOrders >= MAX_OPEN_UNPAID_ORDERS) {
      return {
        ok: false,
        redirectTo: `/account/orders?error=${encodeURIComponent(`You already have ${openOrders} unpaid orders. Complete or cancel them before placing another.`)}`,
      };
    }

    const items = await queryAll<CheckoutItem>(
      `SELECT p.id AS product_id, p.name, p.slug, p.product_type, p.platform, p.region,
              p.price_minor, ci.quantity, p.category_id, p.delivery_type,
              p.availability, p.is_archived, p.stock_quantity
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
       WHERE ci.cart_id = ?
       FOR UPDATE OF p`,
      [cart.id],
    );
    if (items.length === 0) {
      return { ok: false, redirectTo: "/cart?error=Your%20cart%20is%20empty." };
    }
    if (items.some((item) => item.is_archived || !["in_stock", "preorder"].includes(item.availability))) {
      return { ok: false, redirectTo: "/cart?error=Remove%20unavailable%20items%20before%20checkout." };
    }
    for (const item of items) {
      if (item.stock_quantity !== null && item.stock_quantity < item.quantity) {
        return {
          ok: false,
          redirectTo: `/cart?error=${encodeURIComponent(`Only ${item.stock_quantity} left in stock for ${item.name}.`)}`,
        };
      }
    }

    const provider = await queryOne<{ slug: string; name: string; is_enabled: number }>(
      "SELECT slug, name, is_enabled FROM payment_providers WHERE slug = ? AND is_enabled = 1",
      [paymentMethod],
    );
    if (!provider) {
      return { ok: false, redirectTo: "/checkout?error=Choose%20an%20available%20payment%20method." };
    }

    const subtotal = items.reduce((sum, item) => sum + item.price_minor * item.quantity, 0);
    const currentCart = await queryOne<{ coupon_code: string | null }>(
      "SELECT coupon_code FROM carts WHERE id = ?",
      [cart.id],
    );
    if (currentCart?.coupon_code) {
      // Serialize redemptions of the same coupon so usage limits hold under concurrent checkouts.
      await queryOne("SELECT id FROM coupons WHERE LOWER(code) = LOWER(?) FOR UPDATE", [
        currentCart.coupon_code,
      ]);
    }
    const coupon = currentCart?.coupon_code
      ? await validateCoupon(currentCart.coupon_code, items, user.id)
      : null;
    if (currentCart?.coupon_code && !coupon?.ok) {
      return {
        ok: false,
        redirectTo: `/cart?error=${encodeURIComponent(coupon?.message || "Coupon is no longer valid.")}`,
      };
    }

    const discount = coupon?.ok ? coupon.discountMinor : 0;
    const tax = Math.round(((subtotal - discount) * taxRate) / 100);
    const total = Math.max(0, subtotal - discount + tax);

    const order = await execute(
      `INSERT INTO orders
        (order_number, user_id, customer_name, customer_email, subtotal_minor, discount_minor,
         tax_minor, total_minor, currency, coupon_id, coupon_code, payment_method,
         payment_status, fulfillment_status, customer_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending', ?)
       RETURNING id`,
      [
        number, user.id, customerName, user.email, subtotal, discount, tax, total,
        settings.currency || "TND", coupon?.ok ? coupon.coupon.id : null,
        coupon?.ok ? coupon.coupon.code : null, provider.slug, customerNote,
      ],
    );
    const orderId = order.lastInsertRowid;

    for (const item of items) {
      const lineTotal = item.price_minor * item.quantity;
      const orderItem = await execute(
        `INSERT INTO order_items
          (order_id, product_id, product_name, product_slug, product_type, platform, region,
           unit_price_minor, quantity, line_total_minor, delivery_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING id`,
        [
          orderId, item.product_id, item.name, item.slug, item.product_type,
          item.platform, item.region, item.price_minor, item.quantity, lineTotal,
          item.delivery_type,
        ],
      );
      // Automatic digital products get one delivery row per unit so each unit receives a unique code.
      const deliveryCount = item.delivery_type === "automatic" ? item.quantity : 1;
      for (let unit = 0; unit < deliveryCount; unit += 1) {
        await execute(
          `INSERT INTO deliveries
            (order_id, order_item_id, product_id, delivery_type, status, notes)
           VALUES (?, ?, ?, ?, 'pending', ?)`,
          [
            orderId,
            orderItem.lastInsertRowid,
            item.product_id,
            item.delivery_type,
            deliveryCount > 1
              ? `Unit ${unit + 1} of ${deliveryCount}. Awaiting payment verification and fulfilment.`
              : "Awaiting payment verification and fulfilment.",
          ],
        );
      }
      if (item.stock_quantity !== null) {
        const nextStock = Math.max(0, item.stock_quantity - item.quantity);
        await execute(
          `UPDATE products
           SET stock_quantity = ?,
               availability = CASE WHEN ? = 0 AND availability = 'in_stock' THEN 'out_of_stock' ELSE availability END,
               updated_at = NOW()
           WHERE id = ?`,
          [nextStock, nextStock, item.product_id],
        );
      }
    }

    const payment = await execute(
      `INSERT INTO payments (order_id, provider, status, amount_minor, currency, instructions)
       VALUES (?, ?, 'pending', ?, ?, ?)
       RETURNING id`,
      [orderId, provider.slug, total, settings.currency || "TND", instructions],
    );
    await execute(
      `INSERT INTO payment_transactions (payment_id, type, amount_minor, actor_id, metadata)
       VALUES (?, 'created', ?, ?, ?)`,
      [payment.lastInsertRowid, total, user.id, JSON.stringify({ orderNumber: number, provider: provider.slug })],
    );

    if (coupon?.ok) {
      await execute("UPDATE coupons SET used_count = used_count + 1, updated_at = NOW() WHERE id = ?", [coupon.coupon.id]);
      await execute(
        "INSERT INTO coupon_redemptions (coupon_id, user_id, order_id, discount_minor) VALUES (?, ?, ?, ?)",
        [coupon.coupon.id, user.id, orderId, discount],
      );
    }

    await execute(
      "INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)",
      [user.id, "Order received", `Order ${number} has been created. Complete payment to start fulfilment.`, `/account/orders/${orderId}`],
    );
    await addOrderEvent({
      orderId,
      eventType: "order_created",
      message: "Order placed. Awaiting payment.",
      actorId: user.id,
      actorType: "customer",
    });
    await recordAudit({
      actorId: user.id,
      action: "order.created",
      entityType: "order",
      entityId: orderId,
      metadata: { orderNumber: number, total, paymentMethod: provider.slug },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    await clearCart(cart.id);
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    return { ok: true, orderId, total, itemCount, paymentMethod: provider.slug };
  });

  if (!outcome.ok) {
    redirect(outcome.redirectTo);
  }

  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent ?? 3);
  const totalLabel = formatMoney(outcome.total, settings.currency || "TND", symbol, exponent);
  await queueEmail({
    to: user.email,
    subject: `Order ${number} received — NEXUS SHOP`,
    body: `Hello ${customerName},\n\nThank you for your order ${number} totaling ${totalLabel}.\n\nTrack your order and submit your payment reference here:\n${appUrl(`/account/orders/${outcome.orderId}`)}`,
  });
  await notifyNewOrder({
    orderId: outcome.orderId,
    orderNumber: number,
    totalLabel,
    itemCount: outcome.itemCount,
    paymentMethod: outcome.paymentMethod,
  });

  revalidatePath("/account/orders");
  revalidatePath("/admin/orders");
  revalidatePath("/cart");
  redirect(`/account/orders/${outcome.orderId}?placed=1`);
}

export async function submitPaymentReferenceAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const orderId = parsePositiveInt(formData.get("orderId"));
  if (!orderId) redirect("/account/orders?error=Order%20not%20found.");
  const reference = formString(formData, "reference").slice(0, 200);
  if (!reference) {
    redirect(`/account/orders/${orderId}?error=Enter%20a%20payment%20reference.`);
  }
  const meta = await getClientMeta();
  const outcome = await transaction(async (): Promise<{ ok: true; orderNumber: string } | { ok: false; redirectTo: string }> => {
    const order = await queryOne<{ id: number; payment_status: string; fulfillment_status: string; order_number: string }>(
      "SELECT id, payment_status, fulfillment_status, order_number FROM orders WHERE id = ? AND user_id = ? FOR UPDATE",
      [orderId, user.id],
    );
    if (!order) return { ok: false, redirectTo: "/account/orders?error=Order%20not%20found." };
    if (order.fulfillment_status === "cancelled" || !["pending", "verification"].includes(order.payment_status)) {
      return { ok: false, redirectTo: `/account/orders/${orderId}?error=This%20order%20cannot%20accept%20a%20payment%20reference.` };
    }
    const payment = await queryOne<{ id: number }>(
      "SELECT id FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1",
      [orderId],
    );
    if (payment) {
      await execute(
        "UPDATE payments SET reference = ?, status = 'verification', updated_at = NOW() WHERE id = ?",
        [reference, payment.id],
      );
      await execute(
        "INSERT INTO payment_transactions (payment_id, type, reference, actor_id) VALUES (?, 'reference_submitted', ?, ?)",
        [payment.id, reference, user.id],
      );
    }
    await execute(
      "UPDATE orders SET payment_status = 'verification', updated_at = NOW() WHERE id = ?",
      [orderId],
    );
    await addOrderEvent({
      orderId,
      eventType: "payment_reference_submitted",
      message: "Payment reference submitted for verification.",
      actorId: user.id,
      actorType: "customer",
    });
    await recordAudit({
      actorId: user.id,
      action: "payment.reference.submitted",
      entityType: "order",
      entityId: orderId,
      metadata: { reference, orderNumber: order.order_number },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true, orderNumber: order.order_number };
  });
  if (!outcome.ok) redirect(outcome.redirectTo);
  await notifyPaymentReference({ orderId, orderNumber: outcome.orderNumber });
  revalidatePath(`/account/orders/${orderId}`);
  revalidatePath("/admin/payments");
  redirect(`/account/orders/${orderId}?success=Payment%20reference%20submitted%20for%20verification.`);
}
