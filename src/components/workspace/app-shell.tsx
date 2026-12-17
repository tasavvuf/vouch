"use client";

import { Dialog } from "radix-ui";
import {
  Columns3,
  LayoutGrid,
  List,
  Menu,
  Plus,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { CommandPalette } from "@/components/workspace/command-palette";
import { IdentitySwitcher } from "@/components/workspace/identity-switcher";
import { RequestDetailSheet } from "@/components/workspace/request-detail-sheet";
import { RequestDialog } from "@/components/workspace/request-dialog";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { cn } from "@/lib/utils";

const PAGE_LABELS: Record<string, string> = {
  "/": "Overview",
  "/board": "Board",
  "/requests": "Requests",
};

function useNavItems() {
  const { user } = useWorkspace();
  const isReviewer = user.role === "Reviewer";

  return [
    {
      href: "/",
      label: "Overview",
      icon: LayoutGrid,
    },
    {
      href: "/board",
      label: isReviewer ? "Review board" : "My board",
      icon: Columns3,
    },
    {
      href: "/requests",
      label: isReviewer ? "All requests" : "My requests",
      icon: List,
    },
  ];
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, requests, requestsPending, openCreateDialog } = useWorkspace();
  const pathname = usePathname();
  const navItems = useNavItems();

  const submittedCount = requests.filter(
    (request) => request.status === "Submitted",
  ).length;
  const draftCount = requests.filter(
    (request) => request.status === "Draft",
  ).length;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pt-6 pb-6">
        <Link
          href="/"
          onClick={onNavigate}
          aria-label="Vouch home"
          className="rounded-lg"
        >
          <Logo />
        </Link>
      </div>

      <div className="px-3">
        <p className="eyebrow px-3 pb-2.5 !text-[10px]">Workspace</p>
        <nav aria-label="Primary" className="space-y-1">
          {navItems.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            const badge =
              item.href === "/board" && !requestsPending
                ? user.role === "Reviewer"
                  ? submittedCount
                  : draftCount
                : null;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex h-10 items-center gap-3 rounded-[11px] px-3 text-[13.5px] transition-[background-color,color] duration-200",
                  active
                    ? "bg-white/[0.065] text-ink"
                    : "text-muted hover:bg-white/[0.035] hover:text-ink-soft",
                )}
              >
                {active ? (
                  <span
                    aria-hidden
                    className="absolute top-1/2 left-0 h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent"
                  />
                ) : null}
                <Icon
                  aria-hidden
                  className={cn(
                    "size-[17px] shrink-0 transition-colors",
                    active
                      ? "text-accent"
                      : "text-faint group-hover:text-muted",
                  )}
                  strokeWidth={1.8}
                />
                <span className="flex-1 truncate">{item.label}</span>
                {badge !== null && badge > 0 ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/[0.06] px-1.5 font-mono text-[10px] text-muted">
                    {badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-6 px-3">
        {user.role === "Creator" ? (
          <button
            type="button"
            onClick={() => {
              openCreateDialog();
              onNavigate?.();
            }}
            className="group flex w-full items-center gap-3 rounded-[13px] border border-dashed border-line-strong px-3 py-3 text-left transition-[border-color,background-color] duration-200 hover:border-accent/35 hover:bg-accent/[0.045]"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent transition-colors group-hover:bg-accent/15">
              <Plus aria-hidden className="size-4" strokeWidth={2} />
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-ink-soft group-hover:text-ink">
                New request
              </span>
              <span className="mt-0.5 block text-[11px] text-faint">
                Start a draft
              </span>
            </span>
          </button>
        ) : (
          <Link
            href="/board"
            onClick={onNavigate}
            className="group block rounded-[13px] border border-line bg-white/[0.022] px-3.5 py-3 transition-[border-color,background-color] duration-200 hover:border-line-strong hover:bg-white/[0.04]"
          >
            <span className="eyebrow block !text-[9.5px]">Review queue</span>
            <span className="mt-1.5 flex items-baseline gap-2">
              <span className="font-serif text-[26px] leading-none text-ink">
                {requestsPending ? "–" : submittedCount}
              </span>
              <span className="text-[12px] text-muted">
                awaiting your decision
              </span>
            </span>
          </Link>
        )}
      </div>

      <div className="mt-auto px-3 pb-5">
        <div className="mb-3 flex items-center gap-2 px-2">
          <span aria-hidden className="h-px flex-1 bg-line" />
          <span className="font-mono text-[9.5px] tracking-[0.14em] text-faint uppercase">
            Demo identity
          </span>
          <span aria-hidden className="h-px flex-1 bg-line" />
        </div>
        <IdentitySwitcher variant="sidebar" />
        <p className="mt-2.5 px-2 text-[10.5px] leading-relaxed text-faint">
          Role and status rules are validated on the server for every action.
        </p>
      </div>
    </div>
  );
}

function Topbar({
  onOpenMenu,
}: {
  onOpenMenu: () => void;
}) {
  const { user, openCreateDialog, setCommandOpen } = useWorkspace();
  const pathname = usePathname();
  const currentLabel = PAGE_LABELS[pathname] ?? "Workspace";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-canvas/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          className="inline-flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/[0.055] hover:text-ink lg:hidden"
        >
          <Menu aria-hidden className="size-[18px]" />
        </button>
        <div className="hidden items-center gap-2 lg:flex">
          <span className="font-mono text-[10.5px] tracking-[0.14em] text-faint uppercase">
            Workspace
          </span>
          <span aria-hidden className="text-faint/60">
            /
          </span>
          <span className="font-mono text-[10.5px] tracking-[0.14em] text-muted uppercase">
            {currentLabel}
          </span>
        </div>
        <span className="truncate font-serif text-[21px] text-ink lg:hidden">
          {currentLabel}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          aria-label="Search requests and navigate"
          className="group hidden h-9.5 items-center gap-2.5 rounded-full border border-line bg-white/[0.025] pr-1.5 pl-3.5 text-[12.5px] text-muted transition-[border-color,background-color,color] duration-200 hover:border-line-strong hover:bg-white/[0.045] hover:text-ink-soft sm:inline-flex sm:min-w-[214px] lg:min-w-[250px]"
        >
          <Search aria-hidden className="size-3.5 text-faint" />
          <span className="flex-1 text-left">Search or jump to...</span>
          <Kbd className="border-line bg-white/[0.035]">⌘K</Kbd>
        </button>
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          aria-label="Search requests and navigate"
          className="inline-flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/[0.055] hover:text-ink sm:hidden"
        >
          <Search aria-hidden className="size-[18px]" />
        </button>

        {user.role === "Creator" ? (
          <>
            <Button
              variant="primary"
              size="sm"
              onClick={openCreateDialog}
              className="hidden h-9.5 px-4 sm:inline-flex"
            >
              <Plus aria-hidden strokeWidth={2.2} />
              New request
            </Button>
            <button
              type="button"
              onClick={openCreateDialog}
              aria-label="New request"
              className="inline-flex size-10 items-center justify-center rounded-full bg-accent text-accent-ink transition-colors hover:bg-[#e2fa80] sm:hidden"
            >
              <Plus aria-hidden className="size-[18px]" strokeWidth={2.2} />
            </button>
          </>
        ) : null}

        <div className="ml-0.5 lg:hidden">
          <IdentitySwitcher variant="compact" />
        </div>
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[236px] border-r border-line bg-[#0a0b0d]/90 backdrop-blur-xl lg:block">
        <SidebarContent />
      </aside>

      <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay-motion fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] lg:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            className="drawer-left-motion fixed inset-y-0 left-0 z-[55] w-[300px] max-w-[86vw] border-r border-line-strong bg-[#0b0c0e] shadow-[24px_0_80px_rgba(0,0,0,0.55)] focus:outline-none lg:hidden"
          >
            <Dialog.Title className="sr-only">Navigation</Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close navigation menu"
                className="absolute top-5 right-4 z-10 inline-flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
              >
                <X aria-hidden className="size-4" />
              </button>
            </Dialog.Close>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="lg:pl-[236px]">
        <Topbar onOpenMenu={() => setMobileOpen(true)} />
        <main className="relative min-h-[calc(100vh-4rem)]">{children}</main>
      </div>

      <RequestDialog />
      <RequestDetailSheet />
      <CommandPalette />
    </div>
  );
}
