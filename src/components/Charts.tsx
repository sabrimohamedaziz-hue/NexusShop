export function BarChart({
  data,
  valueLabel = (value: number) => String(value),
}: {
  data: { label: string; value: number }[];
  valueLabel?: (value: number) => string;
}) {
  const max = Math.max(1, ...data.map((item) => item.value));
  return (
    <div className="bar-chart" role="img" aria-label="Bar chart">
      {data.map((item, index) => (
        <div className="bar-column" key={`${item.label}-${index}`} title={`${item.label}: ${valueLabel(item.value)}`}>
          <div className="bar" style={{ height: `${Math.max(3, (item.value / max) * 100)}%` }} />
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  );
}

export function HorizontalBars({
  data,
  emptyLabel = "No data yet",
}: {
  data: { label: string; value: number; display: string }[];
  emptyLabel?: string;
}) {
  if (data.length === 0) return <p className="muted tiny">{emptyLabel}</p>;
  const max = Math.max(1, ...data.map((item) => item.value));
  return (
    <div className="hbar-list">
      {data.map((item) => (
        <div className="hbar-row" key={item.label}>
          <span className="name" title={item.label}>{item.label}</span>
          <div className="hbar-track"><div className="hbar-fill" style={{ width: `${Math.max(2, (item.value / max) * 100)}%` }} /></div>
          <span className="value">{item.display}</span>
        </div>
      ))}
    </div>
  );
}

const DONUT_COLORS = ["#536DFE", "#895BFF", "#31D0AA", "#F4B860", "#FF6B81", "#7C90FF", "#A985FF", "#6F7B99"];

export function DonutChart({
  data,
  centerLabel,
  centerValue,
}: {
  data: { label: string; value: number }[];
  centerLabel: string;
  centerValue: string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  let cursor = 0;
  const segments = data.map((item, index) => {
    const start = cursor;
    const size = total > 0 ? (item.value / total) * 100 : 0;
    cursor += size;
    return `${DONUT_COLORS[index % DONUT_COLORS.length]} ${start}% ${cursor}%`;
  });
  const background = total > 0 ? `conic-gradient(${segments.join(",")})` : "rgba(244,246,255,.08)";

  return (
    <div className="donut-wrap">
      <div className="donut" style={{ background }}>
        <div className="donut-center">
          <div>
            <strong>{centerValue}</strong>
            <span>{centerLabel}</span>
          </div>
        </div>
      </div>
      <div className="legend">
        {data.map((item, index) => (
          <div className="legend-item" key={item.label}>
            <span className="legend-dot" style={{ background: DONUT_COLORS[index % DONUT_COLORS.length] }} />
            <span style={{ flex: 1 }}>{item.label}</span>
            <strong style={{ color: "var(--ice)" }}>{item.value}</strong>
          </div>
        ))}
        {data.length === 0 && <span className="muted tiny">No data yet</span>}
      </div>
    </div>
  );
}
