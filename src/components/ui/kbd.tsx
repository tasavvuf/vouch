import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Kbd({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border border-line-strong bg-white/[0.04] px-1.5 font-mono text-[10px] font-medium leading-none text-muted",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
