import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-[13.5px] font-medium tracking-[-0.005em] transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-200 ease-out select-none disabled:pointer-events-none disabled:opacity-45 active:scale-[0.985] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-accent-ink shadow-[0_10px_28px_-14px_rgba(214,242,107,0.65)] hover:bg-[#e2fa80]",
        secondary:
          "border border-line-strong bg-white/[0.055] text-ink hover:border-white/20 hover:bg-white/[0.09]",
        outline:
          "border border-line-strong bg-transparent text-ink-soft hover:border-white/25 hover:bg-white/[0.04] hover:text-ink",
        ghost: "text-muted hover:bg-white/[0.055] hover:text-ink",
        danger:
          "border border-[#f08372]/25 bg-[#f08372]/[0.07] text-[#f5a093] hover:border-[#f08372]/45 hover:bg-[#f08372]/[0.13]",
        dangerSolid:
          "bg-[#f08372] text-[#1c0d0a] hover:bg-[#f79a8b] shadow-[0_10px_28px_-14px_rgba(240,131,114,0.6)]",
      },
      size: {
        sm: "h-8 px-3 text-[12.5px] [&_svg]:size-3.5",
        md: "h-10 px-4 [&_svg]:size-4",
        lg: "h-11 px-5 text-sm [&_svg]:size-4",
        icon: "size-10 p-0 [&_svg]:size-4",
        iconSm: "size-8 p-0 [&_svg]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
