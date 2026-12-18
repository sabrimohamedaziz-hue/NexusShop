import Link from "next/link";
import { Gamepad2, ShieldCheck, FileText, HeartHandshake } from "lucide-react";

export const metadata = { title: "About Us" };

export default function AboutPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Home</Link><span className="sep">/</span><span>About</span></div>
          <span className="eyebrow" style={{ display: "block", marginTop: 18 }}>THE NEXUS STORY</span>
          <h1>Built for players who read the fine print.</h1>
          <p>NEXUS SHOP is an independent digital gaming retailer for subscriptions, gift cards and digital products.</p>
        </div>
      </section>

      <section className="section-sm">
        <div className="container split">
          <div className="stack" style={{ gap: 26 }}>
            <div>
              <span className="kicker-line">WHAT WE DO</span>
              <h2 style={{ marginTop: 12, fontSize: 32 }}>Digital goods, clearly explained.</h2>
              <p className="muted" style={{ marginTop: 14 }}>
                We focus on a simple idea: a digital store should tell you exactly what you are buying, what it costs, where it works and how it arrives. No mystery fees, fake countdowns or invented ratings.
              </p>
              <p className="muted" style={{ marginTop: 12 }}>
                Our catalog is managed by administrators, orders are tracked in a real database, and every customer sees only their own order history.
              </p>
            </div>
            <div>
              <span className="kicker-line">FOUNDERS</span>
              <h2 style={{ marginTop: 12, fontSize: 32 }}>Founded by Ahmed Jarray &amp; Mohamed Aziz Sabri.</h2>
              <p className="muted" style={{ marginTop: 14 }}>
                NEXUS SHOP was founded by Ahmed Jarray and Mohamed Aziz Sabri to make buying digital gaming products simple, transparent and reliable.
              </p>
            </div>
            <div className="grid-2">
              <div className="panel panel-pad">
                <ShieldCheck size={20} style={{ color: "var(--blue-bright)" }} />
                <h3 style={{ marginTop: 14, fontSize: 16 }}>Security first</h3>
                <p className="muted tiny" style={{ marginTop: 6 }}>Hashed passwords, server-side sessions, role-based access and an append-only audit trail.</p>
              </div>
              <div className="panel panel-pad">
                <FileText size={20} style={{ color: "var(--purple-bright)" }} />
                <h3 style={{ marginTop: 14, fontSize: 16 }}>Honest listings</h3>
                <p className="muted tiny" style={{ marginTop: 6 }}>Eligibility, region and delivery conditions are shown up front. Discounts only appear when configured.</p>
              </div>
              <div className="panel panel-pad">
                <HeartHandshake size={20} style={{ color: "var(--success)" }} />
                <h3 style={{ marginTop: 14, fontSize: 16 }}>Real support</h3>
                <p className="muted tiny" style={{ marginTop: 6 }}>Ticket history, staff replies and status tracking keep the conversation in one place.</p>
              </div>
              <div className="panel panel-pad">
                <Gamepad2 size={20} style={{ color: "var(--warning)" }} />
                <h3 style={{ marginTop: 14, fontSize: 16 }}>No account sales</h3>
                <p className="muted tiny" style={{ marginTop: 6 }}>We never buy, sell or transfer gaming accounts. You keep control of your own account.</p>
              </div>
            </div>
          </div>
          <aside className="stack">
            <div className="promo" style={{ display: "block" }}>
              <div className="promo-copy" style={{ padding: 30 }}>
                <span className="eyebrow purple">OUR PRINCIPLE</span>
                <h2 style={{ fontSize: 30, marginTop: 10 }}>LEVEL UP YOUR GAME.</h2>
                <p style={{ fontSize: 13 }}>A better store starts with better information.</p>
                <Link href="/store" className="btn btn-primary" style={{ marginTop: 20 }}>Explore the store</Link>
              </div>
            </div>
            <div className="panel panel-pad">
              <span className="badge purple">Independent retailer</span>
              <p className="muted tiny" style={{ marginTop: 12 }}>
                NEXUS SHOP is not an official partner of Epic Games, Fortnite, PlayStation, Xbox or other publishers unless expressly stated. All trademarks belong to their owners.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
