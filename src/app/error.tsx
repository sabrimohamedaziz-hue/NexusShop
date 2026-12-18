"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div style={{ display: "grid", placeItems: "center", minHeight: "100vh", padding: 24, background: "#101522", color: "#f4f6ff", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 560, padding: 36, border: "1px solid rgba(244,246,255,.15)", borderRadius: 20, background: "rgba(23,30,48,.7)" }}>
        <div style={{ color: "#7c90ff", fontSize: 11, letterSpacing: ".18em", textTransform: "uppercase" }}>NEXUS SHOP</div>
        <h1 style={{ margin: "12px 0 10px", fontSize: 36, letterSpacing: "-.03em" }}>Something glitched.</h1>
        <p style={{ margin: 0, color: "#9aa6c4", fontSize: 14 }}>
          An unexpected error interrupted this page. Nothing was charged from this screen. Try again or head back to the store.
        </p>
        {error.digest && <p style={{ marginTop: 10, color: "#6f7b99", fontSize: 11 }}>Reference: {error.digest}</p>}
        <div style={{ display: "flex", gap: 10, marginTop: 22, flexWrap: "wrap" }}>
          <button onClick={reset} style={{ padding: "10px 18px", border: 0, borderRadius: 999, background: "linear-gradient(110deg,#536dfe,#895bff)", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Try again</button>
          <a href="/" style={{ padding: "10px 18px", border: "1px solid rgba(244,246,255,.18)", borderRadius: 999, color: "#f4f6ff", textDecoration: "none", fontSize: 13 }}>Back to home</a>
        </div>
      </div>
    </div>
  );
}
