import { Logo } from "@/components/Logo";
import { Snowfall } from "@/components/Snowfall";
import { Snowflake } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-shell">
      <Snowfall />
      <aside className="auth-art">
        <div className="auth-aurora" aria-hidden="true" />
        <div className="auth-flakes" aria-hidden="true">
          <Snowflake className="auth-flake f1" size={72} strokeWidth={0.9} />
          <Snowflake className="auth-flake f2" size={38} strokeWidth={1} />
          <Snowflake className="auth-flake f3" size={90} strokeWidth={0.8} />
          <Snowflake className="auth-flake f4" size={44} strokeWidth={1} />
        </div>
        <Logo />
        <div className="art-copy">
          <span className="eyebrow">NEXUS SHOP ACCOUNT</span>
          <h2>YOUR GAME.<br />YOUR GEAR.<br />ONE NEXUS.</h2>
          <p>Track orders, keep your cart, open support tickets and manage your digital purchases in one place.</p>
        </div>
        <img className="art-mark" src="/brand/nexus-logo-transparent.png" alt="" width={220} height={220} />
      </aside>
      <div className="auth-panel">
        <div className="auth-card">{children}</div>
      </div>
    </div>
  );
}
