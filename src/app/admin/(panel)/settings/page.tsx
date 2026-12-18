import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import {
  deletePromotionAction,
  savePromotionAction,
  saveStorefrontSettingsAction,
} from "@/lib/actions/admin-settings";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Store Settings" };

type Promotion = {
  id: number;
  eyebrow: string | null;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  cta_label: string;
  cta_href: string;
  starts_at: string | null;
  ends_at: string | null;
  is_active: number;
  sort_order: number;
};

function dateTimeInput(value: string | null) {
  return value ? value.replace(" ", "T").slice(0, 16) : "";
}

function PromotionFields({ promotion }: { promotion?: Promotion }) {
  return (
    <>
      {promotion && <input type="hidden" name="id" value={promotion.id} />}
      <div className="form-grid">
        <div className="field"><label>Eyebrow</label><input name="eyebrow" className="input" defaultValue={promotion?.eyebrow ?? ""} maxLength={100} aria-label="Eyebrow"/></div>
        <div className="field"><label>Title</label><input name="title" className="input" defaultValue={promotion?.title ?? ""} required maxLength={160} aria-label="Title"/></div>
        <div className="field full"><label>Subtitle</label><input name="subtitle" className="input" defaultValue={promotion?.subtitle ?? ""} maxLength={500} aria-label="Subtitle"/></div>
        <div className="field"><label>Image URL</label><input name="imageUrl" className="input" defaultValue={promotion?.image_url ?? ""} aria-label="Image URL"/></div>
        <div className="field"><label>Or upload image</label><input name="imageFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="input" aria-label="Or upload image"/></div>
        <div className="field"><label>CTA label</label><input name="ctaLabel" className="input" defaultValue={promotion?.cta_label ?? "SHOP OFFER"} maxLength={80} aria-label="CTA label"/></div>
        <div className="field"><label>CTA link</label><input name="ctaHref" className="input" defaultValue={promotion?.cta_href ?? "/store"} maxLength={300} aria-label="CTA link"/></div>
        <div className="field"><label>Starts at</label><input name="startsAt" type="datetime-local" className="input" defaultValue={dateTimeInput(promotion?.starts_at ?? null)} aria-label="Starts at"/></div>
        <div className="field"><label>Ends at</label><input name="endsAt" type="datetime-local" className="input" defaultValue={dateTimeInput(promotion?.ends_at ?? null)} aria-label="Ends at"/></div>
        <div className="field"><label>Sort order</label><input name="sortOrder" type="number" className="input" defaultValue={promotion?.sort_order ?? 0} aria-label="Sort order"/></div>
        <label className="checkbox full"><input type="checkbox" name="isActive" defaultChecked={promotion ? Boolean(promotion.is_active) : true} /> Promotion is active</label>
      </div>
    </>
  );
}

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.settingsManage);
  const params = await searchParams;
  const [settings, promotions] = await Promise.all([
    getSettings(),
    queryAll<Promotion>("SELECT * FROM promotions ORDER BY sort_order, id DESC"),
  ]);

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">CONFIGURATION</span>
          <h1>Store settings</h1>
          <p>Storefront content, currency, payments and customer policies. Changes are audit-recorded.</p>
        </div>
        <div className="page-head-actions"><Link href="/" className="btn btn-secondary btn-sm">Preview storefront</Link></div>
      </div>
      <Notice searchParams={params} />

      <form action={saveStorefrontSettingsAction} className="form" encType="multipart/form-data">
        <details className="detail-section" open>
          <summary>Store identity & contact</summary>
          <div className="detail-body">
            <div className="form-grid">
              <div className="field"><label>Store name</label><input name="storeName" className="input" defaultValue={settings.store_name ?? ""} maxLength={120} aria-label="Store name"/></div>
              <div className="field"><label>Tagline</label><input name="tagline" className="input" defaultValue={settings.tagline ?? ""} maxLength={180} aria-label="Tagline"/></div>
              <div className="field"><label>Logo URL</label><input name="logoUrl" className="input" defaultValue={settings.logo_url ?? ""} aria-label="Logo URL"/><small className="field-hint">Leave as the built-in mark or upload a replacement.</small></div>
              <div className="field"><label>Upload logo</label><input name="logoFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="input" aria-label="Upload logo"/></div>
              <div className="field"><label>Contact email</label><input name="contactEmail" type="email" className="input" defaultValue={settings.contact_email ?? ""} aria-label="Contact email"/></div>
              <div className="field"><label>Support email</label><input name="supportEmail" type="email" className="input" defaultValue={settings.support_email ?? ""} aria-label="Support email"/></div>
              <div className="field"><label>Phone</label><input name="phone" className="input" defaultValue={settings.phone ?? ""} aria-label="Phone"/></div>
              <div className="field"><label>Address</label><input name="address" className="input" defaultValue={settings.address ?? ""} aria-label="Address"/></div>
              <div className="field"><label>Instagram URL</label><input name="socialInstagram" className="input" defaultValue={settings.social_instagram ?? ""} aria-label="Instagram URL"/></div>
              <div className="field"><label>X URL</label><input name="socialX" className="input" defaultValue={settings.social_x ?? ""} aria-label="X URL"/></div>
              <div className="field"><label>TikTok URL</label><input name="socialTiktok" className="input" defaultValue={settings.social_tiktok ?? ""} aria-label="TikTok URL"/></div>
              <div className="field"><label>Discord URL</label><input name="socialDiscord" className="input" defaultValue={settings.social_discord ?? ""} aria-label="Discord URL"/></div>
            </div>
          </div>
        </details>

        <details className="detail-section">
          <summary>Currency & tax</summary>
          <div className="detail-body">
            <div className="form-grid">
              <div className="field"><label>Currency code</label><input name="currency" className="input" defaultValue={settings.currency ?? "TND"} maxLength={8} aria-label="Currency code"/></div>
              <div className="field"><label>Currency symbol</label><input name="currencySymbol" className="input" defaultValue={settings.currency_symbol ?? "DT"} maxLength={8} aria-label="Currency symbol"/></div>
              <div className="field"><label>Currency decimal exponent</label><select name="currencyExponent" className="select" defaultValue={settings.currency_exponent ?? "3"} aria-label="Currency decimal exponent"><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select><small className="field-hint">TND commonly uses 3 decimal places. All totals are stored as integer minor units.</small></div>
              <div className="field"><label>Tax rate (%)</label><input name="taxRate" className="input" inputMode="decimal" defaultValue={settings.tax_rate ?? "0"} aria-label="Tax rate (%)"/></div>
              <div className="field full"><label>Tax note</label><input name="taxNote" className="input" defaultValue={settings.tax_note ?? ""} maxLength={500} aria-label="Tax note"/></div>
            </div>
          </div>
        </details>

        <details className="detail-section">
          <summary>Homepage & announcement</summary>
          <div className="detail-body">
            <div className="form-grid">
              <div className="field full"><label>Announcement bar</label><input name="announcement" className="input" defaultValue={settings.announcement ?? ""} maxLength={300} aria-label="Announcement bar"/></div>
              <div className="field"><label>Hero eyebrow</label><input name="heroEyebrow" className="input" defaultValue={settings.hero_eyebrow ?? ""} maxLength={100} aria-label="Hero eyebrow"/></div>
              <div className="field"><label>Hero title</label><input name="heroTitle" className="input" defaultValue={settings.hero_title ?? ""} maxLength={160} aria-label="Hero title"/></div>
              <div className="field full"><label>Hero subtitle</label><input name="heroSubtitle" className="input" defaultValue={settings.hero_subtitle ?? ""} maxLength={400} aria-label="Hero subtitle"/></div>
              <div className="field"><label>Primary CTA label</label><input name="heroPrimaryLabel" className="input" defaultValue={settings.hero_primary_label ?? ""} maxLength={80} aria-label="Primary CTA label"/></div>
              <div className="field"><label>Primary CTA link</label><input name="heroPrimaryHref" className="input" defaultValue={settings.hero_primary_href ?? "/store"} maxLength={300} aria-label="Primary CTA link"/></div>
              <div className="field"><label>Secondary CTA label</label><input name="heroSecondaryLabel" className="input" defaultValue={settings.hero_secondary_label ?? ""} maxLength={80} aria-label="Secondary CTA label"/></div>
              <div className="field"><label>Secondary CTA link</label><input name="heroSecondaryHref" className="input" defaultValue={settings.hero_secondary_href ?? "/deals"} maxLength={300} aria-label="Secondary CTA link"/></div>
              <div className="field full"><label>Meta description</label><textarea name="metaDescription" className="textarea" rows={2} defaultValue={settings.meta_description ?? ""} maxLength={300} aria-label="Meta description"/></div>
            </div>
          </div>
        </details>

        <details className="detail-section">
          <summary>Payments & delivery information</summary>
          <div className="detail-body">
            <div className="form-grid">
              <div className="field full"><label>Delivery information</label><textarea name="deliveryInformation" className="textarea" rows={3} defaultValue={settings.delivery_information ?? ""} maxLength={3000} aria-label="Delivery information"/></div>
              <div className="field full"><label>Manual payment instructions</label><textarea name="paymentInstructions" className="textarea" rows={3} defaultValue={settings.payment_instructions ?? ""} maxLength={2000} aria-label="Manual payment instructions"/></div>
              <div className="field"><label>Bank name</label><input name="paymentBankName" className="input" defaultValue={settings.payment_bank_name ?? ""} aria-label="Bank name"/></div>
              <div className="field"><label>Account name</label><input name="paymentAccountName" className="input" defaultValue={settings.payment_account_name ?? ""} aria-label="Account name"/></div>
              <div className="field"><label>Account number / RIB</label><input name="paymentAccountNumber" className="input" defaultValue={settings.payment_account_number ?? ""} aria-label="Account number / RIB"/></div>
              <div className="field"><label>IBAN</label><input name="paymentIban" className="input" defaultValue={settings.payment_iban ?? ""} aria-label="IBAN"/></div>
            </div>
          </div>
        </details>

        <details className="detail-section">
          <summary>Customer policies</summary>
          <div className="detail-body">
            <div className="stack" style={{ gap: 18 }}>
              <div className="field"><label>Terms & conditions</label><textarea name="termsContent" className="textarea" rows={9} defaultValue={settings.terms_content ?? ""} maxLength={30000} aria-label="Terms & conditions"/></div>
              <div className="field"><label>Privacy policy</label><textarea name="privacyContent" className="textarea" rows={9} defaultValue={settings.privacy_content ?? ""} maxLength={30000} aria-label="Privacy policy"/></div>
              <div className="field"><label>Refund policy</label><textarea name="refundContent" className="textarea" rows={9} defaultValue={settings.refund_content ?? ""} maxLength={30000} aria-label="Refund policy"/></div>
            </div>
          </div>
        </details>

        <div className="form-actions"><button className="btn btn-primary" type="submit">SAVE STOREFRONT SETTINGS</button></div>
      </form>

      <div className="divider" style={{ margin: "32px 0" }} />

      <div className="page-head">
        <div><span className="eyebrow">MERCHANDISING</span><h2 style={{ fontSize: 28 }}>Promotional banners</h2><p>Set content, artwork, links and active dates. Only current offers appear on the storefront.</p></div>
      </div>

      <div className="grid-2">
        {promotions.map((promotion) => (
          <details className="detail-section" key={promotion.id}>
            <summary>
              <span className="row" style={{ gap: 8 }}>{promotion.title} {promotion.is_active ? <span className="badge success">Active</span> : <span className="badge danger">Off</span>}</span>
            </summary>
            <div className="detail-body">
              <form action={savePromotionAction} className="form" encType="multipart/form-data">
                <PromotionFields promotion={promotion} />
                <div className="row wrap">
                  <button className="btn btn-secondary btn-sm" type="submit">SAVE PROMOTION</button>
                </div>
              </form>
              <form action={deletePromotionAction} style={{ marginTop: 10 }}>
                <input type="hidden" name="id" value={promotion.id} />
                <button className="btn btn-danger btn-sm" type="submit">Delete promotion</button>
              </form>
            </div>
          </details>
        ))}
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <div className="panel-head"><h2>New promotion</h2></div>
        <div className="panel-body">
          <form action={savePromotionAction} className="form" encType="multipart/form-data">
            <PromotionFields />
            <button className="btn btn-primary" type="submit" style={{ alignSelf: "flex-start" }}>CREATE PROMOTION</button>
          </form>
        </div>
      </div>
    </>
  );
}
