"use client";

import { CircleAlert, RotateCw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-2.5 font-serif text-[34px] leading-[1.04] tracking-[-0.012em] text-ink sm:text-[40px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2.5 max-w-2xl text-[14px] leading-relaxed text-muted">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export function ErrorState({
  title = "This view could not be loaded.",
  message,
  onRetry,
  className,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "surface-card flex flex-col items-center justify-center px-6 py-14 text-center",
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-full border border-[#f08372]/25 bg-[#f08372]/[0.08] text-[#f5a093]">
        <CircleAlert aria-hidden className="size-5" strokeWidth={1.8} />
      </span>
      <h2 className="mt-4 font-serif text-[26px] leading-tight text-ink">
        {title}
      </h2>
      <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-muted">
        {message}
      </p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-5">
          <RotateCw aria-hidden />
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-12 text-center",
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full border border-dashed border-line-strong bg-white/[0.025] text-muted">
        <Icon aria-hidden className="size-5" strokeWidth={1.6} />
      </span>
      <h3 className="mt-4 font-serif text-[25px] leading-tight text-ink">
        {title}
      </h3>
      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
