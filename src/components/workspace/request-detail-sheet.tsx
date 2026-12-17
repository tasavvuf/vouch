"use client";

import {
  Ban,
  Check,
  CircleCheck,
  CircleX,
  Clock3,
  Copy,
  FilePenLine,
  LoaderCircle,
  Lock,
  Pencil,
  Send,
  X,
  type LucideIcon,
} from "lucide-react";
import { Dialog } from "radix-ui";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import type { RequestDTO, TransitionTarget } from "@/lib/domain";
import { NOTE_MAX_LENGTH } from "@/lib/schemas";
import { getAllowedTargets } from "@/lib/workflow";
import {
  cn,
  formatAbsoluteDate,
  formatRelativeTime,
  formatWaitTime,
  shortRequestId,
} from "@/lib/utils";

export function RequestDetailSheet() {
  const {
    selectedRequest,
    selectedRequestId,
    requestsPending,
    closeRequest,
  } = useWorkspace();

  const loadingDeepLink =
    !selectedRequest && Boolean(selectedRequestId) && requestsPending;
  const open = Boolean(selectedRequest) || loadingDeepLink;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) closeRequest();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-motion fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px]" />
        {selectedRequest ? (
          <RequestSheetContent
            key={selectedRequest.id}
            request={selectedRequest}
          />
        ) : loadingDeepLink ? (
          <SheetSkeleton />
        ) : null}
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface TimelineEvent {
  key: string;
  kind: "created" | "submitted" | "approved" | "rejected" | "cancelled";
  title: string;
  actor: string;
  at: string;
}

const TIMELINE_META: Record<
  TimelineEvent["kind"],
  { icon: LucideIcon; tone: string }
> = {
  created: {
    icon: FilePenLine,
    tone: "border-status-draft/25 bg-status-draft/[0.08] text-status-draft",
  },
  submitted: {
    icon: Send,
    tone: "border-status-submitted/25 bg-status-submitted/[0.08] text-status-submitted",
  },
  approved: {
    icon: CircleCheck,
    tone: "border-status-approved/25 bg-status-approved/[0.08] text-status-approved",
  },
  rejected: {
    icon: CircleX,
    tone: "border-status-rejected/25 bg-status-rejected/[0.08] text-status-rejected",
  },
  cancelled: {
    icon: Ban,
    tone: "border-status-cancelled/25 bg-status-cancelled/[0.08] text-status-cancelled",
  },
};

function buildTimeline(request: RequestDTO): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      key: "created",
      kind: "created",
      title: "Request created",
      actor: request.creator.name,
      at: request.createdAt,
    },
  ];

  if (request.submittedAt) {
    events.push({
      key: "submitted",
      kind: "submitted",
      title: "Submitted for review",
      actor: request.creator.name,
      at: request.submittedAt,
    });
  }

  if (
    request.reviewedAt &&
    (request.status === "Approved" || request.status === "Rejected")
  ) {
    events.push({
      key: "reviewed",
      kind: request.status === "Approved" ? "approved" : "rejected",
      title:
        request.status === "Approved" ? "Request approved" : "Request rejected",
      actor: request.reviewer?.name ?? "Reviewer",
      at: request.reviewedAt,
    });
  }

  if (request.status === "Cancelled") {
    events.push({
      key: "cancelled",
      kind: "cancelled",
      title: "Request cancelled",
      actor: request.creator.name,
      at: request.updatedAt,
    });
  }

  return events.sort((a, b) => a.at.localeCompare(b.at));
}

function RequestSheetContent({ request }: { request: RequestDTO }) {
  const { user, openEditDialog, transition } = useWorkspace();

  const [reviewIntent, setReviewIntent] = useState<
    "Approved" | "Rejected" | null
  >(null);
  const [reviewNote, setReviewNote] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const descriptionId = useId();

  const allowedTargets = getAllowedTargets(request, user);
  const canSubmit = allowedTargets.includes("Submitted");
  const canApprove = allowedTargets.includes("Approved");
  const canReject = allowedTargets.includes("Rejected");
  const canCancel = allowedTargets.includes("Cancelled");
  const canEdit =
    user.role === "Creator" &&
    request.createdBy === user.id &&
    request.status === "Draft";

  const pendingTarget: TransitionTarget | null =
    transition.isPending &&
    transition.variables?.request.id === request.id
      ? transition.variables.to
      : null;

  const timeline = buildTimeline(request);
  const isReviewed =
    (request.status === "Approved" || request.status === "Rejected") &&
    Boolean(request.reviewedAt);

  const openReview = (intent: "Approved" | "Rejected") => {
    setReviewNote("");
    setReviewIntent(intent);
  };

  const handleSubmitForReview = () => {
    transition.mutate({ request, to: "Submitted" });
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(request.id);
      setCopied(true);
      toast.success("Request ID copied.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy the request ID.");
    }
  };

  const closedCopy = (() => {
    switch (request.status) {
      case "Approved":
        return `Approved ${formatRelativeTime(request.reviewedAt ?? request.updatedAt)}. This request is closed and cannot change.`;
      case "Rejected":
        return `Rejected ${formatRelativeTime(request.reviewedAt ?? request.updatedAt)}. This request is closed and cannot change.`;
      case "Cancelled":
        return `Cancelled ${formatRelativeTime(request.updatedAt)}. This request is closed and cannot change.`;
      case "Draft":
        return "Drafts are private to the creator until they are submitted.";
      default:
        return "No actions are available for this request.";
    }
  })();

  const hasFooterActions =
    canApprove || canReject || canSubmit || canCancel || canEdit;

  return (
    <Dialog.Content
      aria-describedby={descriptionId}
      className="sheet-motion fixed inset-y-0 right-0 z-[60] flex w-full max-w-[560px] flex-col border-l border-line-strong bg-[#0c0e10] shadow-[-48px_0_120px_-24px_rgba(0,0,0,0.85)] focus:outline-none"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(420px_180px_at_80%_0%,rgba(214,242,107,0.055),transparent_70%)]"
      />

      {/* Header */}
      <header className="relative shrink-0 border-b border-line px-6 pt-5 pb-6 sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow flex items-center gap-2 !text-[10px]">
            <span>Request</span>
            <span aria-hidden className="text-faint/60">
              /
            </span>
            <span className="normal-case tracking-[0.06em] text-muted">
              {shortRequestId(request.id)}
            </span>
          </p>
          <Dialog.Close asChild>
            <button
              type="button"
              aria-label="Close request details"
              className="-mr-2 inline-flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
            >
              <X aria-hidden className="size-4" />
            </button>
          </Dialog.Close>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <StatusBadge status={request.status} />
          {request.status === "Submitted" ? (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-status-submitted">
              <Clock3 aria-hidden className="size-3.5" strokeWidth={1.9} />
              Waiting {formatWaitTime(request.submittedAt ?? request.updatedAt)}
            </span>
          ) : request.status === "Draft" ? (
            <span className="text-[12px] text-faint">
              Updated {formatRelativeTime(request.updatedAt)}
            </span>
          ) : (
            <span className="text-[12px] text-faint">
              Closed {formatRelativeTime(request.reviewedAt ?? request.updatedAt)}
            </span>
          )}
        </div>

        <Dialog.Title className="mt-3.5 font-serif text-[32px] leading-[1.06] tracking-[-0.012em] text-balance text-ink sm:text-[36px]">
          {request.title}
        </Dialog.Title>

        <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12.5px] text-muted">
          <Avatar user={request.creator} size="sm" />
          <span className="font-medium text-ink-soft">
            {request.creator.name}
          </span>
          <span className="text-faint">·</span>
          <span>{request.creator.title}</span>
          <span className="text-faint">·</span>
          <span title={formatAbsoluteDate(request.createdAt)}>
            Created {formatRelativeTime(request.createdAt)}
          </span>
        </div>
      </header>

      {/* Body */}
      <div className="scrollbar-subtle relative min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-8">
        <section aria-labelledby="request-description-label">
          <h3 id="request-description-label" className="eyebrow !text-[10px]">
            Description
          </h3>
          <p
            id={descriptionId}
            className="mt-3 text-[14.5px] leading-[1.75] whitespace-pre-wrap text-ink-soft"
          >
            {request.description}
          </p>
        </section>

        {isReviewed ? (
          <section
            aria-label="Review decision"
            className={cn(
              "mt-7 rounded-[16px] border p-4 sm:p-5",
              request.status === "Approved"
                ? "border-status-approved/25 bg-status-approved/[0.045]"
                : "border-status-rejected/25 bg-status-rejected/[0.045]",
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {request.reviewer ? (
                  <Avatar user={request.reviewer} size="sm" />
                ) : null}
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-ink">
                    {request.reviewer?.name ?? "Reviewer"}
                  </p>
                  <p className="text-[11px] text-muted">
                    {request.reviewer?.title ?? "Reviewer"}
                  </p>
                </div>
              </div>
              <StatusBadge status={request.status} size="sm" />
            </div>

            <div className="mt-4 border-t border-white/[0.07] pt-3.5">
              <p className="eyebrow !text-[9.5px]">Review note</p>
              {request.reviewNote ? (
                <p className="mt-2 text-[13.5px] leading-relaxed whitespace-pre-wrap text-ink-soft">
                  {request.reviewNote}
                </p>
              ) : (
                <p className="mt-2 text-[13px] text-faint italic">
                  No note was left with this decision.
                </p>
              )}
            </div>
          </section>
        ) : null}

        <section aria-labelledby="request-timeline-label" className="mt-8">
          <h3 id="request-timeline-label" className="eyebrow !text-[10px]">
            Timeline
          </h3>
          <ol className="mt-4">
            {timeline.map((event, index) => {
              const meta = TIMELINE_META[event.kind];
              const Icon = meta.icon;
              const isLast = index === timeline.length - 1;

              return (
                <li key={event.key} className="relative flex gap-3.5 pb-5 last:pb-0">
                  {!isLast ? (
                    <span
                      aria-hidden
                      className="absolute top-8 bottom-0 left-[13.5px] w-px bg-line"
                    />
                  ) : null}
                  <span
                    className={cn(
                      "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border",
                      meta.tone,
                    )}
                  >
                    <Icon aria-hidden className="size-3.5" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <p className="text-[13px] font-medium text-ink-soft">
                      {event.title}
                    </p>
                    <p className="mt-1 text-[11.5px] text-faint">
                      {event.actor}
                      <span aria-hidden className="mx-1.5">
                        ·
                      </span>
                      <span title={formatAbsoluteDate(event.at)}>
                        {formatRelativeTime(event.at)}
                      </span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <section aria-labelledby="request-details-label" className="mt-8">
          <h3 id="request-details-label" className="eyebrow !text-[10px]">
            Details
          </h3>
          <dl className="mt-3 divide-y divide-line rounded-[14px] border border-line bg-white/[0.018] px-4">
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-[12px] text-muted">Request ID</dt>
              <dd className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-mono text-[11px] text-ink-soft">
                  {request.id}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void handleCopyId();
                  }}
                  aria-label="Copy request ID"
                  title="Copy request ID"
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-white/[0.06] hover:text-ink"
                >
                  {copied ? (
                    <Check aria-hidden className="size-3.5 text-accent" />
                  ) : (
                    <Copy aria-hidden className="size-3.5" />
                  )}
                </button>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-[12px] text-muted">Created</dt>
              <dd className="text-right text-[12px] text-ink-soft">
                {formatAbsoluteDate(request.createdAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-[12px] text-muted">Last updated</dt>
              <dd className="text-right text-[12px] text-ink-soft">
                {formatAbsoluteDate(request.updatedAt)}
              </dd>
            </div>
            {request.submittedAt ? (
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-[12px] text-muted">Submitted</dt>
                <dd className="text-right text-[12px] text-ink-soft">
                  {formatAbsoluteDate(request.submittedAt)}
                </dd>
              </div>
            ) : null}
            {request.reviewedAt ? (
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-[12px] text-muted">Reviewed</dt>
                <dd className="text-right text-[12px] text-ink-soft">
                  {formatAbsoluteDate(request.reviewedAt)}
                </dd>
              </div>
            ) : null}
          </dl>
        </section>
      </div>

      {/* Footer */}
      <footer className="relative shrink-0 border-t border-line bg-[#0a0c0e]/95 px-6 py-4 backdrop-blur sm:px-8">
        {canApprove && canReject ? (
          <div>
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="danger"
                size="lg"
                onClick={() => openReview("Rejected")}
                disabled={transition.isPending}
                className="w-full"
              >
                <CircleX aria-hidden strokeWidth={2} />
                Reject
              </Button>
              <Button
                variant="primary"
                size="lg"
                onClick={() => openReview("Approved")}
                disabled={transition.isPending}
                className="w-full"
              >
                <CircleCheck aria-hidden strokeWidth={2} />
                Approve
              </Button>
            </div>
            <p className="mt-2.5 text-center text-[11px] text-faint">
              Your decision is final. A note is optional for either outcome.
            </p>
          </div>
        ) : hasFooterActions ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              {canCancel ? (
                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => setCancelOpen(true)}
                  disabled={transition.isPending}
                  className="px-3 text-[#f5a093] hover:bg-[#f08372]/10 hover:text-[#f5a093]"
                >
                  {pendingTarget === "Cancelled" ? (
                    <LoaderCircle aria-hidden className="animate-spin-slow" />
                  ) : (
                    <Ban aria-hidden strokeWidth={1.9} />
                  )}
                  Cancel request
                </Button>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              {request.status === "Submitted" ? (
                <span className="mr-1 hidden items-center gap-2 text-[11.5px] text-muted sm:inline-flex">
                  <span
                    aria-hidden
                    className="pulse-dot size-1.5 rounded-full bg-status-submitted"
                  />
                  Awaiting a decision
                </span>
              ) : null}
              {canEdit ? (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => openEditDialog(request)}
                  disabled={transition.isPending}
                >
                  <Pencil aria-hidden strokeWidth={1.9} />
                  Edit draft
                </Button>
              ) : null}
              {canSubmit ? (
                <Button
                  variant="primary"
                  size="md"
                  onClick={handleSubmitForReview}
                  disabled={transition.isPending}
                >
                  {pendingTarget === "Submitted" ? (
                    <LoaderCircle aria-hidden className="animate-spin-slow" />
                  ) : (
                    <Send aria-hidden strokeWidth={1.9} />
                  )}
                  Submit for review
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="flex items-start gap-2.5 text-[12px] leading-relaxed text-faint">
            <Lock
              aria-hidden
              className="mt-0.5 size-3.5 shrink-0"
              strokeWidth={1.8}
            />
            {closedCopy}
          </p>
        )}
      </footer>

      <ReviewDialog
        request={request}
        intent={reviewIntent}
        note={reviewNote}
        onNoteChange={setReviewNote}
        onClose={() => setReviewIntent(null)}
      />

      <CancelDialog
        request={request}
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
      />
    </Dialog.Content>
  );
}

function RequestSummary({ request }: { request: RequestDTO }) {
  return (
    <div className="flex items-center gap-3 rounded-[13px] border border-line bg-white/[0.025] px-3.5 py-3">
      <Avatar user={request.creator} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-ink">
          {request.title}
        </p>
        <p className="mt-0.5 truncate text-[11.5px] text-muted">
          {request.creator.name} · {request.creator.title}
        </p>
      </div>
      <StatusBadge status={request.status} size="sm" />
    </div>
  );
}

function ReviewDialog({
  request,
  intent,
  note,
  onNoteChange,
  onClose,
}: {
  request: RequestDTO;
  intent: "Approved" | "Rejected" | null;
  note: string;
  onNoteChange: (value: string) => void;
  onClose: () => void;
}) {
  const { transition } = useWorkspace();
  const descriptionId = useId();
  const noteId = useId();

  const isApprove = intent === "Approved";
  const open = intent !== null;
  const pending =
    transition.isPending &&
    transition.variables?.request.id === request.id &&
    transition.variables?.to === intent;

  const noteNearLimit = note.length > NOTE_MAX_LENGTH - 60;

  const handleConfirm = () => {
    if (!intent || pending) return;
    const trimmed = note.trim();
    transition.mutate(
      {
        request,
        to: intent,
        ...(trimmed ? { note: trimmed } : {}),
      },
      {
        onSuccess: () => {
          onClose();
        },
      },
    );
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !pending) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-motion fixed inset-0 z-[70] bg-black/70 backdrop-blur-[3px]" />
        <Dialog.Content
          aria-describedby={descriptionId}
          onEscapeKeyDown={(event) => {
            if (pending) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (pending) event.preventDefault();
          }}
          className="dialog-motion fixed top-1/2 left-1/2 z-[80] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[22px] border border-line-strong bg-[#101214] shadow-[0_40px_120px_-24px_rgba(0,0,0,0.9)] focus:outline-none"
        >
          <div className="px-6 pt-6 pb-2">
            <div className="flex items-start justify-between gap-4">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-[13px] border",
                  isApprove
                    ? "border-status-approved/25 bg-status-approved/[0.09] text-status-approved"
                    : "border-status-rejected/25 bg-status-rejected/[0.09] text-status-rejected",
                )}
              >
                {isApprove ? (
                  <CircleCheck aria-hidden className="size-[19px]" strokeWidth={1.8} />
                ) : (
                  <CircleX aria-hidden className="size-[19px]" strokeWidth={1.8} />
                )}
              </span>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close"
                  disabled={pending}
                  className="-mr-1.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/[0.06] hover:text-ink disabled:opacity-40"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </Dialog.Close>
            </div>

            <p className="eyebrow mt-4 !text-[10px]">
              {isApprove ? "Approve request" : "Reject request"}
            </p>
            <Dialog.Title className="mt-1.5 font-serif text-[29px] leading-[1.08] tracking-[-0.01em] text-ink">
              {isApprove
                ? "Approve this request?"
                : "Reject this request?"}
            </Dialog.Title>
            <Dialog.Description
              id={descriptionId}
              className="mt-2.5 text-[13px] leading-relaxed text-muted"
            >
              {isApprove
                ? "The creator will see that this request was approved. Approval is final and cannot be undone."
                : "The creator will see that this request was rejected. Rejection is final and cannot be undone."}
            </Dialog.Description>
          </div>

          <div className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-6 pt-3 pb-5">
            <RequestSummary request={request} />

            <div className="mt-5">
              <div className="flex items-baseline justify-between gap-3">
                <label
                  htmlFor={noteId}
                  className="text-[12.5px] font-medium text-ink-soft"
                >
                  Review note{" "}
                  <span className="font-normal text-faint">(optional)</span>
                </label>
                <span
                  className={cn(
                    "font-mono text-[10.5px] tabular-nums",
                    noteNearLimit ? "text-status-submitted" : "text-faint",
                  )}
                >
                  {note.length}/{NOTE_MAX_LENGTH}
                </span>
              </div>
              <textarea
                id={noteId}
                value={note}
                onChange={(event) => onNoteChange(event.target.value)}
                maxLength={NOTE_MAX_LENGTH}
                rows={3}
                disabled={pending}
                placeholder={
                  isApprove
                    ? "Add context for the creator, such as next steps or budget codes."
                    : "Explain what would need to change before this can be approved."
                }
                className="field-input scrollbar-subtle mt-2 min-h-[96px] resize-none px-3.5 py-3 text-[13.5px] leading-relaxed disabled:opacity-60"
              />
              <p className="mt-2 text-[11.5px] text-faint">
                Notes are stored with the request and visible to its creator.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-line bg-[#0d0f11] px-6 py-4">
            <Button
              variant="ghost"
              size="md"
              onClick={onClose}
              disabled={pending}
              className="px-3.5"
            >
              Go back
            </Button>
            <Button
              variant={isApprove ? "primary" : "dangerSolid"}
              size="md"
              onClick={handleConfirm}
              disabled={pending}
              className="px-4"
            >
              {pending ? (
                <LoaderCircle aria-hidden className="animate-spin-slow" />
              ) : isApprove ? (
                <CircleCheck aria-hidden strokeWidth={2} />
              ) : (
                <CircleX aria-hidden strokeWidth={2} />
              )}
              {isApprove ? "Approve request" : "Reject request"}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CancelDialog({
  request,
  open,
  onClose,
}: {
  request: RequestDTO;
  open: boolean;
  onClose: () => void;
}) {
  const { transition } = useWorkspace();
  const descriptionId = useId();

  const pending =
    transition.isPending &&
    transition.variables?.request.id === request.id &&
    transition.variables?.to === "Cancelled";

  const wasDraft = request.status === "Draft";

  const handleConfirm = () => {
    if (pending) return;
    transition.mutate(
      { request, to: "Cancelled" },
      {
        onSuccess: () => {
          onClose();
        },
      },
    );
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !pending) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-motion fixed inset-0 z-[70] bg-black/70 backdrop-blur-[3px]" />
        <Dialog.Content
          aria-describedby={descriptionId}
          onEscapeKeyDown={(event) => {
            if (pending) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (pending) event.preventDefault();
          }}
          className="dialog-motion fixed top-1/2 left-1/2 z-[80] flex w-[calc(100vw-1.5rem)] max-w-[460px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[22px] border border-line-strong bg-[#101214] shadow-[0_40px_120px_-24px_rgba(0,0,0,0.9)] focus:outline-none"
        >
          <div className="px-6 pt-6 pb-5">
            <div className="flex items-start justify-between gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] border border-[#f08372]/25 bg-[#f08372]/[0.08] text-[#f5a093]">
                <Ban aria-hidden className="size-[18px]" strokeWidth={1.8} />
              </span>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close"
                  disabled={pending}
                  className="-mr-1.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/[0.06] hover:text-ink disabled:opacity-40"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </Dialog.Close>
            </div>

            <p className="eyebrow mt-4 !text-[10px]">Cancel request</p>
            <Dialog.Title className="mt-1.5 font-serif text-[29px] leading-[1.08] tracking-[-0.01em] text-ink">
              Cancel this request?
            </Dialog.Title>
            <Dialog.Description
              id={descriptionId}
              className="mt-2.5 text-[13px] leading-relaxed text-muted"
            >
              {wasDraft
                ? "This draft will be closed and can no longer be edited or submitted. This cannot be undone."
                : "The request will be withdrawn from review and can no longer be approved or rejected. This cannot be undone."}
            </Dialog.Description>
          </div>

          <div className="px-6 pb-5">
            <RequestSummary request={request} />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-line bg-[#0d0f11] px-6 py-4">
            <Button
              variant="ghost"
              size="md"
              onClick={onClose}
              disabled={pending}
              className="px-3.5"
            >
              Keep request
            </Button>
            <Button
              variant="dangerSolid"
              size="md"
              onClick={handleConfirm}
              disabled={pending}
              className="px-4"
            >
              {pending ? (
                <LoaderCircle aria-hidden className="animate-spin-slow" />
              ) : (
                <Ban aria-hidden strokeWidth={2} />
              )}
              Cancel request
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SheetSkeleton() {
  return (
    <Dialog.Content
      aria-describedby={undefined}
      className="sheet-motion fixed inset-y-0 right-0 z-[60] flex w-full max-w-[560px] flex-col border-l border-line-strong bg-[#0c0e10] px-6 pt-6 sm:px-8 focus:outline-none"
    >
      <Dialog.Title className="sr-only">Loading request</Dialog.Title>
      <div className="flex items-center justify-between">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="size-8 rounded-full" />
      </div>
      <Skeleton className="mt-7 h-6 w-24 rounded-full" />
      <Skeleton className="mt-4 h-9 w-[85%]" />
      <Skeleton className="mt-3 h-9 w-[55%]" />
      <Skeleton className="mt-5 h-4 w-48" />
      <div className="mt-8 space-y-2.5">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
      <Skeleton className="mt-8 h-28 w-full rounded-[16px]" />
      <div className="mt-8 space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </Dialog.Content>
  );
}
