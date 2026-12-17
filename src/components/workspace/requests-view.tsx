"use client";

import {
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  Inbox,
  MessageSquare,
  Plus,
  Search,
  X,
} from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useMemo, useState } from "react";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  STATUS_META,
  StatusBadge,
} from "@/components/ui/status";
import { EmptyState, ErrorState, PageHeader } from "@/components/workspace/states";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { getErrorMessage } from "@/lib/api-client";
import {
  REQUEST_STATUSES,
  type RequestDTO,
  type RequestStatus,
} from "@/lib/domain";
import {
  cn,
  formatRelativeTime,
  formatWaitTime,
  pluralize,
  shortRequestId,
} from "@/lib/utils";

type SortKey = "updated" | "oldest" | "waiting";

const SORT_OPTIONS: Array<{ value: SortKey; label: string; hint: string }> = [
  { value: "updated", label: "Recently updated", hint: "Most recent activity first" },
  { value: "oldest", label: "Oldest first", hint: "Oldest requests at the top" },
  { value: "waiting", label: "Waiting longest", hint: "Submitted requests that waited most" },
];

const SORT_LABEL: Record<SortKey, string> = {
  updated: "Recently updated",
  oldest: "Oldest first",
  waiting: "Waiting longest",
};

function sortRequests(requests: RequestDTO[], sort: SortKey): RequestDTO[] {
  const copy = [...requests];
  switch (sort) {
    case "oldest":
      return copy.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    case "waiting":
      return copy.sort((a, b) => {
        const aWaiting = a.status === "Submitted";
        const bWaiting = b.status === "Submitted";
        if (aWaiting && bWaiting) {
          return (a.submittedAt ?? a.updatedAt).localeCompare(
            b.submittedAt ?? b.updatedAt,
          );
        }
        if (aWaiting) return -1;
        if (bWaiting) return 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
    case "updated":
    default:
      return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}

export function RequestsView() {
  const {
    user,
    requests,
    requestsPending,
    requestsError,
    refetchRequests,
    openRequest,
    openCreateDialog,
  } = useWorkspace();

  const isReviewer = user.role === "Reviewer";

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<RequestStatus | "all">("all");
  const [sort, setSort] = useState<SortKey>("updated");

  const counts = useMemo(() => {
    const base = Object.fromEntries(
      REQUEST_STATUSES.map((status) => [status, 0]),
    ) as Record<RequestStatus, number>;
    for (const request of requests) base[request.status] += 1;
    return base;
  }, [requests]);

  const normalizedQuery = query.trim().toLowerCase();

  const filtered = useMemo(() => {
    const terms = normalizedQuery.split(/\s+/).filter(Boolean);
    const matches = requests.filter((request) => {
      if (statusFilter !== "all" && request.status !== statusFilter) {
        return false;
      }
      if (terms.length === 0) return true;
      const haystack = [
        request.title,
        request.description,
        request.id,
        request.creator.name,
        request.reviewNote ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
    return sortRequests(matches, sort);
  }, [normalizedQuery, requests, sort, statusFilter]);

  const hasActiveFilters = normalizedQuery.length > 0 || statusFilter !== "all";

  const clearFilters = () => {
    setQuery("");
    setStatusFilter("all");
  };

  if (requestsPending) {
    return <RequestsSkeleton />;
  }

  if (requestsError) {
    return (
      <div className="mx-auto w-full max-w-[1180px] px-5 py-8 sm:px-8 lg:px-10">
        <ErrorState
          title="Requests could not be loaded."
          message={getErrorMessage(requestsError)}
          onRetry={refetchRequests}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-8 sm:px-8 sm:py-10 lg:px-10">
      <PageHeader
        eyebrow="Requests"
        title={isReviewer ? "All requests" : "My requests"}
        description={
          isReviewer
            ? "Every request across the workspace, from first draft to final decision. Search or filter to find a specific item."
            : "Every request you have started, with its current status. Drafts stay private until you submit them."
        }
        actions={
          user.role === "Creator" ? (
            <Button variant="primary" size="md" onClick={openCreateDialog}>
              <Plus aria-hidden strokeWidth={2.2} />
              New request
            </Button>
          ) : undefined
        }
      />

      {/* Toolbar */}
      <div className="mt-8 flex flex-col gap-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-[380px]">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search title, description, or ID..."
              aria-label="Search requests"
              className="field-input h-11 pr-10 pl-10 text-[13.5px] [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-faint transition-colors hover:bg-white/[0.07] hover:text-ink"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-3 md:justify-end">
            <p
              aria-live="polite"
              className="text-[12px] text-faint"
            >
              {hasActiveFilters ? (
                <>
                  <span className="text-ink-soft">{filtered.length}</span> of{" "}
                  {requests.length} {pluralize(requests.length, "request")}
                </>
              ) : (
                <>
                  {requests.length} {pluralize(requests.length, "request")}
                </>
              )}
            </p>

            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  aria-label={`Sort requests: ${SORT_LABEL[sort]}`}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white/[0.025] px-3.5 text-[12.5px] text-ink-soft transition-[border-color,background-color,color] duration-200 hover:border-line-strong hover:bg-white/[0.05] hover:text-ink data-[state=open]:border-line-strong data-[state=open]:bg-white/[0.06]"
                >
                  <ArrowUpDown aria-hidden className="size-3.5 text-faint" />
                  {SORT_LABEL[sort]}
                  <ChevronDown
                    aria-hidden
                    className="size-3.5 text-faint"
                  />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={8}
                  collisionPadding={12}
                  className="popover-motion z-[70] w-[262px] rounded-[16px] border border-line-strong bg-[#121416] p-1.5 shadow-[0_24px_70px_-14px_rgba(0,0,0,0.8)] focus:outline-none"
                >
                  <DropdownMenu.Label className="eyebrow block px-2.5 pt-2 pb-1.5 !text-[9.5px]">
                    Sort by
                  </DropdownMenu.Label>
                  <DropdownMenu.RadioGroup
                    value={sort}
                    onValueChange={(value) => setSort(value as SortKey)}
                  >
                    {SORT_OPTIONS.map((option) => (
                      <DropdownMenu.RadioItem
                        key={option.value}
                        value={option.value}
                        className="flex cursor-pointer items-start gap-2.5 rounded-[11px] px-2.5 py-2 outline-none transition-colors data-[highlighted]:bg-white/[0.055]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-medium text-ink">
                            {option.label}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-faint">
                            {option.hint}
                          </span>
                        </span>
                        <DropdownMenu.ItemIndicator asChild>
                          <Check
                            aria-hidden
                            className="mt-0.5 size-3.5 shrink-0 text-accent"
                            strokeWidth={2.2}
                          />
                        </DropdownMenu.ItemIndicator>
                      </DropdownMenu.RadioItem>
                    ))}
                  </DropdownMenu.RadioGroup>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter by status"
          className="scrollbar-subtle -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
        >
          <FilterChip
            active={statusFilter === "all"}
            label="All"
            count={requests.length}
            onClick={() => setStatusFilter("all")}
          />
          {REQUEST_STATUSES.map((status) => (
            <FilterChip
              key={status}
              active={statusFilter === status}
              label={status}
              count={counts[status]}
              dotClass={STATUS_META[status].dotClass}
              onClick={() => setStatusFilter(status)}
            />
          ))}
        </div>
      </div>

      {/* List */}
      <div className="mt-4">
        {filtered.length === 0 ? (
          <div className="surface-card">
            {requests.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title={
                  isReviewer ? "No requests yet." : "You have not started a request."
                }
                description={
                  isReviewer
                    ? "When creators start submitting requests, they will appear here."
                    : "Create a request, save it as a draft, and submit it when it is ready for review."
                }
                action={
                  !isReviewer ? (
                    <Button variant="primary" size="md" onClick={openCreateDialog}>
                      <Plus aria-hidden strokeWidth={2.2} />
                      New request
                    </Button>
                  ) : undefined
                }
                className="py-16"
              />
            ) : (
              <EmptyState
                icon={Search}
                title="No matching requests."
                description="Try a different search term, or clear the filters to see every request again."
                action={
                  <Button variant="secondary" size="sm" onClick={clearFilters}>
                    Clear filters
                  </Button>
                }
                className="py-16"
              />
            )}
          </div>
        ) : (
          <div className="surface-card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <p className="eyebrow !text-[9.5px]">
                {statusFilter === "all" ? "All statuses" : statusFilter}
                {normalizedQuery ? (
                  <>
                    <span className="mx-1.5 text-faint/60">/</span>
                    <span className="normal-case tracking-normal text-muted">
                      &ldquo;{query.trim()}&rdquo;
                    </span>
                  </>
                ) : null}
              </p>
              <span className="font-mono text-[10px] tracking-[0.06em] text-faint uppercase">
                {filtered.length} {pluralize(filtered.length, "result")}
              </span>
            </div>
            <ul className="divide-y divide-line">
              {filtered.map((request) => (
                <li key={request.id}>
                  <RequestRow
                    request={request}
                    isReviewer={isReviewer}
                    onOpen={() => openRequest(request.id)}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function FilterChip({
  active,
  label,
  count,
  dotClass,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  dotClass?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition-[border-color,background-color,color] duration-200",
        active
          ? "border-accent/35 bg-accent/10 text-accent"
          : "border-line bg-white/[0.02] text-muted hover:border-line-strong hover:bg-white/[0.04] hover:text-ink-soft",
      )}
    >
      {dotClass ? (
        <span aria-hidden className={cn("size-1.5 rounded-full", dotClass)} />
      ) : null}
      {label}
      <span
        className={cn(
          "font-mono text-[10px] tabular-nums",
          active ? "text-accent/75" : "text-faint",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function RequestRow({
  request,
  isReviewer,
  onOpen,
}: {
  request: RequestDTO;
  isReviewer: boolean;
  onOpen: () => void;
}) {
  const meta = STATUS_META[request.status];
  const Icon = meta.icon;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-start gap-3.5 px-4 py-4 text-left transition-colors hover:bg-white/[0.028] sm:gap-4 sm:px-5"
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5 hidden size-9 shrink-0 items-center justify-center rounded-full border sm:flex",
          meta.chipClass,
        )}
      >
        <Icon className="size-4" strokeWidth={1.8} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span className="text-[14px] font-medium tracking-[-0.005em] text-ink transition-colors group-hover:text-white">
            {request.title}
          </span>
          <StatusBadge
            status={request.status}
            size="sm"
            className="sm:hidden"
          />
        </span>
        <span className="mt-1 line-clamp-1 block text-[12.5px] leading-relaxed text-muted">
          {request.description}
        </span>
        <span className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-faint">
          {isReviewer ? (
            <span className="inline-flex items-center gap-1.5 text-muted">
              <Avatar user={request.creator} size="xs" />
              {request.creator.name}
            </span>
          ) : (
            <span className="font-mono text-[10px] tracking-[0.04em] text-faint">
              {shortRequestId(request.id)}
            </span>
          )}
          <span aria-hidden className="size-0.5 rounded-full bg-faint" />
          <span>Updated {formatRelativeTime(request.updatedAt)}</span>
          {request.status === "Submitted" ? (
            <>
              <span aria-hidden className="size-0.5 rounded-full bg-faint" />
              <span className="inline-flex items-center gap-1 text-status-submitted">
                Waiting {formatWaitTime(request.submittedAt ?? request.updatedAt)}
              </span>
            </>
          ) : null}
          {request.reviewNote &&
          (request.status === "Approved" || request.status === "Rejected") ? (
            <>
              <span aria-hidden className="size-0.5 rounded-full bg-faint" />
              <span className="inline-flex items-center gap-1 text-muted">
                <MessageSquare aria-hidden className="size-3" />
                Review note
              </span>
            </>
          ) : null}
        </span>
      </span>

      <span className="mt-0.5 hidden shrink-0 items-center gap-3 sm:flex">
        <StatusBadge status={request.status} size="sm" />
        <span className="hidden size-8 items-center justify-center rounded-full border border-line text-faint transition-[border-color,color,background-color,transform] duration-200 group-hover:translate-x-0.5 group-hover:border-accent/30 group-hover:bg-accent/10 group-hover:text-accent md:flex">
          <ArrowRight aria-hidden className="size-3.5" />
        </span>
      </span>
    </button>
  );
}

function RequestsSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-8 sm:px-8 sm:py-10 lg:px-10">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-4 h-10 w-64" />
      <Skeleton className="mt-3 h-4 w-full max-w-xl" />
      <div className="mt-8 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Skeleton className="h-11 w-full rounded-xl md:max-w-[380px]" />
        <Skeleton className="h-10 w-44 rounded-full" />
      </div>
      <div className="mt-4 flex gap-1.5">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-8 w-24 rounded-full" />
        ))}
      </div>
      <div className="surface-card mt-6 divide-y divide-line overflow-hidden">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="flex items-start gap-4 px-5 py-4">
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-4 w-[42%]" />
              <Skeleton className="mt-2.5 h-3.5 w-[78%]" />
              <Skeleton className="mt-3 h-3 w-48" />
            </div>
            <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
