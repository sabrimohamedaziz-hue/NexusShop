import Link from "next/link";
import { ArrowRight, Home, Snowflake } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Snowfall } from "@/components/Snowfall";

export default function NotFound() {
  return (
    <div className="lost-page">
      <Snowfall />
      <div className="lost-flakes" aria-hidden="true">
        <Snowflake className="lost-flake f1" size={64} strokeWidth={0.9} />
        <Snowflake className="lost-flake f2" size={34} strokeWidth={1} />
        <Snowflake className="lost-flake f3" size={88} strokeWidth={0.8} />
        <Snowflake className="lost-flake f4" size={40} strokeWidth={1} />
        <Snowflake className="lost-flake f5" size={52} strokeWidth={0.9} />
      </div>
      <div className="lost-card">
        <div className="lost-logo">
          <Logo />
        </div>
        <span className="lost-code" aria-hidden="true">404</span>
        <span className="eyebrow lost-eyebrow">
          <Snowflake size={12} aria-hidden="true" />
          SIGNAL LOST IN THE SNOW
        </span>
        <h1>THIS PAGE<br />LEFT THE LOBBY.</h1>
        <p>The page you tried to open does not exist, was moved, or is not available to your account.</p>
        <div className="hero-actions lost-actions">
          <Link href="/" className="btn btn-primary btn-lg">
            <Home size={15} /> Back to home
          </Link>
          <Link href="/store" className="btn btn-secondary btn-lg">
            Browse the store <ArrowRight size={15} />
          </Link>
        </div>
      </div>
      <svg className="lost-drift" viewBox="0 0 1440 160" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M0,96 C180,146 340,62 540,86 C740,110 860,30 1040,60 C1220,88 1340,48 1440,78 L1440,160 L0,160 Z"
          fill="rgba(178, 216, 255, 0.22)"
        />
        <path
          d="M0,124 C200,152 360,108 580,124 C800,140 960,92 1140,110 C1280,124 1380,112 1440,120 L1440,160 L0,160 Z"
          fill="#e8f3ff"
        />
      </svg>
    </div>
  );
}
