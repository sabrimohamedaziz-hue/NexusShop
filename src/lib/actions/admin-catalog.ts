"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, queryOne, transaction } from "@/lib/db";
import { getClientMeta, requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import {
  formChecked,
  formNumber,
  formRawString,
  formString,
  parseNonNegativeInt,
  parsePositiveInt,
  safeHexColor,
} from "@/lib/validation";
import { parseMoneyToMinor, slugify } from "@/lib/format";
import { saveUploadedImage, safeImageUrl } from "@/lib/uploads";
import { encryptSensitive } from "@/lib/password";
import { recordAudit } from "@/lib/audit";

function normalizeDateTimeLocal(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export async function saveProductAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.productsManage);
  const idRaw = formString(formData, "id");
  const id = idRaw && idRaw !== "0" ? parsePositiveInt(idRaw) : 0;
  if (id === null) redirect("/admin/products?error=Product%20not%20found.");
  const name = formString(formData, "name").slice(0, 180);
  const shortDescription = formString(formData, "shortDescription").slice(0, 400);
  const description = formRawString(formData, "description").slice(0, 20000);
  const settings = await getSettings();
  const exponent = Number(settings.currency_exponent ?? 3);
  const price = parseMoneyToMinor(formString(formData, "price"), exponent);
  const compareRaw = formString(formData, "compareAtPrice");
  const compareAt = compareRaw ? parseMoneyToMinor(compareRaw, exponent) : null;
  const back = `/admin/products/${id || "new"}`;

  if (id && !(await queryOne("SELECT id FROM products WHERE id = ?", [id]))) {
    redirect("/admin/products?error=Product%20not%20found.");
  }
  if (!name || !shortDescription || !description) {
    redirect(`${back}?error=Name,%20short%20description%20and%20description%20are%20required.`);
  }
  if (price === null) {
    redirect(`${back}?error=Enter%20a%20valid%20price.`);
  }
  if (compareRaw && compareAt === null) {
    redirect(`${back}?error=Enter%20a%20valid%20compare-at%20price.`);
  }
  if (compareAt !== null && compareAt < price) {
    redirect(`${back}?error=Compare-at%20price%20cannot%20be%20lower%20than%20the%20selling%20price.`);
  }

  let slug = slugify(formString(formData, "slug") || name);
  if (!slug) slug = `product-${Date.now()}`;
  const slugOwner = await queryOne<{ id: number }>("SELECT id FROM products WHERE slug = ?", [slug]);
  if (slugOwner && slugOwner.id !== id) {
    redirect(`${back}?error=That%20slug%20is%20already%20used.`);
  }

  const categoryRaw = formString(formData, "categoryId");
  let categoryId: number | null = null;
  if (categoryRaw) {
    categoryId = parsePositiveInt(categoryRaw);
    if (!categoryId || !(await queryOne("SELECT id FROM categories WHERE id = ?", [categoryId]))) {
      redirect(`${back}?error=Category%20not%20found.`);
    }
  }
  const availability = formString(formData, "availability");
  if (!["in_stock", "out_of_stock", "preorder", "unavailable"].includes(availability)) {
    redirect(`${back}?error=Invalid%20availability.`);
  }
  const deliveryType = formString(formData, "deliveryType") === "automatic" ? "automatic" : "manual";
  const productType = formString(formData, "productType");
  if (!["subscription", "gift_card", "game", "digital_code", "other"].includes(productType)) {
    redirect(`${back}?error=Invalid%20product%20type.`);
  }
  const stockRaw = formString(formData, "stockQuantity");
  let stockQuantity: number | null = null;
  if (stockRaw !== "") {
    stockQuantity = parseNonNegativeInt(stockRaw);
    if (stockQuantity === null) {
      redirect(`${back}?error=Enter%20a%20valid%20non-negative%20stock%20quantity.`);
    }
  }

  let uploaded: string | null = null;
  const fileValue = formData.get("imageFile");
  try {
    uploaded = await saveUploadedImage(fileValue instanceof File ? fileValue : null);
  } catch (error) {
    redirect(`${back}?error=${encodeURIComponent(error instanceof Error ? error.message : "Image upload failed.")}`);
  }
  const rawImageUrl = formString(formData, "imageUrl");
  const validatedImageUrl = rawImageUrl ? safeImageUrl(rawImageUrl) : null;
  if (!uploaded && rawImageUrl && !validatedImageUrl) {
    redirect(`${back}?error=Enter%20a%20valid%20image%20URL%20(relative%20path%20or%20http(s)%20URL).`);
  }
  const imageUrl = uploaded || validatedImageUrl;
  const meta = await getClientMeta();
  let savedProductId = id;

  await transaction(async () => {
    const values = [
      categoryId, name, slug, shortDescription, description, price, compareAt,
      settings.currency || "TND", productType,
      formString(formData, "platform").slice(0, 120) || null,
      formString(formData, "region").slice(0, 120) || null,
      formRawString(formData, "eligibility").slice(0, 5000) || null,
      formString(formData, "deliveryTime").slice(0, 300) || null,
      formRawString(formData, "refundPolicy").slice(0, 5000) || null,
      formString(formData, "subscriptionDuration").slice(0, 200) || null,
      formRawString(formData, "billingTerms").slice(0, 5000) || null,
      formRawString(formData, "activationProcess").slice(0, 5000) || null,
      deliveryType, stockQuantity, availability, imageUrl,
      formChecked(formData, "isFeatured") ? 1 : 0,
    ];
    let productId = id;
    if (id) {
      await execute(
        `UPDATE products SET category_id=?, name=?, slug=?, short_description=?, description=?,
           price_minor=?, compare_at_price_minor=?, currency=?, product_type=?, platform=?, region=?,
           eligibility=?, delivery_time=?, refund_policy=?, subscription_duration=?, billing_terms=?,
           activation_process=?, delivery_type=?, stock_quantity=?, availability=?, image_url=?,
           is_featured=?, updated_at=NOW() WHERE id=?`,
        [...values, id],
      );
    } else {
      const result = await execute(
        `INSERT INTO products
          (category_id, name, slug, short_description, description, price_minor, compare_at_price_minor,
           currency, product_type, platform, region, eligibility, delivery_time, refund_policy,
           subscription_duration, billing_terms, activation_process, delivery_type, stock_quantity,
           availability, image_url, is_featured)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
         RETURNING id`,
        values,
      );
      productId = result.lastInsertRowid;
    }
    savedProductId = productId;
    if (imageUrl) {
      await execute(
        "INSERT INTO product_images (product_id, url, alt_text, sort_order) SELECT ?, ?, ?, 0 WHERE NOT EXISTS (SELECT 1 FROM product_images WHERE product_id = ? AND url = ?)",
        [productId, imageUrl, name, productId, imageUrl],
      );
    }
    await recordAudit({
      actorId: actor.id,
      action: id ? "product.updated" : "product.created",
      entityType: "product",
      entityId: productId,
      metadata: { name, slug, price, availability, categoryId },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });

  revalidatePath("/");
  revalidatePath("/store");
  revalidatePath("/admin/products");
  redirect(`/admin/products/${savedProductId}?success=Product%20saved.`);
}

export async function archiveProductAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.productsManage);
  const id = parsePositiveInt(formData.get("id"));
  if (!id) redirect("/admin/products?error=Product%20not%20found.");
  const archive = formNumber(formData, "archive") === 1;
  const product = await queryOne<{ name: string }>("SELECT name FROM products WHERE id = ?", [id]);
  if (!product) redirect("/admin/products?error=Product%20not%20found.");
  const meta = await getClientMeta();
  await execute("UPDATE products SET is_archived = ?, updated_at = NOW() WHERE id = ?", [archive ? 1 : 0, id]);
  await recordAudit({
    actorId: actor.id,
    action: archive ? "product.archived" : "product.restored",
    entityType: "product",
    entityId: id,
    metadata: { name: product.name },
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
  revalidatePath("/admin/products");
  revalidatePath("/store");
  revalidatePath("/");
  redirect(`/admin/products?success=${encodeURIComponent(archive ? "Product archived." : "Product restored.")}`);
}

export async function addDigitalStockAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.productsManage);
  const productId = parsePositiveInt(formData.get("productId"));
  if (!productId) redirect("/admin/products?error=Product%20not%20found.");
  const product = await queryOne<{ name: string }>("SELECT name FROM products WHERE id = ?", [productId]);
  if (!product) redirect("/admin/products?error=Product%20not%20found.");
  const allCodes = formRawString(formData, "codes")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const uniqueCodes = [...new Set(allCodes)];
  const codes = uniqueCodes.slice(0, 200);
  const truncated = uniqueCodes.length > 200;
  const duplicatesRemoved = allCodes.length - uniqueCodes.length;
  if (codes.length === 0) {
    redirect(`/admin/products/${productId}?error=Add%20at%20least%20one%20stock%20entry.`);
  }
  const meta = await getClientMeta();
  await transaction(async () => {
    for (const code of codes) {
      await execute(
        "INSERT INTO digital_stock (product_id, encrypted_payload, added_by) VALUES (?, ?, ?)",
        [productId, encryptSensitive(code), actor.id],
      );
    }
    await recordAudit({
      actorId: actor.id,
      action: "product.stock.added",
      entityType: "product",
      entityId: productId,
      metadata: { product: product.name, count: codes.length, duplicatesRemoved, truncated },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  revalidatePath(`/admin/products/${productId}`);
  const notes = [
    `${codes.length} stock entries added.`,
    duplicatesRemoved > 0 ? `${duplicatesRemoved} duplicate line(s) skipped.` : "",
    truncated ? "Only the first 200 unique lines were added per batch." : "",
  ]
    .filter(Boolean)
    .join(" ");
  redirect(`/admin/products/${productId}?success=${encodeURIComponent(notes)}`);
}

export async function saveCategoryAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.categoriesManage);
  const idRaw = formString(formData, "id");
  const id = idRaw && idRaw !== "0" ? parsePositiveInt(idRaw) : 0;
  if (id === null) redirect("/admin/categories?error=Category%20not%20found.");
  if (id && !(await queryOne("SELECT id FROM categories WHERE id = ?", [id]))) {
    redirect("/admin/categories?error=Category%20not%20found.");
  }
  const name = formString(formData, "name").slice(0, 120);
  const slug = slugify(formString(formData, "slug") || name);
  const description = formRawString(formData, "description").slice(0, 1000);
  const accent = safeHexColor(formString(formData, "accentColor"), "#536DFE");
  const sortRaw = Number(formString(formData, "sortOrder") || "0");
  const sortOrder = Number.isFinite(sortRaw) ? Math.max(-9999, Math.min(9999, Math.trunc(sortRaw))) : 0;
  const isActive = formChecked(formData, "isActive") ? 1 : 0;
  if (!name || !slug) redirect("/admin/categories?error=Name%20and%20slug%20are%20required.");
  const owner = await queryOne<{ id: number }>("SELECT id FROM categories WHERE slug = ?", [slug]);
  if (owner && owner.id !== id) redirect("/admin/categories?error=That%20slug%20is%20already%20used.");

  const meta = await getClientMeta();
  let categoryId = id;
  if (id) {
    await execute(
      "UPDATE categories SET name=?, slug=?, description=?, accent_color=?, sort_order=?, is_active=?, updated_at=NOW() WHERE id=?",
      [name, slug, description, accent, sortOrder, isActive, id],
    );
  } else {
    const result = await execute(
      "INSERT INTO categories (name, slug, description, accent_color, sort_order, is_active) VALUES (?,?,?,?,?,?) RETURNING id",
      [name, slug, description, accent, sortOrder, isActive],
    );
    categoryId = result.lastInsertRowid;
  }
  await recordAudit({
    actorId: actor.id,
    action: id ? "category.updated" : "category.created",
    entityType: "category",
    entityId: categoryId,
    metadata: { name, slug, isActive },
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
  revalidatePath("/admin/categories");
  revalidatePath("/categories");
  revalidatePath("/");
  redirect("/admin/categories?success=Category%20saved.");
}

export async function saveCouponAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.couponsManage);
  const idRaw = formString(formData, "id");
  const id = idRaw && idRaw !== "0" ? parsePositiveInt(idRaw) : 0;
  if (id === null) redirect("/admin/coupons?error=Coupon%20not%20found.");
  const back = `/admin/coupons/${id || "new"}`;
  if (id && !(await queryOne("SELECT id FROM coupons WHERE id = ?", [id]))) {
    redirect("/admin/coupons?error=Coupon%20not%20found.");
  }
  const code = formString(formData, "code").toUpperCase().slice(0, 60);
  const description = formString(formData, "description").slice(0, 300);
  const discountType = formString(formData, "discountType");
  const settings = await getSettings();
  const exponent = Number(settings.currency_exponent ?? 3);
  let discountValue = 0;
  if (discountType === "percent") {
    const rawPercent = formString(formData, "discountValue");
    if (!/^\d+$/.test(rawPercent)) {
      redirect(`${back}?error=Percentage%20must%20be%20a%20whole%20number%20from%201%20to%20100.`);
    }
    discountValue = Number(rawPercent);
    if (!Number.isInteger(discountValue) || discountValue < 1 || discountValue > 100) {
      redirect(`${back}?error=Percentage%20must%20be%201%E2%80%93100.`);
    }
  } else if (discountType === "fixed") {
    const parsed = parseMoneyToMinor(formString(formData, "discountValue"), exponent);
    if (parsed === null || parsed <= 0) {
      redirect(`${back}?error=Enter%20a%20valid%20discount%20amount.`);
    }
    discountValue = parsed;
  } else {
    redirect(`${back}?error=Choose%20a%20discount%20type.`);
  }
  const minOrderRaw = formString(formData, "minOrder");
  const minOrder = minOrderRaw ? parseMoneyToMinor(minOrderRaw, exponent) : 0;
  if (minOrder === null) {
    redirect(`${back}?error=Enter%20a%20valid%20minimum%20order%20amount.`);
  }
  const startsAt = normalizeDateTimeLocal(formString(formData, "startsAt"));
  const expiresAt = normalizeDateTimeLocal(formString(formData, "expiresAt"));
  if (startsAt && expiresAt && expiresAt <= startsAt) {
    redirect(`${back}?error=Expiry%20must%20be%20after%20the%20start%20date.`);
  }
  const usageLimitRaw = formString(formData, "usageLimit");
  let usageLimit: number | null = null;
  if (usageLimitRaw !== "") {
    usageLimit = parsePositiveInt(usageLimitRaw);
    if (!usageLimit) {
      redirect(`${back}?error=Total%20usage%20limit%20must%20be%20a%20positive%20whole%20number.`);
    }
  }
  const perUserRaw = formString(formData, "perUserLimit") || "1";
  const perUserLimit = parsePositiveInt(perUserRaw);
  if (!perUserLimit) {
    redirect(`${back}?error=Uses%20per%20customer%20must%20be%20a%20positive%20whole%20number.`);
  }
  const isActive = formChecked(formData, "isActive") ? 1 : 0;
  const categoryRaw = formString(formData, "appliesToCategoryId");
  let categoryId: number | null = null;
  if (categoryRaw) {
    categoryId = parsePositiveInt(categoryRaw);
    if (!categoryId || !(await queryOne("SELECT id FROM categories WHERE id = ?", [categoryId]))) {
      redirect(`${back}?error=Selected%20category%20was%20not%20found.`);
    }
  }
  const productIds = [
    ...new Set(formData.getAll("productIds").map(parsePositiveInt).filter((value): value is number => value !== null)),
  ];
  const validProductIds: number[] = [];
  for (const productId of productIds) {
    if (await queryOne("SELECT id FROM products WHERE id = ?", [productId])) {
      validProductIds.push(productId);
    }
  }
  if (validProductIds.length !== productIds.length) {
    redirect(`${back}?error=One%20of%20the%20selected%20products%20was%20not%20found.`);
  }

  if (!code) redirect(`${back}?error=Coupon%20code%20is%20required.`);
  const owner = await queryOne<{ id: number }>("SELECT id FROM coupons WHERE LOWER(code) = LOWER(?)", [code]);
  if (owner && owner.id !== id) redirect(`${back}?error=That%20coupon%20code%20already%20exists.`);

  const meta = await getClientMeta();
  let savedCouponId = id;
  await transaction(async () => {
    let couponId = id;
    if (id) {
      await execute(
        `UPDATE coupons SET code=?, description=?, discount_type=?, discount_value=?, min_order_minor=?,
          starts_at=?, expires_at=?, usage_limit=?, per_user_limit=?, is_active=?, applies_to_category_id=?,
          updated_at=NOW() WHERE id=?`,
        [code, description, discountType, discountValue, minOrder, startsAt, expiresAt, usageLimit, perUserLimit, isActive, categoryId, id],
      );
    } else {
      const result = await execute(
        `INSERT INTO coupons (code, description, discount_type, discount_value, min_order_minor, starts_at,
          expires_at, usage_limit, per_user_limit, is_active, applies_to_category_id)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)
         RETURNING id`,
        [code, description, discountType, discountValue, minOrder, startsAt, expiresAt, usageLimit, perUserLimit, isActive, categoryId],
      );
      couponId = result.lastInsertRowid;
    }
    savedCouponId = couponId;
    await execute("DELETE FROM coupon_products WHERE coupon_id = ?", [couponId]);
    for (const productId of validProductIds) {
      await execute("INSERT INTO coupon_products (coupon_id, product_id) VALUES (?, ?) ON CONFLICT DO NOTHING", [couponId, productId]);
    }
    await recordAudit({
      actorId: actor.id,
      action: id ? "coupon.updated" : "coupon.created",
      entityType: "coupon",
      entityId: couponId,
      metadata: { code, discountType, discountValue, isActive },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  revalidatePath("/admin/coupons");
  redirect(`/admin/coupons/${savedCouponId}?success=Coupon%20saved.`);
}
