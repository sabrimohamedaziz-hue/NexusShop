export function StoreLoading() {
  return (
    <div className="container store-loading" aria-busy="true" aria-label="Loading page">
      <div className="skeleton skeleton-line" style={{ width: 140, height: 12 }} />
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-line" style={{ width: "min(520px, 82%)", height: 14 }} />
      <div className="product-grid" style={{ marginTop: 36 }}>
        {[0, 1, 2, 3].map((item) => (
          <div className="skeleton-card" key={item}>
            <div className="skeleton skeleton-media" />
            <div className="skeleton skeleton-line" style={{ width: "38%", height: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: "86%", height: 17 }} />
            <div className="skeleton skeleton-line" style={{ width: "64%" }} />
            <div className="skeleton skeleton-line" style={{ width: "46%", height: 24, marginTop: "auto" }} />
          </div>
        ))}
      </div>
    </div>
  );
}
