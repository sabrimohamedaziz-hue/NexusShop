"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, queryAll, queryOne } from "@/lib/db";
import { findCart, getCartSnapshot, getOrCreateCart, type CartSnapshot } from "@/lib/cart";
import { getCurrentUser } from "@/lib/auth";
import { validateCoupon } from "@/lib/coupons";
import { formString, parsePositiveInt } from "@/lib/validation";

async function addItemToCart(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const productId = parsePositiveInt(formData.get("productId"));
  if (!productId) {
    return { ok: false, error: "That product is not available." };
  }
  const rawQty = Number(formString(formData, "quantity") || "1");
  const requestedQuantity = Number.isFinite(rawQty) ? rawQty : 1;
  const quantity = Math.max(1, Math.min(10, Math.trunc(requestedQuantity)));

  const product = await queryOne<{ id: number; name: string }>(
    `SELECT id, name FROM products
     WHERE id = ? AND is_archived = 0 AND availability IN ('in_stock', 'preorder')`,
    [productId],
  );
  if (!product) {
    return { ok: false, error: "That product is not available." };
  }

  const cart = await getOrCreateCart();
  await execute(
    `INSERT INTO cart_items (cart_id, product_id, quantity)
     VALUES (?, ?, ?)
     ON CONFLICT (cart_id, product_id) DO UPDATE SET
       quantity = LEAST(10, cart_items.quantity + excluded.quantity)`,
    [cart.id, productId, quantity],
  );
  await execute("UPDATE carts SET updated_at = NOW() WHERE id = ?", [cart.id]);
  revalidatePath("/cart");
  revalidatePath("/");
  return { ok: true };
}

export async function addToCartAction(formData: FormData) {
  const result = await addItemToCart(formData);
  if (!result.ok) {
    redirect("/store?error=That%20product%20is%20not%20available.");
  }
  redirect("/cart?added=1");
}

export async function addToCartReturnAction(
  formData: FormData,
): Promise<{ ok: boolean; error?: string; snapshot?: CartSnapshot }> {
  const result = await addItemToCart(formData);
  if (!result.ok) return result;
  return { ok: true, snapshot: await getCartSnapshot() };
}

export async function removeCartItemReturnAction(
  itemId: number,
): Promise<{ ok: boolean; snapshot: CartSnapshot }> {
  const validId = parsePositiveInt(itemId);
  const cart = await findCart();
  if (validId && cart) {
    await execute("DELETE FROM cart_items WHERE id = ? AND cart_id = ?", [validId, cart.id]);
    await execute("UPDATE carts SET updated_at = NOW() WHERE id = ?", [cart.id]);
    revalidatePath("/cart");
    revalidatePath("/");
  }
  return { ok: true, snapshot: await getCartSnapshot() };
}

export async function updateCartItemAction(formData: FormData) {
  const itemId = parsePositiveInt(formData.get("itemId"));
  const rawQuantity = formString(formData, "quantity");
  const requested = Number(rawQuantity);
  if (!itemId || !rawQuantity || !Number.isFinite(requested)) redirect("/cart");
  const quantity = Math.trunc(requested);
  const cart = await findCart();
  if (!cart) redirect("/cart");
  if (quantity <= 0) {
    await execute("DELETE FROM cart_items WHERE id = ? AND cart_id = ?", [
      itemId,
      cart.id,
    ]);
  } else {
    await execute(
      "UPDATE cart_items SET quantity = ? WHERE id = ? AND cart_id = ?",
      [Math.min(10, quantity), itemId, cart.id],
    );
  }
  await execute("UPDATE carts SET updated_at = NOW() WHERE id = ?", [cart.id]);
  revalidatePath("/cart");
  redirect("/cart");
}

export async function removeCartItemAction(formData: FormData) {
  const itemId = parsePositiveInt(formData.get("itemId"));
  const cart = await findCart();
  if (!itemId || !cart) redirect("/cart");
  await execute("DELETE FROM cart_items WHERE id = ? AND cart_id = ?", [
    itemId,
    cart.id,
  ]);
  await execute("UPDATE carts SET updated_at = NOW() WHERE id = ?", [cart.id]);
  revalidatePath("/cart");
  redirect("/cart");
}

export async function applyCouponAction(formData: FormData) {
  const code = formString(formData, "code").slice(0, 60);
  const cart = await findCart();
  if (!cart) redirect("/cart?error=Your%20cart%20is%20empty.");

  const items = await queryAll<{
    product_id: number;
    price_minor: number;
    quantity: number;
    category_id: number | null;
  }>(
    `SELECT p.id AS product_id, p.price_minor, ci.quantity, p.category_id
     FROM cart_items ci JOIN products p ON p.id = ci.product_id
     WHERE ci.cart_id = ?
       AND p.is_archived = 0
       AND p.availability IN ('in_stock', 'preorder')`,
    [cart.id],
  );
  if (items.length === 0) redirect("/cart?error=Your%20cart%20is%20empty.");

  const user = await getCurrentUser();
  const result = await validateCoupon(code, items, user?.id ?? null);
  if (!result.ok) {
    redirect(`/cart?error=${encodeURIComponent(result.message)}`);
  }
  await execute("UPDATE carts SET coupon_code = ?, updated_at = NOW() WHERE id = ?", [
    result.coupon.code,
    cart.id,
  ]);
  revalidatePath("/cart");
  redirect("/cart?coupon=1");
}

export async function removeCouponAction() {
  const cart = await findCart();
  if (cart) {
    await execute("UPDATE carts SET coupon_code = NULL WHERE id = ?", [cart.id]);
  }
  revalidatePath("/cart");
  redirect("/cart");
}
