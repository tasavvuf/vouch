"use client";

import {
  ArrowRight,
  ArrowUpRight,
  Ban,
  CircleCheck,
  CircleX,
  Clock3,
  FilePenLine,
  Inbox,
  Layers,
  Send,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { STATUS_META } from "@/components/ui/status";
import { Reveal } from "@/components/workspace/reveal";
import { EmptyState, ErrorState } from "@/components/workspace/states";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import {
  REQUEST_STATUSES,
  type RequestDTO,
  type RequestStatus,
} from "@/lib/domain";
import { getErrorMessage } from "@/lib/api-client";
import {
  cn,
  firstName,
  formatLongDate,
  formatRelativeTime,
  formatWaitTime,
  greetingForHour,
  pluralize,
} from "@/lib/utils";

type ActivityKind = "created" | "submitted" | "approved" | "rejected" | "cancelled";

interface ActivityEvent {
  key: string;
  kind: ActivityKind;
  at: string;
  request: RequestDTO;
  actorId: string;
}

const ACTIVITY_META: Record<
  ActivityKind,
  { icon: LucideIcon; verb: string; tone: string }
> = {
  created: {
    icon: FilePenLine,
    verb: "created",
    tone: "border-status-draft/25 bg-status-draft/[0.08] text-status-draft",
  },
  submitted: {
    icon: Send,
    verb: "submitted for review",
    tone: "border-status-submitted/25 bg-status-submitted/[0.08] text-status-submitted",
  },
  approved: {
    icon: CircleCheck,
    verb: "approved",
    tone: "border-status-approved/25 bg-status-approved/[0.08] text-status-approved",
  },
  rejected: {
    icon: CircleX,
    verb: "rejected",
    tone: "border-status-rejected/25 bg-status-rejected/[0.08] text-status-rejected",
  },
  cancelled: {
    icon: Ban,
    verb: "cancelled",
    tone: "border-status-cancelled/25 bg-status-cancelled/[0.08] text-status-cancelled",
  },
};

function buildActivity(requests: RequestDTO[]): ActivityEvent[] {
  const events: ActivityEvent[] = [];

  for (const request of requests) {
    events.push({
      key: `${request.id}:created`,
      kind: "created",
      at: request.createdAt,
      request,
      actorId: request.createdBy,
    });

    if (request.submittedAt) {
      events.push({
        key: `${request.id}:submitted`,
        kind: "submitted",
        at: request.submittedAt,
        request,
        actorId: request.createdBy,
      });
    }

    if (
      request.reviewedAt &&
      request.reviewedBy &&
      (request.status === "Approved" || request.status === "Rejected")
    ) {
      events.push({
        key: `${request.id}:reviewed`,
        kind: request.status === "Approved" ? "approved" : "rejected",
        at: request.reviewedAt,
        request,
        actorId: request.reviewedBy,
      });
    }

    if (request.status === "Cancelled") {
      events.push({
        key: `${request.id}:cancelled`,
        kind: "cancelled",
        at: request.updatedAt,
        request,
        actorId: request.createdBy,
      });
    }
  }

  return events
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6);
}

export function OverviewView() {
  const {
    user,
    users,
    requests,
    requestsPending,
    requestsError,
    refetchRequests,
    openRequest,
    openCreateDialog,
  } = useWorkspace();

  const isReviewer = user.role === "Reviewer";
  const reviewer = users.find((candidate) => candidate.role === "Reviewer");

  const counts = useMemo(() => {
    const initial = Object.fromEntries(
      REQUEST_STATUSES.map((status) => [status, 0]),
    ) as Record<RequestStatus, number>;
    for (const request of requests) {
      initial[request.status] += 1;
    }
    return initial;
  }, [requests]);

  const activity = useMemo(() => buildActivity(requests), [requests]);

  const attention = useMemo(() => {
    if (isReviewer) {
      return requests
        .filter((request) => request.status === "Submitted")
        .sort((a, b) =>
          (a.submittedAt ?? a.createdAt).localeCompare(
            b.submittedAt ?? b.createdAt,
          ),
        );
    }
    return requests
      .filter((request) => request.status === "Draft")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [isReviewer, requests]);

  if (requestsPending) {
    return <OverviewSkeleton />;
  }

  if (requestsError) {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 lg:px-10">
        <ErrorState
          title="Requests could not be loaded."
          message={getErrorMessage(requestsError)}
          onRetry={refetchRequests}
        />
      </div>
    );
  }

  const total = requests.length;
  const drafts = counts.Draft;
  const submitted = counts.Submitted;
  const oldestSubmitted = attention[0];
  const reviewerName = reviewer ? firstName(reviewer.name) : null;

  const heroCopy = buildHeroCopy({
    isReviewer,
    drafts,
    submitted,
    reviewerName,
  });

  const stats: Array<{
    label: string;
    value: number;
    helper: string;
    icon: LucideIcon;
    highlight?: boolean;
  }> = [
    {
      label: "In progress",
      value: drafts + submitted,
      helper: "Drafts and in review",
      icon: Layers,
    },
    {
      label: "Awaiting review",
      value: submitted,
      helper: isReviewer ? "In your queue" : "With a reviewer",
      icon: Clock3,
    },
    {
      label: "Approved",
      value: counts.Approved,
      helper: "Cleared for action",
      icon: CircleCheck,
    },
    {
      label: "Needs you",
      value: isReviewer ? submitted : drafts,
      helper: isReviewer ? "Decisions to make" : "Drafts to submit",
      icon: isReviewer ? Inbox : FilePenLine,
      highlight: (isReviewer ? submitted : drafts) > 0,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10 lg:px-10">
      {/* Hero */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_350px] xl:items-stretch">
        <Reveal className="flex flex-col justify-center py-1">
          <p className="eyebrow">{formatLongDate()}</p>
          <h1 className="mt-4 font-serif text-[42px] leading-[0.98] tracking-[-0.015em] text-ink sm:text-[56px]">
            {greetingForHour(new Date().getHours())},{" "}
            <em className="font-normal italic">{firstName(user.name)}</em>.
          </h1>
          <p className="mt-4 max-w-xl text-[14.5px] leading-[1.7] text-muted">
            {heroCopy}
          </p>
        </Reveal>

        <Reveal delay={0.07}>
          <FocusCard
            isReviewer={isReviewer}
            drafts={drafts}
            submitted={submitted}
            reviewerName={reviewerName}
            oldestSubmitted={oldestSubmitted}
            onOpenRequest={openRequest}
            onCreate={openCreateDialog}
          />
        </Reveal>
      </div>

      {/* Stats and pipeline */}
      <Reveal delay={0.12} className="mt-8">
        <section
          aria-label="Request pipeline"
          className="surface-card overflow-hidden"
        >
          <div className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <div key={stat.label} className="bg-surface p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <p className="eyebrow !text-[10px]">{stat.label}</p>
                    <Icon
                      aria-hidden
                      className={cn(
                        "size-4",
                        stat.highlight ? "text-accent" : "text-faint",
                      )}
                      strokeWidth={1.7}
                    />
                  </div>
                  <p
                    className={cn(
                      "mt-4 font-serif text-[40px] leading-none tracking-[-0.02em]",
                      stat.highlight ? "text-accent" : "text-ink",
                    )}
                  >
                    {stat.value}
                  </p>
                  <p className="mt-2.5 text-[12px] text-muted">{stat.helper}</p>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-3.5 border-t border-line px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:gap-5">
            <span className="eyebrow shrink-0 !text-[10px]">Pipeline</span>
            <div
              aria-hidden
              className="flex h-1.5 min-w-0 flex-1 gap-1 overflow-hidden rounded-full bg-white/[0.04]"
            >
              {total > 0
                ? REQUEST_STATUSES.map((status) =>
                    counts[status] > 0 ? (
                      <span
                        key={status}
                        className={cn(
                          "h-full rounded-full transition-[flex-grow] duration-500",
                          STATUS_META[status].dotClass,
                        )}
                        style={{ flexGrow: counts[status], flexBasis: 0 }}
                      />
                    ) : null,
                  )
                : null}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {REQUEST_STATUSES.map((status) => (
                <span
                  key={status}
                  className="inline-flex items-center gap-1.5 text-[11px] text-muted"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "size-1.5 rounded-full",
                      STATUS_META[status].dotClass,
                    )}
                  />
                  {status}
                  <span className="font-mono text-[10.5px] text-ink-soft">
                    {counts[status]}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </section>
      </Reveal>

      {/* Attention + activity */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <Reveal delay={0.17} className="lg:col-span-7">
          <section className="surface-card flex h-full flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-4 px-5 pt-5 pb-4 sm:px-6 sm:pt-6">
              <div>
                <p className="eyebrow !text-[10px]">
                  {isReviewer ? "Review queue" : "Your drafts"}
                </p>
                <h2 className="mt-1.5 font-serif text-[26px] leading-tight text-ink">
                  Needs your attention
                </h2>
              </div>
              <Link
                href="/board"
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] text-muted transition-colors hover:bg-white/[0.05] hover:text-ink"
              >
                Open board
                <ArrowUpRight aria-hidden className="size-3.5" />
              </Link>
            </div>

            {attention.length === 0 ? (
              <div className="flex flex-1 items-center justify-center border-t border-line">
                <EmptyState
                  icon={isReviewer ? CircleCheck : FilePenLine}
                  title={
                    isReviewer ? "Nothing is waiting." : "No drafts in progress."
                  }
                  description={
                    isReviewer
                      ? "New submissions will appear here the moment a creator sends them for review."
                      : "Start a new request when you are ready. Drafts stay private to you until you submit them."
                  }
                  action={
                    !isReviewer ? (
                      <Button variant="primary" size="sm" onClick={openCreateDialog}>
                        New request
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <div className="flex-1 border-t border-line">
                <div className="divide-y divide-line">
                  {attention.slice(0, 5).map((request) => (
                    <AttentionRow
                      key={request.id}
                      request={request}
                      isReviewer={isReviewer}
                      onOpen={() => openRequest(request.id)}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        </Reveal>

        <Reveal delay={0.22} className="lg:col-span-5">
          <section className="surface-card flex h-full flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-4 px-5 pt-5 pb-4 sm:px-6 sm:pt-6">
              <div>
                <p className="eyebrow !text-[10px]">Timeline</p>
                <h2 className="mt-1.5 font-serif text-[26px] leading-tight text-ink">
                  Recent activity
                </h2>
              </div>
              <span className="flex size-8 items-center justify-center rounded-full border border-line text-faint">
                <Clock3 aria-hidden className="size-3.5" strokeWidth={1.7} />
              </span>
            </div>

            {activity.length === 0 ? (
              <div className="flex flex-1 items-center justify-center border-t border-line">
                <EmptyState
                  icon={Clock3}
                  title="No activity yet."
                  description="Created, submitted, and reviewed requests will show up here."
                />
              </div>
            ) : (
              <div className="flex-1 border-t border-line">
                <ol className="divide-y divide-line">
                  {activity.map((event) => {
                    const meta = ACTIVITY_META[event.kind];
                    const Icon = meta.icon;
                    const actorName =
                      event.actorId === user.id
                        ? "You"
                        : firstName(
                            event.request.creator.id === event.actorId
                              ? event.request.creator.name
                              : (event.request.reviewer?.name ?? "Someone"),
                          );

                    return (
                      <li key={event.key}>
                        <button
                          type="button"
                          onClick={() => openRequest(event.request.id)}
                          className="group flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors hover:bg-white/[0.028] sm:px-6"
                        >
                          <span
                            className={cn(
                              "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border",
                              meta.tone,
                            )}
                          >
                            <Icon
                              aria-hidden
                              className="size-3.5"
                              strokeWidth={1.9}
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[12.5px] leading-relaxed text-muted">
                              <span className="font-medium text-ink-soft">
                                {actorName}
                              </span>{" "}
                              {meta.verb}{" "}
                              <span className="text-ink-soft transition-colors group-hover:text-ink">
                                {event.request.title}
                              </span>
                            </span>
                            <span className="mt-1 block font-mono text-[10px] tracking-[0.06em] text-faint uppercase">
                              {formatRelativeTime(event.at)}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
          </section>
        </Reveal>
      </div>
    </div>
  );
}

function buildHeroCopy({
  isReviewer,
  drafts,
  submitted,
  reviewerName,
}: {
  isReviewer: boolean;
  drafts: number;
  submitted: number;
  reviewerName: string | null;
}): string {
  if (isReviewer) {
    if (submitted === 0) {
      return "Nothing is waiting for review. New submissions will appear here as soon as creators send them.";
    }
    return `${submitted} ${pluralize(submitted, "request")} ${submitted === 1 ? "is" : "are"} waiting for your decision. Read the details, leave useful context, and record a clear outcome.`;
  }

  if (drafts > 0 && submitted > 0) {
    return `${drafts} ${pluralize(drafts, "draft")} ${drafts === 1 ? "is" : "are"} still in progress, and ${submitted} ${pluralize(submitted, "request")} ${submitted === 1 ? "is" : "are"} with ${reviewerName ?? "a reviewer"}.`;
  }
  if (drafts > 0) {
    return `${drafts} ${pluralize(drafts, "draft")} ${drafts === 1 ? "is" : "are"} waiting to be finished and submitted for review.`;
  }
  if (submitted > 0) {
    return `${submitted} ${pluralize(submitted, "request")} ${submitted === 1 ? "is" : "are"} waiting for review. Nothing else needs your attention right now.`;
  }
  return "No drafts or open requests. Start a new request whenever you are ready.";
}

function FocusCard({
  isReviewer,
  drafts,
  submitted,
  reviewerName,
  oldestSubmitted,
  onOpenRequest,
  onCreate,
}: {
  isReviewer: boolean;
  drafts: number;
  submitted: number;
  reviewerName: string | null;
  oldestSubmitted: RequestDTO | undefined;
  onOpenRequest: (id: string) => void;
  onCreate: () => void;
}) {
  let eyebrow: string;
  let body: React.ReactNode;
  let cta: React.ReactNode;

  if (isReviewer) {
    eyebrow = "Review queue";
    if (submitted > 0 && oldestSubmitted) {
      body = (
        <>
          <p className="font-serif text-[68px] leading-[0.85] tracking-[-0.02em] text-ink">
            {submitted}
          </p>
          <p className="mt-4 text-[14px] font-medium text-ink-soft">
            {submitted === 1 ? "request is" : "requests are"} awaiting your
            decision
          </p>
          <p className="mt-1 text-[12px] text-muted">
            Oldest waiting{" "}
            {formatWaitTime(oldestSubmitted.submittedAt ?? oldestSubmitted.createdAt)}
          </p>
        </>
      );
      cta = (
        <Button
          variant="primary"
          size="sm"
          onClick={() => onOpenRequest(oldestSubmitted.id)}
        >
          Review oldest
          <ArrowRight aria-hidden />
        </Button>
      );
    } else {
      body = (
        <>
          <span className="flex size-11 items-center justify-center rounded-full border border-accent/25 bg-accent/10 text-accent">
            <CircleCheck aria-hidden className="size-5" strokeWidth={1.8} />
          </span>
          <p className="mt-4 font-serif text-[30px] leading-tight text-ink">
            Queue clear
          </p>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
            New submissions will appear here as soon as creators send them.
          </p>
        </>
      );
      cta = (
        <Link
          href="/requests"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-white/[0.045] px-3.5 text-[12.5px] font-medium text-ink transition-colors hover:bg-white/[0.08]"
        >
          View all requests
          <ArrowUpRight aria-hidden className="size-3.5" />
        </Link>
      );
    }
  } else {
    eyebrow = "Next up";
    if (drafts > 0) {
      body = (
        <>
          <p className="font-serif text-[68px] leading-[0.85] tracking-[-0.02em] text-ink">
            {drafts}
          </p>
          <p className="mt-4 text-[14px] font-medium text-ink-soft">
            {drafts === 1 ? "draft is" : "drafts are"} waiting to be finished
          </p>
          <p className="mt-1 text-[12px] text-muted">
            Submit when the details are ready.
          </p>
        </>
      );
      cta = (
        <Link
          href="/board"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-white/[0.045] px-3.5 text-[12.5px] font-medium text-ink transition-colors hover:bg-white/[0.08]"
        >
          Open board
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      );
    } else if (submitted > 0) {
      body = (
        <>
          <p className="font-serif text-[68px] leading-[0.85] tracking-[-0.02em] text-ink">
            {submitted}
          </p>
          <p className="mt-4 text-[14px] font-medium text-ink-soft">
            {submitted === 1 ? "request is" : "requests are"} with{" "}
            {reviewerName ?? "a reviewer"}
          </p>
          <p className="mt-1 text-[12px] text-muted">
            You can still cancel before approval.
          </p>
        </>
      );
      cta = (
        <Link
          href="/requests"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-white/[0.045] px-3.5 text-[12.5px] font-medium text-ink transition-colors hover:bg-white/[0.08]"
        >
          Track requests
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      );
    } else {
      body = (
        <>
          <span className="flex size-11 items-center justify-center rounded-full border border-accent/25 bg-accent/10 text-accent">
            <FilePenLine aria-hidden className="size-5" strokeWidth={1.8} />
          </span>
          <p className="mt-4 font-serif text-[30px] leading-tight text-ink">
            Nothing in motion yet
          </p>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
            Write a clear request, save it as a draft, and send it when ready.
          </p>
        </>
      );
      cta = (
        <Button variant="primary" size="sm" onClick={onCreate}>
          New request
          <ArrowRight aria-hidden />
        </Button>
      );
    }
  }

  return (
    <div className="relative flex h-full min-h-[218px] flex-col justify-between overflow-hidden rounded-[20px] border border-accent/25 bg-[linear-gradient(155deg,rgba(214,242,107,0.105),rgba(214,242,107,0.025)_42%,rgba(255,255,255,0.012))] p-6">
      <div
        aria-hidden
        className="dot-grid pointer-events-none absolute inset-0 opacity-35 [mask-image:linear-gradient(140deg,transparent_15%,black_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-20 -right-16 size-48 rounded-full bg-accent/10 blur-3xl"
      />
      <div className="relative">
        <p className="eyebrow !text-accent/80">{eyebrow}</p>
        <div className="mt-4">{body}</div>
      </div>
      <div className="relative mt-6 flex items-center justify-between gap-3">
        {cta}
      </div>
    </div>
  );
}

function AttentionRow({
  request,
  isReviewer,
  onOpen,
}: {
  request: RequestDTO;
  isReviewer: boolean;
  onOpen: () => void;
}) {
  const Icon = isReviewer ? Clock3 : FilePenLine;
  const tone = isReviewer
    ? "border-status-submitted/25 bg-status-submitted/[0.08] text-status-submitted"
    : "border-status-draft/25 bg-status-draft/[0.08] text-status-draft";

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-start gap-3.5 px-5 py-4 text-left transition-colors hover:bg-white/[0.028] sm:px-6"
    >
      <span
        className={cn(
          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full border",
          tone,
        )}
      >
        <Icon aria-hidden className="size-4" strokeWidth={1.8} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium tracking-[-0.005em] text-ink">
          {request.title}
        </span>
        <span className="mt-1 line-clamp-1 block text-[12.5px] leading-relaxed text-muted">
          {request.description}
        </span>
        <span className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-faint">
          {isReviewer ? (
            <span className="inline-flex items-center gap-1.5">
              <Avatar user={request.creator} size="xs" />
              {request.creator.name}
            </span>
          ) : (
            <span className="font-mono text-[10px] tracking-[0.06em] uppercase">
              Draft
            </span>
          )}
          <span aria-hidden className="size-0.5 rounded-full bg-faint" />
          <span>Updated {formatRelativeTime(request.updatedAt)}</span>
          {isReviewer && request.submittedAt ? (
            <>
              <span aria-hidden className="size-0.5 rounded-full bg-faint" />
              <span className="text-status-submitted/90">
                Waiting {formatWaitTime(request.submittedAt)}
              </span>
            </>
          ) : null}
        </span>
      </span>
      <span className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full border border-line text-faint transition-[border-color,color,background-color,transform] duration-200 group-hover:translate-x-0.5 group-hover:border-accent/30 group-hover:bg-accent/10 group-hover:text-accent">
        <ArrowRight aria-hidden className="size-3.5" />
      </span>
    </button>
  );
}

function OverviewSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10 lg:px-10">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
        <div className="py-2">
          <Skeleton className="h-3 w-44" />
          <Skeleton className="mt-5 h-14 w-[78%] max-w-lg" />
          <Skeleton className="mt-5 h-4 w-full max-w-xl" />
          <Skeleton className="mt-2.5 h-4 w-[72%] max-w-md" />
        </div>
        <Skeleton className="h-[218px] rounded-[20px]" />
      </div>
      <Skeleton className="mt-8 h-[208px] rounded-[16px]" />
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-[380px] rounded-[16px] lg:col-span-7" />
        <Skeleton className="h-[380px] rounded-[16px] lg:col-span-5" />
      </div>
    </div>
  );
}
