"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

type Props = {
  children: ReactNode;
  pendingLabel?: ReactNode;
  className?: string;
  disabled?: boolean;
  icon?: ReactNode;
};

export function PendingButton({
  children,
  pendingLabel = "PLEASE WAIT…",
  className = "btn btn-primary",
  disabled = false,
  icon,
}: Props) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      className={`${className}${pending ? " is-loading" : ""}`}
      disabled={disabled || pending}
      aria-busy={pending}
    >
      {pending ? <Loader2 size={15} className="spin-icon" /> : icon}
      {pending ? pendingLabel : children}
    </button>
  );
}
