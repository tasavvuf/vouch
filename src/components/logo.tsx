import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-[9px] bg-accent text-accent-ink shadow-[0_0_0_1px_rgba(214,242,107,0.35),0_6px_18px_-8px_rgba(214,242,107,0.55)]",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-[17px]">
        <path
          d="M5.5 6.5 12 17l6.5-10.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function Logo({
  className,
  markClassName,
  wordClassName,
}: {
  className?: string;
  markClassName?: string;
  wordClassName?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className={markClassName} />
      <span
        className={cn(
          "font-serif text-[26px] leading-none tracking-[-0.01em] text-ink",
          wordClassName,
        )}
      >
        Vouch
      </span>
    </span>
  );
}
