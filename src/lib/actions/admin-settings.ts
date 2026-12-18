"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, queryAll, queryOne, transaction } from "@/lib/db";
import { getClientMeta, requirePermission, requireSuperAdmin } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  emailSchema,
  formChecked,
  formRawString,
  formString,
  isSafeInternalPath,
  parsePositiveInt,
  safeHttpUrl,
} from "@/lib/validation";
import { updateSettings } from "@/lib/settings";
import { saveUploadedImage, safeImageUrl } from "@/lib/uploads";
import { recordAudit } from "@/lib/audit";

function normalizeDateTimeLocal(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export async function saveStorefrontSettingsAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.settingsManage);
  const exponentRaw = formString(formData, "currencyExponent");
  const parsedExponent = exponentRaw === "" ? 3 : Number(exponentRaw);
  const exponent = Number.isInteger(parsedExponent)
    ? Math.max(0, Math.min(3, parsedExponent))
    : 3;
  const taxRaw = Number(formString(formData, "taxRate") || "0");
  const taxRate = Number.isFinite(taxRaw) ? Math.max(0, Math.min(100, taxRaw)) : 0;
  const currency = formString(formData, "currency").toUpperCase().slice(0, 8) || "TND";
  const symbol = formString(formData, "currencySymbol").slice(0, 8) || "DT";

  const contactEmail = formString(formData, "contactEmail").slice(0, 254);
  const supportEmail = formString(formData, "supportEmail").slice(0, 254);
  if (contactEmail && !emailSchema.safeParse(contactEmail).success) {
    redirect("/admin/settings?error=Enter%20a%20valid%20contact%20email%20address.");
  }
  if (supportEmail && !emailSchema.safeParse(supportEmail).success) {
    redirect("/admin/settings?error=Enter%20a%20valid%20support%20email%20address.");
  }

  const socialFields: [string, string][] = [
    ["social_instagram", "socialInstagram"],
    ["social_x", "socialX"],
    ["social_tiktok", "socialTiktok"],
    ["social_discord", "socialDiscord"],
  ];
  const socials: Record<string, string> = {};
  for (const [key, field] of socialFields) {
    const raw = formString(formData, field).slice(0, 500);
    if (!raw) {
      socials[key] = "";
    } else {
      const safe = safeHttpUrl(raw);
      if (!safe) {
        redirect("/admin/settings?error=Social%20links%20must%20start%20with%20http%3A%2F%2F%20or%20https%3A%2F%2F.");
      }
      socials[key] = safe;
    }
  }

  let uploaded: string | null = null;
  const fileValue = formData.get("logoFile");
  try {
    uploaded = await saveUploadedImage(fileValue instanceof File ? fileValue : null);
  } catch (error) {
    redirect(`/admin/settings?error=${encodeURIComponent(error instanceof Error ? error.message : "Logo upload failed.")}`);
  }
  const logoUrl = uploaded || safeImageUrl(formString(formData, "logoUrl")) || "/brand/nexus-logo-transparent.png";
  const primaryHref = formString(formData, "heroPrimaryHref");
  const secondaryHref = formString(formData, "heroSecondaryHref");
  const meta = await getClientMeta();

  const values: Record<string, string> = {
    store_name: formString(formData, "storeName").slice(0, 120) || "NEXUS SHOP",
    tagline: formString(formData, "tagline").slice(0, 180),
    logo_url: logoUrl,
    contact_email: contactEmail,
    support_email: supportEmail,
    phone: formString(formData, "phone").slice(0, 80),
    address: formString(formData, "address").slice(0, 500),
    ...socials,
    currency,
    currency_symbol: symbol,
    currency_exponent: String(exponent),
    tax_rate: String(taxRate),
    tax_note: formString(formData, "taxNote").slice(0, 500),
    announcement: formString(formData, "announcement").slice(0, 300),
    hero_eyebrow: formString(formData, "heroEyebrow").slice(0, 100),
    hero_title: formString(formData, "heroTitle").slice(0, 160),
    hero_subtitle: formString(formData, "heroSubtitle").slice(0, 400),
    hero_primary_label: formString(formData, "heroPrimaryLabel").slice(0, 80),
    hero_primary_href: isSafeInternalPath(primaryHref) ? primaryHref : "/store",
    hero_secondary_label: formString(formData, "heroSecondaryLabel").slice(0, 80),
    hero_secondary_href: isSafeInternalPath(secondaryHref) ? secondaryHref : "/deals",
    meta_description: formString(formData, "metaDescription").slice(0, 300),
    delivery_information: formRawString(formData, "deliveryInformation").slice(0, 3000),
    payment_instructions: formRawString(formData, "paymentInstructions").slice(0, 2000),
    payment_bank_name: formString(formData, "paymentBankName").slice(0, 160),
    payment_account_name: formString(formData, "paymentAccountName").slice(0, 160),
    payment_account_number: formString(formData, "paymentAccountNumber").slice(0, 160),
    payment_iban: formString(formData, "paymentIban").slice(0, 160),
    terms_content: formRawString(formData, "termsContent").slice(0, 30000),
    privacy_content: formRawString(formData, "privacyContent").slice(0, 30000),
    refund_content: formRawString(formData, "refundContent").slice(0, 30000),
  };

  await updateSettings(values, actor.id);
  await recordAudit({
    actorId: actor.id,
    action: "settings.storefront.updated",
    entityType: "settings",
    entityId: "storefront",
    metadata: { keys: Object.keys(values), currency, exponent, taxRate },
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
  revalidatePath("/");
  revalidatePath("/admin/settings");
  redirect("/admin/settings?success=Storefront%20settings%20saved.");
}

export async function savePromotionAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.settingsManage);
  const idRaw = formString(formData, "id");
  const id = idRaw && idRaw !== "0" ? parsePositiveInt(idRaw) : 0;
  if (id === null) redirect("/admin/settings?error=Promotion%20not%20found.");
  if (id && !(await queryOne("SELECT id FROM promotions WHERE id = ?", [id]))) {
    redirect("/admin/settings?error=Promotion%20not%20found.");
  }
  const title = formString(formData, "title").slice(0, 160);
  const eyebrow = formString(formData, "eyebrow").slice(0, 100);
  const subtitle = formString(formData, "subtitle").slice(0, 500);
  const ctaLabel = formString(formData, "ctaLabel").slice(0, 80) || "SHOP OFFER";
  const ctaHref = formString(formData, "ctaHref") || "/store";
  const startsAt = normalizeDateTimeLocal(formString(formData, "startsAt"));
  const endsAt = normalizeDateTimeLocal(formString(formData, "endsAt"));
  const isActive = formChecked(formData, "isActive") ? 1 : 0;
  const sortRaw = Number(formString(formData, "sortOrder") || "0");
  const sortOrder = Number.isFinite(sortRaw) ? Math.max(-9999, Math.min(9999, Math.trunc(sortRaw))) : 0;
  if (!title) redirect("/admin/settings?error=Promotion%20title%20is%20required.");
  if (!isSafeInternalPath(ctaHref)) redirect("/admin/settings?error=Promotion%20link%20must%20be%20an%20internal%20path.");
  if (startsAt && endsAt && endsAt <= startsAt) redirect("/admin/settings?error=Promotion%20end%20must%20be%20after%20its%20start.");

  let uploaded: string | null = null;
  const fileValue = formData.get("imageFile");
  try {
    uploaded = await saveUploadedImage(fileValue instanceof File ? fileValue : null);
  } catch (error) {
    redirect(`/admin/settings?error=${encodeURIComponent(error instanceof Error ? error.message : "Image upload failed.")}`);
  }
  const rawImageUrl = formString(formData, "imageUrl");
  const validatedImageUrl = rawImageUrl ? safeImageUrl(rawImageUrl) : null;
  if (!uploaded && rawImageUrl && !validatedImageUrl) {
    redirect("/admin/settings?error=Enter%20a%20valid%20promotion%20image%20URL.");
  }
  const imageUrl = uploaded || validatedImageUrl;
  const meta = await getClientMeta();

  await transaction(async () => {
    let promotionId = id;
    if (id) {
      await execute(
        `UPDATE promotions SET eyebrow=?, title=?, subtitle=?, image_url=?, cta_label=?,
         cta_href=?, starts_at=?, ends_at=?, is_active=?, sort_order=?, updated_at=NOW() WHERE id=?`,
        [eyebrow, title, subtitle, imageUrl, ctaLabel, ctaHref, startsAt, endsAt, isActive, sortOrder, id],
      );
    } else {
      const result = await execute(
        `INSERT INTO promotions (eyebrow, title, subtitle, image_url, cta_label, cta_href, starts_at, ends_at, is_active, sort_order)
         VALUES (?,?,?,?,?,?,?,?,?,?)
         RETURNING id`,
        [eyebrow, title, subtitle, imageUrl, ctaLabel, ctaHref, startsAt, endsAt, isActive, sortOrder],
      );
      promotionId = result.lastInsertRowid;
    }
    await recordAudit({
      actorId: actor.id,
      action: id ? "promotion.updated" : "promotion.created",
      entityType: "promotion",
      entityId: promotionId,
      metadata: { title, isActive, startsAt, endsAt },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  revalidatePath("/");
  revalidatePath("/deals");
  revalidatePath("/admin/settings");
  redirect("/admin/settings?success=Promotion%20saved.");
}

export async function deletePromotionAction(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.settingsManage);
  const id = parsePositiveInt(formData.get("id"));
  if (!id) redirect("/admin/settings?error=Promotion%20not%20found.");
  const promo = await queryOne<{ title: string }>("SELECT title FROM promotions WHERE id = ?", [id]);
  if (!promo) redirect("/admin/settings?error=Promotion%20not%20found.");
  const meta = await getClientMeta();
  await transaction(async () => {
    await execute("DELETE FROM promotions WHERE id = ?", [id]);
    await recordAudit({
      actorId: actor.id,
      action: "promotion.deleted",
      entityType: "promotion",
      entityId: id,
      metadata: { title: promo.title },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  revalidatePath("/");
  revalidatePath("/deals");
  revalidatePath("/admin/settings");
  redirect("/admin/settings?success=Promotion%20deleted.");
}

export async function saveGlobalSettingsAction(formData: FormData) {
  const actor = await requireSuperAdmin();
  const maintenance = formChecked(formData, "maintenanceMode") ? "true" : "false";
  const maintenanceMessage = formString(formData, "maintenanceMessage").slice(0, 1000);
  const globalNotification = formString(formData, "globalNotification").slice(0, 300);
  const meta = await getClientMeta();
  const toggledProviders: { slug: string; enabled: boolean }[] = [];

  await transaction(async () => {
    await updateSettings(
      {
        maintenance_mode: maintenance,
        maintenance_message: maintenanceMessage,
        global_notification: globalNotification,
      },
      actor.id,
    );
    const providers = await queryAll<{ slug: string; is_manual: number; credentials_configured: number; is_enabled: number }>(
      "SELECT slug, is_manual, credentials_configured, is_enabled FROM payment_providers",
    );
    for (const provider of providers) {
      const desired = formChecked(formData, `provider_${provider.slug}`) ? 1 : 0;
      if (desired && !provider.is_manual && !provider.credentials_configured) continue;
      if (desired !== provider.is_enabled) {
        await execute("UPDATE payment_providers SET is_enabled = ?, updated_at = NOW() WHERE slug = ?", [desired, provider.slug]);
        toggledProviders.push({ slug: provider.slug, enabled: desired === 1 });
      }
    }
    await recordAudit({
      actorId: actor.id,
      action: "settings.global.updated",
      entityType: "settings",
      entityId: "global",
      metadata: { maintenanceMode: maintenance, toggledProviders },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  revalidatePath("/");
  revalidatePath("/superadmin/settings");
  redirect("/superadmin/settings?success=Global%20settings%20saved.");
}

export async function saveSecuritySettingsAction(formData: FormData) {
  const actor = await requireSuperAdmin();
  const sessionRaw = Number(formString(formData, "sessionHours") || "168");
  const thresholdRaw = Number(formString(formData, "lockoutThreshold") || "8");
  const minutesRaw = Number(formString(formData, "lockoutMinutes") || "15");
  const sessionHours = Number.isFinite(sessionRaw) ? Math.max(1, Math.min(720, Math.trunc(sessionRaw))) : 168;
  const lockoutThreshold = Number.isFinite(thresholdRaw) ? Math.max(3, Math.min(50, Math.trunc(thresholdRaw))) : 8;
  const lockoutMinutes = Number.isFinite(minutesRaw) ? Math.max(1, Math.min(1440, Math.trunc(minutesRaw))) : 15;
  const emailVerification = formChecked(formData, "emailVerificationRequired") ? "true" : "false";
  const meta = await getClientMeta();
  await transaction(async () => {
    await updateSettings(
      {
        session_hours: String(sessionHours),
        lockout_threshold: String(lockoutThreshold),
        lockout_minutes: String(lockoutMinutes),
        email_verification_required: emailVerification,
      },
      actor.id,
    );
    await recordAudit({
      actorId: actor.id,
      action: "security.settings.updated",
      entityType: "settings",
      entityId: "security",
      metadata: { sessionHours, lockoutThreshold, lockoutMinutes, emailVerification },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });
  revalidatePath("/superadmin/security");
  redirect("/superadmin/security?success=Security%20settings%20saved.");
}

export async function revokeSessionAction(formData: FormData) {
  const actor = await requireSuperAdmin();
  const sessionId = parsePositiveInt(formData.get("sessionId"));
  if (!sessionId) redirect("/superadmin/security?error=Session%20not%20found.");
  const session = await queryOne<{ user_id: number; email: string }>(
    "SELECT s.user_id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?",
    [sessionId],
  );
  if (!session) redirect("/superadmin/security?error=Session%20not%20found.");
  const meta = await getClientMeta();
  await execute("UPDATE sessions SET revoked_at = NOW() WHERE id = ?", [sessionId]);
  await recordAudit({
    actorId: actor.id,
    action: "security.session.revoked",
    entityType: "session",
    entityId: sessionId,
    metadata: { targetUserId: session.user_id, targetEmail: session.email },
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
  revalidatePath("/superadmin/security");
  redirect("/superadmin/security?success=Session%20revoked.");
}
