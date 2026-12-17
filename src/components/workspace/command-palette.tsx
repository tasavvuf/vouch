"use client";

import { Command, defaultFilter } from "cmdk";
import {
  ArrowRight,
  Columns3,
  CornerDownLeft,
  LayoutGrid,
  List,
  Plus,
  Search,
  UserRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useEffect, useId } from "react";

import { Avatar } from "@/components/ui/avatar";
import { Kbd } from "@/components/ui/kbd";
import { StatusBadge } from "@/components/ui/status";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { formatRelativeTime, cn } from "@/lib/utils";

const ITEM_CLASS =
  "group flex cursor-pointer items-center gap-3 rounded-[12px] px-2.5 py-2.5 outline-none transition-colors data-[selected=true]:bg-white/[0.06] data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-50";

const GROUP_CLASS =
  "pb-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-[9.5px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:tracking-[0.14em] [&_[cmdk-group-heading]]:text-faint [&_[cmdk-group-heading]]:uppercase";

/**
 * Require every search token to appear as a substring of the item value or
 * keywords. cmdk's default scorer matches loose subsequences, which keeps too
 * many unrelated requests visible for short queries.
 */
function filterCommand(
  value: string,
  search: string,
  keywords?: string[],
): number {
  const query = search.trim().toLowerCase();
  if (!query) return 1;

  const haystack = `${value} ${(keywords ?? []).join(" ")}`.toLowerCase();
  const terms = query.split(/\s+/).filter(Boolean);
  if (!terms.every((term) => haystack.includes(term))) return 0;

  const normalizedValue = value.toLowerCase();
  if (normalizedValue.startsWith(query)) return 1;
  if (normalizedValue.includes(query)) return 0.9;
  return Math.max(defaultFilter(value, search, keywords), 0.5);
}

export function CommandPalette() {
  const router = useRouter();
  const {
    user,
    users,
    requests,
    commandOpen,
    setCommandOpen,
    requestDialog,
    openCreateDialog,
    openRequest,
    switchIdentity,
    switchingUserId,
  } = useWorkspace();

  const isReviewer = user.role === "Reviewer";
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() === "k" &&
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey
      ) {
        event.preventDefault();
        if (requestDialog) return;
        setCommandOpen(!commandOpen);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [commandOpen, requestDialog, setCommandOpen]);

  const navigate = (href: string) => {
    setCommandOpen(false);
    router.push(href);
  };

  const otherUsers = users.filter((identity) => identity.id !== user.id);

  const navItems = [
    {
      href: "/",
      label: "Go to Overview",
      hint: "Your focus, stats, and recent activity",
      icon: LayoutGrid,
    },
    {
      href: "/board",
      label: isReviewer ? "Go to Review board" : "Go to My board",
      hint: "Drag requests between workflow columns",
      icon: Columns3,
    },
    {
      href: "/requests",
      label: isReviewer ? "Go to All requests" : "Go to My requests",
      hint: "Search, filter, and sort every request",
      icon: List,
    },
  ];

  return (
    <>
      <Dialog.Root open={commandOpen} onOpenChange={setCommandOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay-motion fixed inset-0 z-[75] bg-black/65 backdrop-blur-[3px]" />
          <Dialog.Content
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            className="palette-motion fixed inset-x-3 top-[11vh] z-[80] mx-auto flex max-h-[70dvh] max-w-[600px] flex-col overflow-hidden rounded-[20px] border border-line-strong bg-[#101214] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.92),0_0_0_1px_rgba(255,255,255,0.03)] focus:outline-none sm:inset-x-6"
          >
            <Dialog.Title id={titleId} className="sr-only">
              Command palette
            </Dialog.Title>
            <Dialog.Description id={descriptionId} className="sr-only">
              Search requests, jump between pages, create a request, or switch
              the demo identity.
            </Dialog.Description>

            <Command
              label="Command palette"
              loop
              filter={filterCommand}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="flex shrink-0 items-center gap-3 border-b border-line px-4">
                <Search
                  aria-hidden
                  className="size-[17px] shrink-0 text-faint"
                />
                <Command.Input
                  autoFocus
                  placeholder="Search requests, pages, or identities..."
                  className="h-[54px] w-full bg-transparent text-[14.5px] text-ink outline-none placeholder:text-faint"
                />
                <Kbd className="hidden shrink-0 sm:inline-flex">ESC</Kbd>
              </div>

              <Command.List className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-2 pt-1 pb-2">
                <Command.Empty className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <span className="flex size-10 items-center justify-center rounded-full border border-line bg-white/[0.03] text-faint">
                    <Search aria-hidden className="size-4" />
                  </span>
                  <p className="mt-3.5 text-[13.5px] font-medium text-ink-soft">
                    No results found.
                  </p>
                  <p className="mt-1 max-w-[300px] text-[12px] leading-relaxed text-faint">
                    Try a request title, a request ID, a status such as
                    &ldquo;Submitted&rdquo;, or a page name.
                  </p>
                </Command.Empty>

                <Command.Group heading="Actions" className={GROUP_CLASS}>
                  {user.role === "Creator" ? (
                    <Command.Item
                      value="New request create draft"
                      keywords={["create", "new", "draft", "request"]}
                      onSelect={() => {
                        setCommandOpen(false);
                        openCreateDialog();
                      }}
                      className={ITEM_CLASS}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-accent/25 bg-accent/10 text-accent">
                        <Plus aria-hidden className="size-4" strokeWidth={2.2} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-ink">
                          New request
                        </span>
                        <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                          Start a draft or submit it right away
                        </span>
                      </span>
                      <ArrowRight
                        aria-hidden
                        className="size-3.5 shrink-0 text-faint opacity-0 transition-opacity group-data-[selected=true]:opacity-100"
                      />
                    </Command.Item>
                  ) : null}
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Command.Item
                        key={item.href}
                        value={item.label}
                        keywords={[item.hint, "navigate", "page"]}
                        onSelect={() => navigate(item.href)}
                        className={ITEM_CLASS}
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-line bg-white/[0.035] text-muted">
                          <Icon aria-hidden className="size-4" strokeWidth={1.8} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-ink">
                            {item.label}
                          </span>
                          <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                            {item.hint}
                          </span>
                        </span>
                        <ArrowRight
                          aria-hidden
                          className="size-3.5 shrink-0 text-faint opacity-0 transition-opacity group-data-[selected=true]:opacity-100"
                        />
                      </Command.Item>
                    );
                  })}
                </Command.Group>

                {requests.length > 0 ? (
                  <Command.Group heading="Requests" className={GROUP_CLASS}>
                    {requests.map((request) => (
                      <Command.Item
                        key={request.id}
                        value={`${request.title} ${request.id}`}
                        keywords={[
                          request.status,
                          request.creator.name,
                          request.description,
                        ]}
                        onSelect={() => {
                          setCommandOpen(false);
                          openRequest(request.id);
                        }}
                        className={ITEM_CLASS}
                      >
                        <span
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-[10px] border font-mono text-[10px] font-medium tracking-[0.02em]",
                            "border-line bg-white/[0.035] text-muted",
                          )}
                          aria-hidden
                        >
                          {request.title.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-ink">
                            {request.title}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-faint">
                            {isReviewer ? (
                              <span className="truncate">
                                {request.creator.name}
                              </span>
                            ) : (
                              <span>Updated {formatRelativeTime(request.updatedAt)}</span>
                            )}
                          </span>
                        </span>
                        <StatusBadge status={request.status} size="sm" />
                      </Command.Item>
                    ))}
                  </Command.Group>
                ) : null}

                {otherUsers.length > 0 ? (
                  <Command.Group heading="Switch identity" className={GROUP_CLASS}>
                    {otherUsers.map((identity) => {
                      const pending = switchingUserId === identity.id;
                      return (
                        <Command.Item
                          key={identity.id}
                          value={`${identity.name} ${identity.role}`}
                          keywords={[identity.title, "identity", "switch", "demo"]}
                          disabled={switchIdentity.isPending}
                          onSelect={() => {
                            setCommandOpen(false);
                            switchIdentity.mutate(identity.id);
                          }}
                          className={ITEM_CLASS}
                        >
                          <Avatar user={identity} size="sm" />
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
                            <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                              {identity.title}
                            </span>
                          </span>
                          {pending ? (
                            <span className="text-[10.5px] text-faint">
                              Switching…
                            </span>
                          ) : (
                            <UserRound
                              aria-hidden
                              className="size-3.5 shrink-0 text-faint opacity-0 transition-opacity group-data-[selected=true]:opacity-100"
                            />
                          )}
                        </Command.Item>
                      );
                    })}
                  </Command.Group>
                ) : null}
              </Command.List>

              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line bg-[#0c0e10] px-4 py-2.5">
                <div className="flex items-center gap-4 text-[11px] text-faint">
                  <span className="inline-flex items-center gap-1.5">
                    <Kbd className="h-4.5 min-w-4.5 px-1 text-[9px]">↑</Kbd>
                    <Kbd className="h-4.5 min-w-4.5 px-1 text-[9px]">↓</Kbd>
                    navigate
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Kbd className="h-4.5 min-w-4.5 px-1 text-[9px]">
                      <CornerDownLeft aria-hidden className="size-2.5" />
                    </Kbd>
                    open
                  </span>
                </div>
                <span className="hidden text-[11px] text-faint sm:inline">
                  Viewing as {user.name}
                </span>
              </div>
            </Command>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
