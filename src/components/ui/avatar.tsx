import type { User } from "@/lib/domain";
import { cn, initials } from "@/lib/utils";

const TONES: Record<string, string> = {
  usr_maya:
    "bg-[#e8dccb]/12 text-[#eadfcf] ring-[#e8dccb]/20",
  usr_jonas:
    "bg-[#a9c4e8]/12 text-[#bfd4f0] ring-[#a9c4e8]/20",
  usr_amara:
    "bg-[#d6f26b]/12 text-[#e1f694] ring-[#d6f26b]/25",
};

const FALLBACK_TONES = [
  "bg-white/[0.07] text-ink-soft ring-white/15",
  "bg-[#e8dccb]/12 text-[#eadfcf] ring-[#e8dccb]/20",
  "bg-[#a9c4e8]/12 text-[#bfd4f0] ring-[#a9c4e8]/20",
];

function toneFor(userId: string): string {
  if (TONES[userId]) return TONES[userId];
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash + userId.charCodeAt(i)) % FALLBACK_TONES.length;
  }
  return FALLBACK_TONES[hash];
}

const SIZES = {
  xs: "size-5 text-[8.5px]",
  sm: "size-6 text-[9.5px]",
  md: "size-8 text-[11px]",
  lg: "size-10 text-[13px]",
  xl: "size-12 text-[15px]",
} as const;

export function Avatar({
  user,
  size = "md",
  className,
}: {
  user: Pick<User, "id" | "name">;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-mono font-medium tracking-[0.02em] ring-1 ring-inset",
        toneFor(user.id),
        SIZES[size],
        className,
      )}
    >
      {initials(user.name)}
    </span>
  );
}
