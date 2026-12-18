import { useId } from "react";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  const gradientId = `emerald-momentum-${useId().replace(/:/g, "")}`;

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={cn("size-9 shrink-0", className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="9" y1="39" x2="40" y2="4" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--brand-emerald)" />
          <stop offset="1" stopColor="var(--brand-emerald-light)" />
        </linearGradient>
      </defs>
      <g
        stroke={`url(#${gradientId})`}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10 11v27" />
        <path d="M10 13h19l9-9" />
        <path d="M31 4h7v7" />
        <path d="M10 24.5h22" />
        <path d="M10 38h21" />
      </g>
    </svg>
  );
}

export function BrandLogo({
  className,
  markClassName = "",
  textClassName,
}: {
  className?: string;
  markClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <BrandMark className={markClassName} />
      <span className={cn("min-w-0 leading-tight", textClassName)}>
        <span className="block truncate font-display text-base font-bold">Coach Desk</span>
        <span className="block text-xs font-medium text-primary/70">Elevate Now</span>
      </span>
    </span>
  );
}
