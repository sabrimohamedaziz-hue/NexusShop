import Link from "next/link";
import { HelpCircle, ArrowRight } from "lucide-react";

export const metadata = { title: "FAQ" };

const faqs = [
  {
    q: "How are digital products delivered?",
    a: "Delivery depends on the product. Each product page says whether fulfilment is manual or automatic. Manual orders are reviewed and fulfilled by our team; automatic delivery only runs when verified stock and an integration are configured. Never share your game account password with us.",
  },
  {
    q: "Which payment methods can I use?",
    a: "Only payment methods enabled by the store administrator appear at checkout. External card providers are not claimed unless their real credentials and provider configuration have been supplied. Manual bank transfer orders stay pending until an administrator verifies the payment.",
  },
  {
    q: "What happens after I place an order?",
    a: "You receive an order number and can follow it in My Orders. The status moves through Pending Payment, Payment Verification, Paid, Processing, Ready for Delivery and Completed as applicable. You can submit a payment reference from the order page.",
  },
  {
    q: "Can I get a refund?",
    a: "Digital goods have limitations once delivered. See the refund policy for the full conditions. If a delivery is invalid or we failed to deliver, contact support with your order number instead of using the code.",
  },
  {
    q: "Is Fortnite Crew automatically activated?",
    a: "No. We do not claim automatic activation. Fortnite Crew eligibility, region, platform, billing, renewal and included benefits are controlled by Epic Games. Check the official Epic Games terms for your account before buying. Fulfilment is manual unless a verified integration is configured.",
  },
  {
    q: "Do you sell gaming accounts?",
    a: "No. NEXUS SHOP does not buy, sell or transfer gaming accounts. Products are subscriptions, gift cards, codes or other digital goods.",
  },
  {
    q: "Why do you ask for platform and region?",
    a: "Digital products can be region-locked or account-restricted. Checking eligibility before purchase prevents failed deliveries and disappointment. If you are unsure, contact support first.",
  },
  {
    q: "How do I get help?",
    a: "Use the Contact page to open a ticket, or sign in and use Support Tickets in your account. Keep your order number handy.",
  },
];

export default function FaqPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Home</Link><span className="sep">/</span><span>FAQ</span></div>
          <h1 style={{ marginTop: 12 }}>Frequently asked questions</h1>
          <p>Straight answers about digital delivery, payments, eligibility and refunds.</p>
        </div>
      </section>
      <section className="section-sm">
        <div className="container container-narrow">
          <div className="detail-sections" style={{ marginTop: 0 }}>
            {faqs.map((faq) => (
              <details className="detail-section" key={faq.q}>
                <summary>{faq.q}</summary>
                <div className="detail-body">{faq.a}</div>
              </details>
            ))}
          </div>
          <div className="panel panel-pad" style={{ marginTop: 24, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div className="row">
              <HelpCircle size={20} style={{ color: "var(--blue-bright)" }} />
              <div>
                <strong style={{ fontSize: 14 }}>Still need help?</strong>
                <p className="muted tiny">Open a ticket and our team will take a look.</p>
              </div>
            </div>
            <Link href="/contact" className="btn btn-primary">Contact support <ArrowRight size={14} /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
