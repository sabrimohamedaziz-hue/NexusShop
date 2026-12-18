import Link from "next/link";
import { StoreFooter, StoreHeader } from "@/components/StoreChrome";
import { Logo } from "@/components/Logo";
import { RevealController } from "@/components/RevealController";
import { Snowfall } from "@/components/Snowfall";
import { CartExperience } from "@/components/CartExperience";
import { CartFeedback } from "@/components/CartFeedback";
import { NavigationProgress } from "@/components/NavigationProgress";
import { SpotlightAura } from "@/components/SpotlightAura";
import { getCurrentUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const maintenance = (await getSetting("maintenance_mode")) === "true";
  const user = await getCurrentUser();
  if (maintenance && (!user || user.roles.length === 0)) {
    const maintenanceMessage = await getSetting(
      "maintenance_message",
      "NEXUS SHOP is temporarily unavailable for maintenance.",
    );
    const contactEmail = await getSetting("contact_email");
    const supportEmail = await getSetting("support_email", contactEmail);
    return (
      <div className="maintenance-screen">
        <div className="maintenance-card">
          <Logo />
          <span className="eyebrow" style={{ display: "block", marginTop: 36 }}>SYSTEM UPDATE</span>
          <h1>LEVEL UP<br />IN A MOMENT.</h1>
          <p>{maintenanceMessage}</p>
          <div className="hero-actions" style={{ marginTop: 28 }}>
            <Link href="/login" className="btn btn-secondary">Customer login</Link>
            <Link href="/admin/login" className="btn btn-ghost">Staff access</Link>
          </div>
          <p className="tiny muted" style={{ marginTop: 26 }}>
            Support: <a className="link" href={`mailto:${supportEmail}`}>{supportEmail || "support"}</a>
          </p>
        </div>
      </div>
    );
  }
  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html: "document.documentElement.classList.add('reveal-ready');",
        }}
      />
      <RevealController />
      <SpotlightAura />
      <NavigationProgress />
      <Snowfall />
      <StoreHeader />
      <main>{children}</main>
      <StoreFooter />
      <CartExperience />
      <CartFeedback />
    </>
  );
}
