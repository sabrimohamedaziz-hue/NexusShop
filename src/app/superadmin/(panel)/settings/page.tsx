import Link from "next/link";
import { CreditCard, Globe2, Power, Settings2, ShieldAlert } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { saveGlobalSettingsAction } from "@/lib/actions/admin-settings";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Global Settings" };

type Provider = {
  id: number; slug: string; name: string; description: string | null;
  is_manual: number; is_enabled: number; credentials_configured: number;
};

export default async function GlobalSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const [settings, providers] = await Promise.all([
    getSettings(),
    queryAll<Provider>("SELECT * FROM payment_providers ORDER BY is_manual DESC, name"),
  ]);
  const maintenance = settings.maintenance_mode === "true";

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">GLOBAL CONFIGURATION</span>
          <h1>Global settings</h1>
          <p>Store availability and payment methods. These controls affect the whole platform.</p>
        </div>
        <div className="page-head-actions"><Link href="/admin/settings" className="btn btn-secondary btn-sm"><Settings2 size={13} /> Storefront settings</Link></div>
      </div>
      <Notice searchParams={params} />

      <form action={saveGlobalSettingsAction} className="form">
        <div className="panel">
          <div className="panel-head"><h2><Globe2 size={15} /> Website availability</h2><span className={`badge ${maintenance ? "warning" : "success"}`}>{maintenance ? "Maintenance mode" : "Live"}</span></div>
          <div className="panel-body">
            <div className="stack" style={{ gap: 18 }}>
              <label className="checkbox">
                <input type="checkbox" name="maintenanceMode" defaultChecked={maintenance} />
                <span><strong style={{ color: "var(--ice)" }}>Enable maintenance mode</strong><br />The customer storefront shows a maintenance message. Admin and Super Admin areas remain accessible.</span>
              </label>
              <div className="field">
                <label htmlFor="maintenanceMessage">Maintenance message</label>
                <textarea id="maintenanceMessage" name="maintenanceMessage" className="textarea" rows={3} defaultValue={settings.maintenance_message ?? ""} maxLength={1000} />
              </div>
              <div className="field">
                <label htmlFor="globalNotification">Global notification</label>
                <textarea id="globalNotification" name="globalNotification" aria-label="Global notification" className="textarea" rows={2} defaultValue={settings.global_notification ?? ""} maxLength={300} placeholder="Optional store-wide announcement" />
              </div>
              <div className="notice warning"><ShieldAlert size={15} /><span className="tiny">Checkout and storefront actions should be treated as unavailable during maintenance. Do not process orders while the store is in an inconsistent state.</span></div>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><h2><CreditCard size={15} /> Payment providers</h2><span className="badge neutral">Real providers require credentials</span></div>
          <div className="panel-body stack">
            {providers.map((provider) => {
              const canEnable = Boolean(provider.is_manual) || Boolean(provider.credentials_configured);
              return (
                <label className="checkbox" key={provider.id} style={{ padding: 12, border: "1px solid var(--line)", borderRadius: 9 }}>
                  <input type="checkbox" name={`provider_${provider.slug}`} defaultChecked={Boolean(provider.is_enabled)} disabled={!canEnable} />
                  <span style={{ flex: 1 }}>
                    <strong style={{ color: "var(--ice)" }}>{provider.name}</strong> {provider.is_enabled ? <span className="badge success">Enabled</span> : <span className="badge neutral">Disabled</span>}
                    <br /><span className="muted tiny">{provider.description || "No description."}</span>
                    <br /><span className="field-hint">{provider.is_manual ? "Manual verification method." : provider.credentials_configured ? "Provider credentials are configured." : "Cannot be enabled until provider credentials are supplied."}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="form-actions"><button className="btn btn-primary" type="submit"><Power size={14} /> SAVE GLOBAL SETTINGS</button></div>
      </form>
    </>
  );
}
