import Link from "next/link";
import { Mail, MessageSquareText, Clock3, ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { createSupportTicketAction } from "@/lib/actions/support";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Contact Us" };

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  const settings = await getSettings();
  const prefillOrder = typeof params.order === "string" ? params.order.trim().slice(0, 80) : "";

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Home</Link><span className="sep">/</span><span>Contact</span></div>
          <span className="eyebrow" style={{ display: "block", marginTop: 18 }}>WE ARE LISTENING</span>
          <h1>Contact NEXUS SHOP</h1>
          <p>Questions about a product, an order or eligibility? Open a support ticket and keep the reference number for follow-up.</p>
        </div>
      </section>

      <section className="section-sm">
        <div className="container split">
          <div className="panel panel-pad">
            <Notice searchParams={params} />
            <h2 style={{ fontSize: 24 }}>Open a support ticket</h2>
            <p className="muted tiny" style={{ marginTop: 6, marginBottom: 22 }}>
              Fields marked with an order reference help us answer faster, but you can leave it blank.
            </p>
            <form action={createSupportTicketAction} className="form">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="name">Your name</label>
                  <input id="name" name="name" className="input" defaultValue={user?.name ?? ""} required maxLength={120} />
                </div>
                <div className="field">
                  <label htmlFor="email">Email</label>
                  <input id="email" name="email" type="email" className="input" defaultValue={user?.email ?? ""} required maxLength={254} />
                </div>
                <div className="field">
                  <label htmlFor="subject">Subject</label>
                  <input id="subject" name="subject" className="input" required maxLength={180} placeholder="Order, eligibility, delivery…" />
                </div>
                <div className="field">
                  <label htmlFor="orderReference">Order number <span className="muted">(optional)</span></label>
                  <input id="orderReference" name="orderReference" className="input" defaultValue={prefillOrder} maxLength={80} placeholder="NX-…" />
                </div>
                <div className="field full">
                  <label htmlFor="message">Message</label>
                  <textarea id="message" name="message" className="textarea" rows={6} required maxLength={5000} placeholder="Tell us what you need help with. Never include passwords or full payment details." />
                </div>
              </div>
              <div className="form-actions">
                <button className="btn btn-primary" type="submit">SEND MESSAGE</button>
                {user && <Link href="/account/support" className="btn btn-ghost">My tickets</Link>}
              </div>
            </form>
          </div>

          <aside className="stack">
            <div className="panel panel-pad">
              <span className="icon" style={{ display: "grid", placeItems: "center", width: 38, height: 38, marginBottom: 14, borderRadius: 10, background: "rgba(83,109,254,.12)", color: "var(--blue-bright)" }}>
                <Mail size={18} />
              </span>
              <h3 style={{ fontSize: 16 }}>Email</h3>
              <p className="muted tiny" style={{ marginTop: 6 }}>Support contact</p>
              <a href={`mailto:${settings.support_email || settings.contact_email}`} className="link tiny" style={{ marginTop: 6, display: "inline-block" }}>
                {settings.support_email || settings.contact_email || "Configure a support email in settings"}
              </a>
            </div>
            <div className="panel panel-pad">
              <span className="icon" style={{ display: "grid", placeItems: "center", width: 38, height: 38, marginBottom: 14, borderRadius: 10, background: "rgba(137,91,255,.12)", color: "var(--purple-bright)" }}>
                <Clock3 size={18} />
              </span>
              <h3 style={{ fontSize: 16 }}>Response times</h3>
              <p className="muted tiny" style={{ marginTop: 6 }}>
                We do not promise 24/7 support. Your ticket is recorded and our team replies as soon as possible. Urgent payment or delivery issues should include your order number.
              </p>
            </div>
            <div className="panel panel-pad">
              <span className="icon" style={{ display: "grid", placeItems: "center", width: 38, height: 38, marginBottom: 14, borderRadius: 10, background: "rgba(49,208,170,.12)", color: "var(--success)" }}>
                <ShieldCheck size={18} />
              </span>
              <h3 style={{ fontSize: 16 }}>Stay safe</h3>
              <p className="muted tiny" style={{ marginTop: 6 }}>
                NEXUS SHOP will never ask for your Epic, PlayStation or Xbox password. Do not send passwords, CVVs or full card numbers in a support message.
              </p>
            </div>
            <div className="panel panel-pad">
              <MessageSquareText size={18} style={{ color: "var(--blue-bright)", marginBottom: 10 }} />
              <p className="muted tiny">
                Already have an account? <Link href="/account/support" className="link">Your tickets and conversation history</Link> live in your account.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
