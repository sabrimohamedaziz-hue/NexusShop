import { queryAll, queryOne } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { getSetting } from "@/lib/settings";

type CouponRow = {
  id: number;
  code: string;
  description: string | null;
  discount_type: "percent" | "fixed";
  discount_value: number;
  min_order_minor: number;
  starts_at: string | null;
  expires_at: string | null;
  usage_limit: number | null;
  used_count: number;
  per_user_limit: number;
  is_active: number;
  applies_to_category_id: number | null;
};

type CouponItem = {
  product_id: number;
  price_minor: number;
  quantity: number;
  category_id?: number | null;
};

export type CouponResult =
  | {
      ok: true;
      coupon: CouponRow;
      discountMinor: number;
      eligibleSubtotal: number;
    }
  | { ok: false; message: string };

function nowIsAfter(value: string): boolean {
  const ms = Date.parse(value);
  return !Number.isNaN(ms) && Date.now() >= ms;
}

function nowIsBefore(value: string): boolean {
  const ms = Date.parse(value);
  return !Number.isNaN(ms) && Date.now() <= ms;
}

export async function validateCoupon(
  code: string,
  items: CouponItem[],
  userId: number | null,
): Promise<CouponResult> {
  const normalized = code.trim();
  if (!normalized) return { ok: false, message: "Enter a coupon code." };

  const coupon = await queryOne<CouponRow>(
    "SELECT * FROM coupons WHERE LOWER(code) = LOWER(?)",
    [normalized],
  );
  if (!coupon || !coupon.is_active) {
    return { ok: false, message: "That coupon is not valid." };
  }
  if (coupon.starts_at && !nowIsAfter(coupon.starts_at)) {
    return { ok: false, message: "That coupon is not active yet." };
  }
  if (coupon.expires_at && !nowIsBefore(coupon.expires_at)) {
    return { ok: false, message: "That coupon has expired." };
  }
  if (coupon.usage_limit !== null) {
    // Count live redemptions so cancelled or failed orders release their slot.
    const live = await queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count
       FROM coupon_redemptions cr
       JOIN orders o ON o.id = cr.order_id
       WHERE cr.coupon_id = ?
         AND o.payment_status NOT IN ('cancelled', 'failed')
         AND o.fulfillment_status != 'cancelled'`,
      [coupon.id],
    );
    if ((live?.count ?? 0) >= coupon.usage_limit) {
      return { ok: false, message: "That coupon has reached its usage limit." };
    }
  }
  if (userId !== null) {
    const used = await queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count
       FROM coupon_redemptions cr
       JOIN orders o ON o.id = cr.order_id
       WHERE cr.coupon_id = ?
         AND cr.user_id = ?
         AND o.payment_status NOT IN ('cancelled', 'failed')
         AND o.fulfillment_status != 'cancelled'`,
      [coupon.id, userId],
    );
    if ((used?.count ?? 0) >= coupon.per_user_limit) {
      return { ok: false, message: "You have already used that coupon." };
    }
  }

  const productIds = new Set(
    (
      await queryAll<{ product_id: number }>(
        "SELECT product_id FROM coupon_products WHERE coupon_id = ?",
        [coupon.id],
      )
    ).map((row) => row.product_id),
  );

  const eligible = items.filter((item) => {
    if (coupon.applies_to_category_id && item.category_id !== coupon.applies_to_category_id) {
      return false;
    }
    if (productIds.size > 0 && !productIds.has(item.product_id)) {
      return false;
    }
    return true;
  });
  const eligibleSubtotal = eligible.reduce(
    (sum, item) => sum + item.price_minor * item.quantity,
    0,
  );
  const cartSubtotal = items.reduce(
    (sum, item) => sum + item.price_minor * item.quantity,
    0,
  );

  if (eligibleSubtotal <= 0) {
    return { ok: false, message: "That coupon does not apply to these items." };
  }
  if (cartSubtotal < coupon.min_order_minor) {
    const currency = await getSetting("currency", "TND");
    const symbol = await getSetting("currency_symbol", "DT");
    const exponent = Number(await getSetting("currency_exponent", "3"));
    return {
      ok: false,
      message: `That coupon needs a minimum order of ${formatMoney(coupon.min_order_minor, currency, symbol, exponent)}.`,
    };
  }

  const effectiveValue =
    coupon.discount_type === "percent"
      ? Math.max(0, Math.min(100, coupon.discount_value))
      : coupon.discount_value;
  let discount =
    coupon.discount_type === "percent"
      ? Math.floor((eligibleSubtotal * effectiveValue) / 100)
      : Math.min(effectiveValue, eligibleSubtotal);
  discount = Math.max(0, Math.min(discount, cartSubtotal));

  return { ok: true, coupon, discountMinor: discount, eligibleSubtotal };
}
