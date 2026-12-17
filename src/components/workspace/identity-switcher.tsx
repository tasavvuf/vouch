"use client";

import { Check, ChevronsUpDown, LoaderCircle } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import { Avatar } from "@/components/ui/avatar";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { cn } from "@/lib/utils";

export function IdentitySwitcher({
  variant = "sidebar",
  className,
}: {
  variant?: "sidebar" | "compact";
  className?: string;
}) {
  const { user, users, usersPending, session, switchIdentity, switchingUserId } =
    useWorkspace();

  const handleSelect = (userId: string) => {
    if (userId === user.id || switchIdentity.isPending) return;
    switchIdentity.mutate(userId);
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        {variant === "sidebar" ? (
          <button
            type="button"
            aria-label={`Demo identity: ${user.name}, ${user.role}. Switch identity.`}
            className={cn(
              "group flex w-full items-center gap-3 rounded-[14px] border border-line bg-white/[0.028] p-2.5 text-left transition-[background-color,border-color] duration-200 hover:border-line-strong hover:bg-white/[0.055] data-[state=open]:border-line-strong data-[state=open]:bg-white/[0.06]",
              className,
            )}
          >
            <span className="relative">
              <Avatar user={user} size="md" />
              <span
                aria-hidden
                className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-[#0b0c0e] bg-accent"
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium tracking-[-0.01em] text-ink">
                {user.name}
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-muted">
                {user.role} · {user.title}
              </span>
            </span>
            {switchingUserId ? (
              <LoaderCircle
                aria-hidden
                className="size-3.5 animate-spin-slow text-muted"
              />
            ) : (
              <ChevronsUpDown
                aria-hidden
                className="size-3.5 shrink-0 text-faint transition-colors group-hover:text-muted"
              />
            )}
          </button>
        ) : (
          <button
            type="button"
            aria-label={`Demo identity: ${user.name}, ${user.role}. Switch identity.`}
            className={cn(
              "inline-flex size-10 items-center justify-center rounded-full border border-line bg-white/[0.035] transition-colors hover:border-line-strong hover:bg-white/[0.06] data-[state=open]:border-line-strong data-[state=open]:bg-white/[0.07]",
              className,
            )}
          >
            {switchingUserId ? (
              <LoaderCircle
                aria-hidden
                className="size-4 animate-spin-slow text-muted"
              />
            ) : (
              <Avatar user={user} size="sm" />
            )}
          </button>
        )}
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={variant === "compact" ? "end" : "start"}
          side={variant === "compact" ? "bottom" : "top"}
          sideOffset={10}
          collisionPadding={12}
          className="popover-motion z-[70] w-[302px] rounded-[18px] border border-line-strong bg-[#121416] p-2 shadow-[0_28px_80px_-16px_rgba(0,0,0,0.8)] focus:outline-none"
        >
          <div className="px-2.5 pt-2 pb-2">
            <DropdownMenu.Label className="eyebrow block !text-[10px]">
              Demo identities
            </DropdownMenu.Label>
            <p className="mt-1 text-[11.5px] leading-relaxed text-faint">
              Switch roles to test the workflow. Permissions are enforced by the
              API, not the interface.
            </p>
          </div>

          <DropdownMenu.RadioGroup
            value={user.id}
            onValueChange={handleSelect}
            className="space-y-0.5"
          >
            {(usersPending ? [user] : users).map((identity) => {
              const active = identity.id === user.id;
              const pending = switchingUserId === identity.id;

              return (
                <DropdownMenu.RadioItem
                  key={identity.id}
                  value={identity.id}
                  disabled={switchIdentity.isPending}
                  className="group relative flex w-full cursor-pointer items-center gap-3 rounded-[12px] px-2.5 py-2.5 text-left outline-none transition-colors data-[disabled]:cursor-default data-[highlighted]:bg-white/[0.055] data-[state=checked]:bg-white/[0.05]"
                >
                  <Avatar user={identity} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[13px] font-medium text-ink">
                        {identity.name}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-1.5 py-px font-mono text-[9px] tracking-[0.08em] uppercase",
                          identity.role === "Reviewer"
                            ? "border-accent/25 bg-accent/10 text-accent"
                            : "border-white/10 bg-white/[0.04] text-muted",
                        )}
                      >
                        {identity.role}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-muted">
                      {identity.title}
                    </span>
                  </span>
                  <span className="flex size-5 shrink-0 items-center justify-center">
                    {pending ? (
                      <LoaderCircle
                        aria-hidden
                        className="size-3.5 animate-spin-slow text-muted"
                      />
                    ) : active ? (
                      <Check
                        aria-hidden
                        className="size-4 text-accent"
                        strokeWidth={2.2}
                      />
                    ) : null}
                  </span>
                </DropdownMenu.RadioItem>
              );
            })}
          </DropdownMenu.RadioGroup>

          <div className="mt-2 flex items-center justify-between border-t border-line px-2.5 pt-2.5 pb-1">
            <span className="font-mono text-[10px] tracking-[0.08em] text-faint uppercase">
              Demo session
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10.5px] text-faint">
              <span
                aria-hidden
                className="size-1.5 rounded-full bg-accent/80"
              />
              {session.storage === "postgres" ? "Saved to Postgres" : "Local memory"}
            </span>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
