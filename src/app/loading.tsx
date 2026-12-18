export default function Loading() {
  return (
    <div style={{ display: "grid", placeItems: "center", minHeight: "60vh", color: "#9aa6c4", fontSize: 13 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ width: 18, height: 18, border: "2px solid rgba(244,246,255,.2)", borderTopColor: "#536dfe", borderRadius: "50%", animation: "spin 700ms linear infinite" }} />
        Loading NEXUS SHOP…
      </div>
    </div>
  );
}
