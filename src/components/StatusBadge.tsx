import { statusTone } from "@/lib/format";

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const display = label ?? status.replaceAll("_", " ");
  return <span className={`badge ${statusTone(status)}`}>{display}</span>;
}

export function AvailabilityBadge({ availability }: { availability: string }) {
  const labels: Record<string, string> = {
    in_stock: "Available",
    out_of_stock: "Out of stock",
    preorder: "Pre-order",
    unavailable: "Unavailable",
  };
  return (
    <span className={`badge ${statusTone(availability)}`}>
      {labels[availability] ?? availability}
    </span>
  );
}
