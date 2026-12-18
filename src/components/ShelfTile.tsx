import Link from "next/link";
import { ArrowRight, Snowflake } from "lucide-react";

export function ShelfTile({
  lead = true,
  revealDelay = 0,
}: {
  lead?: boolean;
  revealDelay?: number;
}) {
  return (
    <div
      className={`shelf-tile${lead ? " shelf-tile--lead" : " shelf-tile--extra"}`}
      data-reveal
      style={{ "--reveal-delay": `${revealDelay}ms` } as React.CSSProperties}
    >
      <span className="shelf-tile-icon" aria-hidden="true">
        <Snowflake size={20} strokeWidth={1.2} />
      </span>
      <strong>Fresh drops are thawing soon</strong>
      <span>New subscriptions, gift cards and digital goods land here as they are added.</span>
      <Link href="/categories" className="shelf-tile-link">
        Browse categories <ArrowRight size={13} />
      </Link>
    </div>
  );
}

export function shelfFill(count: number, rowSize = 4) {
  return Math.max(0, Math.min(3, rowSize - count));
}
