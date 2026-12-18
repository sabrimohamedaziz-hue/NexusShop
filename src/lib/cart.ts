import { cookies } from "next/headers";
import { execute, queryAll, queryOne, transaction } from "@/lib/db";
import { getCurrentUser, useSecureCookies } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/format";
import type { CartItemRow } from "@/lib/types";
import { randomToken } from "@/lib/tokens";

export const CART_COOKIE = "nexus_cart";

type CartRow = {
  id: number;
  user_id: number | null;
  token: string | null;
  coupon_code: string | null;
};

export async function findCart(): Promise<CartRow | undefined> {
  const user = await getCurrentUser();
  if (user) {
    return queryOne<CartRow>("SELECT * FROM carts WHERE user_id = ?", [user.id]);
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(CART_COOKIE)?.value;
  if (!token) return undefined;
  return queryOne<CartRow>("SELECT * FROM carts WHERE token = ?", [token]);
}

export async function getOrCreateCart(): Promise<CartRow> {
  const user = await getCurrentUser();
  if (user) {
    const existing = await queryOne<CartRow>("SELECT * FROM carts WHERE user_id = ?", [
      user.id,
    ]);
    if (existing) return existing;
    const result = await execute("INSERT INTO carts (user_id) VALUES (?) RETURNING id", [
      user.id,
    ]);
    return { id: result.lastInsertRowid, user_id: user.id, token: null, coupon_code: null };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(CART_COOKIE)?.value;
  if (token) {
    const existing = await queryOne<CartRow>("SELECT * FROM carts WHERE token = ?", [
      token,
    ]);
    if (existing) return existing;
  }
  const newToken = randomToken(24);
  const result = await execute("INSERT INTO carts (token) VALUES (?) RETURNING id", [
    newToken,
  ]);
  cookieStore.set(CART_COOKIE, newToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: useSecureCookies(),
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return {
    id: result.lastInsertRowid,
    user_id: null,
    token: newToken,
    coupon_code: null,
  };
}

export async function mergeGuestCart(userId: number) {
  const cookieStore = await cookies();
  const token = cookieStore.get(CART_COOKIE)?.value;
  if (!token) return;
  const guest = await queryOne<CartRow>("SELECT * FROM carts WHERE token = ?", [token]);
  if (!guest) {
    cookieStore.delete(CART_COOKIE);
    return;
  }

  await transaction(async () => {
    let userCart = await queryOne<CartRow>("SELECT * FROM carts WHERE user_id = ?", [
      userId,
    ]);
    if (!userCart) {
      const created = await execute(
        "INSERT INTO carts (user_id, coupon_code) VALUES (?, ?) RETURNING id",
        [userId, guest.coupon_code],
      );
      userCart = {
        id: created.lastInsertRowid,
        user_id: userId,
        token: null,
        coupon_code: guest.coupon_code,
      };
    } else if (!userCart.coupon_code && guest.coupon_code) {
      await execute("UPDATE carts SET coupon_code = ?, updated_at = NOW() WHERE id = ?", [
        guest.coupon_code,
        userCart.id,
      ]);
    }
    const items = await queryAll<{ product_id: number; quantity: number }>(
      "SELECT product_id, quantity FROM cart_items WHERE cart_id = ?",
      [guest.id],
    );
    for (const item of items) {
      await execute(
        `INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)
         ON CONFLICT (cart_id, product_id) DO UPDATE SET
           quantity = LEAST(10, cart_items.quantity + excluded.quantity)`,
        [userCart.id, item.product_id, item.quantity],
      );
    }
    await execute("DELETE FROM carts WHERE id = ?", [guest.id]);
  });
  cookieStore.delete(CART_COOKIE);
}

export async function getCartItems(): Promise<CartItemRow[]> {
  const cart = await findCart();
  if (!cart) return [];
  return queryAll<CartItemRow>(
    `SELECT ci.id, ci.product_id, ci.quantity, p.name, p.slug, p.price_minor,
            p.compare_at_price_minor, p.currency, p.image_url, p.availability,
            p.is_archived, p.product_type, p.delivery_type, p.category_id
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.cart_id = ?
     ORDER BY ci.created_at DESC`,
    [cart.id],
  );
}

export async function getCartSummary() {
  const cart = await findCart();
  const items = await getCartItems();
  const subtotal = items.reduce(
    (sum, item) => sum + item.price_minor * item.quantity,
    0,
  );
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  return { cart, items, subtotal, count, couponCode: cart?.coupon_code ?? null };
}

export type CartSnapshot = {
  count: number;
  subtotal: string;
  subtotalMinor: number;
  currency: string;
  symbol: string;
  exponent: number;
  items: {
    id: number;
    productId: number;
    name: string;
    slug: string;
    image: string | null;
    quantity: number;
    price: string;
    lineTotal: string;
  }[];
};

export async function getCartSnapshot(): Promise<CartSnapshot> {
  const { items, subtotal, count } = await getCartSummary();
  const settings = await getSettings();
  const symbol = settings.currency_symbol || "DT";
  const exponent = Number(settings.currency_exponent || 3);
  const currency = settings.currency || "TND";
  return {
    count,
    subtotal: formatMoney(subtotal, currency, symbol, exponent),
    subtotalMinor: subtotal,
    currency,
    symbol,
    exponent,
    items: items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      name: item.name,
      slug: item.slug,
      image: item.image_url,
      quantity: item.quantity,
      price: formatMoney(item.price_minor, item.currency, symbol, exponent),
      lineTotal: formatMoney(item.price_minor * item.quantity, item.currency, symbol, exponent),
    })),
  };
}

export async function clearCart(cartId: number) {
  await execute("DELETE FROM cart_items WHERE cart_id = ?", [cartId]);
  await execute("UPDATE carts SET coupon_code = NULL, updated_at = NOW() WHERE id = ?", [
    cartId,
  ]);
}
