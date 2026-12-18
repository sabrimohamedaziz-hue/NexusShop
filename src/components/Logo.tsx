import Link from "next/link";

function SantaHat() {
  return (
    <svg className="brand-hat" viewBox="0 0 64 56" aria-hidden="true" focusable="false">
      <path
        d="M8 43 C6 29 13 13 27 8 C34 5 41 7 42 14 C43 21 45 25 52 23 C46 33 36 40 24 44 Z"
        fill="#e3263f"
      />
      <path
        d="M13 31 C15 21 21 13 30 10"
        fill="none"
        stroke="rgba(255, 255, 255, 0.35)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M42 14 C43 21 45 25 52 23 C49 27 45 28 41 27 C39 24 40 19 42 14 Z"
        fill="#a1122a"
        opacity="0.55"
      />
      <rect
        x="3"
        y="39"
        width="41"
        height="12"
        rx="6"
        transform="rotate(-7 24 45)"
        fill="#f6faff"
      />
      <path
        d="M7 47.5 H39"
        transform="rotate(-7 24 45)"
        stroke="#cfdff2"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.8"
      />
      <circle cx="52" cy="27" r="7.5" fill="#eef5ff" />
      <circle cx="49.5" cy="24.5" r="3" fill="#ffffff" />
    </svg>
  );
}

export function Logo({
  compact = false,
  href = "/",
  src = "/brand/nexus-logo-transparent.png",
}: {
  compact?: boolean;
  href?: string;
  src?: string;
}) {
  return (
    <Link href={href} className="brand">
      <span className="brand-mark-wrap">
        <img
          src={src}
          alt=""
          width={38}
          height={38}
          className="brand-mark"
        />
        <SantaHat />
      </span>
      {!compact && (
        <span className="brand-word">
          <strong>NEXUS SHOP</strong>
          <span>LEVEL UP YOUR GAME.</span>
        </span>
      )}
      <span className="sr-only">NEXUS SHOP home</span>
    </Link>
  );
}
