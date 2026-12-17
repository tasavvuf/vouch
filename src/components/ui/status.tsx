import {
  Ban,
  CircleCheck,
  CircleX,
  Clock3,
  FilePenLine,
  type LucideIcon,
} from "lucide-react";

import type { RequestStatus } from "@/lib/domain";
import { cn } from "@/lib/utils";

export interface StatusMeta {
  label: RequestStatus;
  shortLabel: string;
  icon: LucideIcon;
  dotClass: string;
  textClass: string;
  chipClass: string;
  columnClass: string;
  glowClass: string;
}

export const STATUS_META: Record<RequestStatus, StatusMeta> = {
  Draft: {
    label: "Draft",
    shortLabel: "Draft",
    icon: FilePenLine,
    dotClass: "bg-status-draft",
    textClass: "text-status-draft",
    chipClass:
      "border-status-draft/20 bg-status-draft/[0.09] text-status-draft",
    columnClass: "bg-status-draft",
    glowClass: "shadow-[inset_0_1px_0_rgba(163,171,184,0.25)]",
  },
  Submitted: {
    label: "Submitted",
    shortLabel: "In review",
    icon: Clock3,
    dotClass: "bg-status-submitted",
    textClass: "text-status-submitted",
    chipClass:
      "border-status-submitted/25 bg-status-submitted/[0.09] text-status-submitted",
    columnClass: "bg-status-submitted",
    glowClass: "shadow-[inset_0_1px_0_rgba(240,179,90,0.25)]",
  },
  Approved: {
    label: "Approved",
    shortLabel: "Approved",
    icon: CircleCheck,
    dotClass: "bg-status-approved",
    textClass: "text-status-approved",
    chipClass:
      "border-status-approved/25 bg-status-approved/[0.09] text-status-approved",
    columnClass: "bg-status-approved",
    glowClass: "shadow-[inset_0_1px_0_rgba(127,218,163,0.25)]",
  },
  Rejected: {
    label: "Rejected",
    shortLabel: "Rejected",
    icon: CircleX,
    dotClass: "bg-status-rejected",
    textClass: "text-status-rejected",
    chipClass:
      "border-status-rejected/25 bg-status-rejected/[0.09] text-status-rejected",
    columnClass: "bg-status-rejected",
    glowClass: "shadow-[inset_0_1px_0_rgba(240,131,114,0.25)]",
  },
  Cancelled: {
    label: "Cancelled",
    shortLabel: "Cancelled",
    icon: Ban,
    dotClass: "bg-status-cancelled",
    textClass: "text-status-cancelled",
    chipClass:
      "border-status-cancelled/25 bg-status-cancelled/[0.09] text-status-cancelled",
    columnClass: "bg-status-cancelled",
    glowClass: "shadow-[inset_0_1px_0_rgba(146,141,133,0.25)]",
  },
};

export function StatusBadge({
  status,
  size = "md",
  className,
}: {
  status: RequestStatus;
  size?: "sm" | "md";
  className?: string;
}) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border font-medium leading-none whitespace-nowrap",
        size === "sm"
          ? "h-5.5 px-2 text-[10.5px] [&_svg]:size-3"
          : "h-6.5 px-2.5 text-[11.5px] [&_svg]:size-3.5",
        meta.chipClass,
        className,
      )}
    >
      <Icon aria-hidden strokeWidth={2} />
      {meta.label}
    </span>
  );
}

export function StatusDot({
  status,
  pulse = false,
  className,
}: {
  status: RequestStatus;
  pulse?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-1.5 shrink-0 rounded-full",
        STATUS_META[status].dotClass,
        pulse && "pulse-dot",
        className,
      )}
    />
  );
}
