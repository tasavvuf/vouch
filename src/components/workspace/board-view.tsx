"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  Clock3,
  GripVertical,
  LoaderCircle,
  MessageSquare,
  Plus,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { STATUS_META } from "@/components/ui/status";
import { PageHeader, ErrorState } from "@/components/workspace/states";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { getErrorMessage } from "@/lib/api-client";
import {
  REQUEST_STATUSES,
  type RequestDTO,
  type RequestStatus,
  type TransitionTarget,
} from "@/lib/domain";
import {
  TRANSITION_LABELS,
  evaluateTransition,
  getAllowedTargets,
} from "@/lib/workflow";
import { cn, formatRelativeTime, formatWaitTime } from "@/lib/utils";

const LANES: readonly RequestStatus[] = REQUEST_STATUSES;

const EMPTY_COPY: Record<
  RequestStatus,
  { title: string; creator: string; reviewer: string }
> = {
  Draft: {
    title: "No drafts",
    creator: "Start a request and it will appear here.",
    reviewer: "Creators keep drafts private until submitted.",
  },
  Submitted: {
    title: "Nothing waiting",
    creator: "Submit a draft to send it for review.",
    reviewer: "New submissions will land here.",
  },
  Approved: {
    title: "No approvals yet",
    creator: "Approved requests will appear here.",
    reviewer: "Approved requests will appear here.",
  },
  Rejected: {
    title: "No rejections",
    creator: "Rejected requests will appear here.",
    reviewer: "Rejected requests will appear here.",
  },
  Cancelled: {
    title: "No cancellations",
    creator: "Cancelled requests will appear here.",
    reviewer: "Cancelled requests will appear here.",
  },
};

function isRequestStatus(value: UniqueIdentifier | undefined): value is RequestStatus {
  return typeof value === "string" && (LANES as readonly string[]).includes(value);
}

/** Prefer the lane under the pointer; fall back to nearest corners for keyboard drags. */
const collisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);
  if (pointerCollisions.length > 0) return pointerCollisions;
  const cornerCollisions = closestCorners(args);
  if (cornerCollisions.length > 0) return cornerCollisions;
  return [];
};

/** Arrow keys jump straight to the neighbouring lane instead of nudging pixels. */
const keyboardCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  const { active, collisionRect, droppableRects, over } = context;
  if (!active || !collisionRect) return undefined;

  const direction = event.code;
  if (
    direction !== "ArrowLeft" &&
    direction !== "ArrowRight" &&
    direction !== "ArrowUp" &&
    direction !== "ArrowDown"
  ) {
    return undefined;
  }

  const activeData = active.data.current as
    | { request?: RequestDTO }
    | undefined;
  const currentStatus = isRequestStatus(over?.id)
    ? over.id
    : activeData?.request?.status;
  if (!currentStatus) return undefined;

  const currentIndex = LANES.indexOf(currentStatus);
  const delta =
    direction === "ArrowRight" || direction === "ArrowDown" ? 1 : -1;
  const nextIndex = Math.min(
    LANES.length - 1,
    Math.max(0, currentIndex + delta),
  );
  if (nextIndex === currentIndex) return undefined;

  event.preventDefault();

  const targetStatus = LANES[nextIndex];
  const rect = droppableRects.get(targetStatus);
  if (!rect) return undefined;

  return {
    x: rect.left + Math.min(36, rect.width / 3),
    y: rect.top + 64,
  };
};

export function BoardView() {
  const {
    user,
    requests,
    requestsPending,
    requestsError,
    refetchRequests,
    openRequest,
    openCreateDialog,
    transition,
  } = useWorkspace();

  const isReviewer = user.role === "Reviewer";
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overLane, setOverLane] = useState<RequestStatus | null>(null);
  const [overlayWidth, setOverlayWidth] = useState(272);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }),
  );

  const activeRequest = useMemo(
    () => (activeId ? (requests.find((item) => item.id === activeId) ?? null) : null),
    [activeId, requests],
  );

  const allowedTargets = useMemo<TransitionTarget[]>(
    () => (activeRequest ? getAllowedTargets(activeRequest, user) : []),
    [activeRequest, user],
  );

  const grouped = useMemo(() => {
    const map = Object.fromEntries(
      LANES.map((status) => [status, [] as RequestDTO[]]),
    ) as Record<RequestStatus, RequestDTO[]>;
    for (const request of requests) {
      map[request.status].push(request);
    }
    // Most recently active first inside every lane.
    for (const status of LANES) {
      map[status].sort((a, b) => {
        if (status === "Submitted") {
          return (b.submittedAt ?? b.updatedAt).localeCompare(
            a.submittedAt ?? a.updatedAt,
          );
        }
        return b.updatedAt.localeCompare(a.updatedAt);
      });
    }
    return map;
  }, [requests]);

  const pendingRequestId =
    transition.isPending && transition.variables
      ? transition.variables.request.id
      : null;

  const handleDragStart = (event: DragStartEvent) => {
    const request = event.active.data.current?.request as RequestDTO | undefined;
    if (!request) return;
    setActiveId(request.id);
    setOverLane(request.status);
    const width = event.active.rect.current.initial?.width;
    if (width) setOverlayWidth(width);
  };

  const handleDragOver = (event: DragOverEvent) => {
    setOverLane(isRequestStatus(event.over?.id) ? event.over.id : null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const request = event.active.data.current?.request as RequestDTO | undefined;
    const target = isRequestStatus(event.over?.id) ? event.over.id : null;

    setActiveId(null);
    setOverLane(null);

    if (!request || !target) return;
    if (target === request.status) return;

    if (pendingRequestId === request.id) {
      toast.error("Still saving the previous move for this request.");
      return;
    }

    if (target === "Draft") {
      toast.error("Requests cannot be moved back to Draft.");
      return;
    }

    const evaluation = evaluateTransition(request, user, target);
    if (!evaluation.allowed) {
      toast.error(evaluation.message);
      return;
    }

    transition.mutate({ request, to: target });
  };

  const handleDragCancel = () => {
    setActiveId(null);
    setOverLane(null);
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      const request = active.data.current?.request as RequestDTO | undefined;
      if (!request) return undefined;
      const targets = getAllowedTargets(request, user);
      const allowedCopy =
        targets.length > 0
          ? `Allowed columns: ${targets.join(", ")}.`
          : "There are no valid moves for this request.";
      return `Picked up "${request.title}" from ${request.status}. ${allowedCopy} Use the arrow keys to choose a column, space to drop, or escape to cancel.`;
    },
    onDragOver: ({ over }) => {
      if (!isRequestStatus(over?.id)) return undefined;
      return `Over ${over.id} column.`;
    },
    onDragEnd: ({ active, over }) => {
      const request = active.data.current?.request as RequestDTO | undefined;
      if (!request) return undefined;
      if (!isRequestStatus(over?.id)) return `Dropped "${request.title}".`;
      if (over.id === request.status) {
        return `"${request.title}" stayed in ${request.status}.`;
      }
      return `Dropped "${request.title}" on ${over.id}.`;
    },
    onDragCancel: ({ active }) => {
      const request = active.data.current?.request as RequestDTO | undefined;
      return request
        ? `Cancelled moving "${request.title}".`
        : "Cancelled the move.";
    },
  };

  if (requestsPending) {
    return <BoardSkeleton />;
  }

  if (requestsError) {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 lg:px-10">
        <ErrorState
          title="The board could not be loaded."
          message={getErrorMessage(requestsError)}
          onRetry={refetchRequests}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col lg:h-[calc(100dvh-4rem)] lg:min-h-0">
      <div className="px-5 pt-7 pb-5 sm:px-8 lg:px-8">
        <PageHeader
          eyebrow="Board"
          title={isReviewer ? "Review board" : "My board"}
          description={
            isReviewer
              ? "Drag a submitted request into Approved or Rejected. Valid columns light up as you drag."
              : "Move your requests through the workflow. Drag a card to submit or cancel it."
          }
          actions={
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-2 rounded-full border border-line bg-white/[0.025] px-3 py-2 text-[11.5px] text-faint md:inline-flex">
                <GripVertical aria-hidden className="size-3.5" />
                Drag cards, or focus a handle and press Space
              </span>
              {user.role === "Creator" ? (
                <Button variant="primary" size="md" onClick={openCreateDialog}>
                  <Plus aria-hidden strokeWidth={2.2} />
                  New request
                </Button>
              ) : null}
            </div>
          }
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col px-5 pb-5 sm:px-8 lg:px-8">
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          accessibility={{
            announcements,
            screenReaderInstructions: {
              draggable:
                "To pick up a request, press space or enter on its drag handle. Use the arrow keys to choose a column, press space or enter again to drop it, or press escape to cancel.",
            },
          }}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="scrollbar-subtle flex min-h-0 flex-1 gap-3 overflow-x-auto pb-2">
            {LANES.map((status) => {
              const laneRequests = grouped[status];
              const isDragging = activeRequest !== null;
              const isValidTarget =
                isDragging && allowedTargets.includes(status as TransitionTarget);
              const isSource = isDragging && activeRequest.status === status;
              const isInvalid = isDragging && !isValidTarget && !isSource;
              const isOver = isDragging && overLane === status && isValidTarget;
              const dropLabel = isValidTarget
                ? TRANSITION_LABELS[status as TransitionTarget]
                : null;

              return (
                <BoardLane
                  key={status}
                  status={status}
                  requests={laneRequests}
                  isReviewer={isReviewer}
                  isDragging={isDragging}
                  isValidTarget={isValidTarget}
                  isInvalid={isInvalid}
                  isOver={isOver}
                  dropLabel={dropLabel}
                  activeId={activeId}
                  pendingRequestId={pendingRequestId}
                  onOpenRequest={openRequest}
                />
              );
            })}
          </div>

          <DragOverlay
            dropAnimation={{
              duration: 200,
              easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)",
            }}
            style={{ width: overlayWidth }}
          >
            {activeRequest ? (
              <div className="rotate-[1.5deg] scale-[1.02] cursor-grabbing">
                <BoardCardSurface
                  request={activeRequest}
                  isReviewer={isReviewer}
                  overlay
                />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  );
}

function BoardLane({
  status,
  requests,
  isReviewer,
  isDragging,
  isValidTarget,
  isInvalid,
  isOver,
  dropLabel,
  activeId,
  pendingRequestId,
  onOpenRequest,
}: {
  status: RequestStatus;
  requests: RequestDTO[];
  isReviewer: boolean;
  isDragging: boolean;
  isValidTarget: boolean;
  isInvalid: boolean;
  isOver: boolean;
  dropLabel: string | null;
  activeId: string | null;
  pendingRequestId: string | null;
  onOpenRequest: (id: string) => void;
}) {
  const { setNodeRef } = useDroppable({
    id: status,
    data: { status },
  });

  const meta = STATUS_META[status];
  const Icon = meta.icon;
  const emptyCopy = EMPTY_COPY[status];

  return (
    <section
      ref={setNodeRef}
      aria-label={`${status} column`}
      data-lane={status}
      className={cn(
        "relative flex min-h-[440px] min-w-[248px] flex-1 basis-0 flex-col overflow-hidden rounded-[18px] border bg-[#0c0e10]/80 transition-[border-color,background-color,opacity,box-shadow] duration-200 lg:min-h-0",
        !isDragging && "border-line",
        isDragging && !isValidTarget && !isInvalid && "border-line-strong",
        isValidTarget &&
          !isOver &&
          "border-accent/35 bg-accent/[0.025] shadow-[0_0_0_1px_rgba(214,242,107,0.08),0_0_48px_-24px_rgba(214,242,107,0.3)]",
        isOver &&
          "border-accent/70 bg-accent/[0.06] shadow-[0_0_0_1px_rgba(214,242,107,0.22),0_0_60px_-20px_rgba(214,242,107,0.45)]",
        isInvalid && "border-line opacity-40",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-x-0 top-0 h-[2px] transition-opacity duration-200",
          meta.columnClass,
          isDragging && !isValidTarget ? "opacity-0" : "opacity-70",
        )}
      />

      <header className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-4 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <Icon
            aria-hidden
            className={cn("size-4 shrink-0", meta.textClass)}
            strokeWidth={1.9}
          />
          <h2 className="truncate text-[13px] font-medium tracking-[-0.005em] text-ink">
            {status}
          </h2>
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/[0.055] px-1.5 font-mono text-[10px] tabular-nums text-muted">
            {requests.length}
          </span>
        </div>
        {isValidTarget && dropLabel ? (
          <span
            className={cn(
              "shrink-0 font-mono text-[9px] font-medium tracking-[0.1em] uppercase transition-colors",
              isOver ? "text-accent" : "text-accent/65",
            )}
          >
            {isOver ? "Release" : dropLabel.replace(" request", "")}
          </span>
        ) : null}
      </header>

      <div className="scrollbar-subtle flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 pb-2.5">
        {requests.length === 0 ? (
          <div
            className={cn(
              "flex flex-1 flex-col items-center justify-center rounded-[13px] border border-dashed px-4 py-8 text-center transition-colors duration-200",
              isValidTarget
                ? "border-accent/35 bg-accent/[0.035]"
                : "border-line-strong/70 bg-white/[0.012]",
            )}
          >
            {isValidTarget ? (
              <>
                <span className="flex size-9 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-accent">
                  <Icon aria-hidden className="size-4" strokeWidth={1.8} />
                </span>
                <p className="mt-3 text-[12px] font-medium text-accent">
                  {isOver ? `Release to ${dropLabel?.toLowerCase()}` : dropLabel}
                </p>
                <p className="mt-1 text-[11px] text-faint">
                  Drop the card in this column
                </p>
              </>
            ) : (
              <>
                <Icon
                  aria-hidden
                  className="size-5 text-faint/70"
                  strokeWidth={1.5}
                />
                <p className="mt-2.5 text-[12px] font-medium text-muted">
                  {emptyCopy.title}
                </p>
                <p className="mt-1 max-w-[190px] text-[11px] leading-relaxed text-faint">
                  {isReviewer ? emptyCopy.reviewer : emptyCopy.creator}
                </p>
              </>
            )}
          </div>
        ) : (
          requests.map((request) => (
            <BoardCard
              key={request.id}
              request={request}
              isReviewer={isReviewer}
              isActive={activeId === request.id}
              isPending={pendingRequestId === request.id}
              isDimmed={activeId !== null && activeId !== request.id}
              onOpen={() => onOpenRequest(request.id)}
            />
          ))
        )}
      </div>
    </section>
  );
}

function BoardCard({
  request,
  isReviewer,
  isActive,
  isPending,
  isDimmed,
  onOpen,
}: {
  request: RequestDTO;
  isReviewer: boolean;
  isActive: boolean;
  isPending: boolean;
  isDimmed: boolean;
  onOpen: () => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: request.id,
    data: { request },
    disabled: isPending,
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className={cn(
        "group relative transition-[opacity,transform] duration-200",
        (isActive || isDragging) && "opacity-25",
        isDimmed && "opacity-60",
      )}
    >
      <BoardCardSurface
        request={request}
        isReviewer={isReviewer}
        onOpen={onOpen}
        pending={isPending}
        handle={
          <button
            type="button"
            {...attributes}
            disabled={isPending}
            aria-label={`Move "${request.title}" to another column`}
            title="Drag to move. Or press Space and use the arrow keys."
            className="absolute top-2 right-2 inline-flex size-7 touch-none cursor-grab items-center justify-center rounded-lg text-faint/70 opacity-60 transition-[opacity,background-color,color] duration-150 hover:bg-white/[0.07] hover:text-ink-soft focus-visible:opacity-100 active:cursor-grabbing group-hover:opacity-100 disabled:cursor-wait disabled:opacity-30 sm:opacity-0"
          >
            {isPending ? (
              <LoaderCircle
                aria-hidden
                className="size-3.5 animate-spin-slow"
              />
            ) : (
              <GripVertical aria-hidden className="size-3.5" />
            )}
          </button>
        }
      />
    </div>
  );
}

function BoardCardSurface({
  request,
  isReviewer,
  onOpen,
  pending = false,
  overlay = false,
  handle,
}: {
  request: RequestDTO;
  isReviewer: boolean;
  onOpen?: () => void;
  pending?: boolean;
  overlay?: boolean;
  handle?: React.ReactNode;
}) {
  const isSubmitted = request.status === "Submitted";
  const hasReviewNote =
    (request.status === "Approved" || request.status === "Rejected") &&
    Boolean(request.reviewNote);

  const body = (
    <>
      <span className="block pr-5 text-[13.5px] leading-[1.35] font-medium tracking-[-0.006em] text-ink">
        <span className="line-clamp-2">{request.title}</span>
      </span>
      <span className="mt-1.5 line-clamp-2 block text-[12px] leading-[1.55] text-muted">
        {request.description}
      </span>

      <span className="mt-3.5 flex items-center justify-between gap-2">
        {isReviewer ? (
          <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] text-muted">
            <Avatar user={request.creator} size="xs" />
            <span className="truncate">{request.creator.name}</span>
          </span>
        ) : (
          <span className="truncate text-[11px] text-faint">
            Updated {formatRelativeTime(request.updatedAt)}
          </span>
        )}

        <span className="flex shrink-0 items-center gap-2">
          {hasReviewNote ? (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-line bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-muted"
              title={request.reviewNote ?? undefined}
            >
              <MessageSquare aria-hidden className="size-2.5" />
              Note
            </span>
          ) : null}
          {isSubmitted ? (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-status-submitted">
              <Clock3 aria-hidden className="size-3" strokeWidth={2} />
              {formatWaitTime(request.submittedAt ?? request.updatedAt)}
            </span>
          ) : isReviewer ? (
            <span className="text-[10.5px] text-faint">
              {formatRelativeTime(request.updatedAt)}
            </span>
          ) : null}
        </span>
      </span>
    </>
  );

  const className = cn(
    "relative block w-full rounded-[14px] border bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0)_42%),#121518] px-3.5 pt-3.5 pb-3 text-left transition-[border-color,background-color,box-shadow,transform] duration-200",
    overlay
      ? "border-accent/45 shadow-[0_28px_60px_-16px_rgba(0,0,0,0.85),0_0_0_1px_rgba(214,242,107,0.18)]"
      : "border-line hover:border-line-strong hover:bg-[#15181c] hover:shadow-[0_14px_34px_-20px_rgba(0,0,0,0.8)]",
    pending && !overlay && "opacity-80",
  );

  if (overlay || !onOpen) {
    return (
      <div className={className}>
        {body}
        {handle}
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={onOpen}
        className="block w-full cursor-pointer rounded-[10px] text-left focus-visible:outline-offset-4"
        aria-label={`Open request: ${request.title}`}
      >
        {body}
      </button>
      {handle}
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
      <div className="px-5 pt-7 pb-5 sm:px-8 lg:px-10">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="mt-4 h-10 w-64" />
        <Skeleton className="mt-3 h-4 w-full max-w-lg" />
      </div>
      <div className="flex gap-3 px-5 pb-6 sm:px-8 lg:px-10">
        {LANES.map((status) => (
          <div
            key={status}
            className="min-w-[248px] flex-1 basis-0 rounded-[18px] border border-line bg-[#0c0e10]/80 p-3"
          >
            <div className="flex items-center gap-2 pb-3">
              <Skeleton className="size-4 rounded-full" />
              <Skeleton className="h-3.5 w-20" />
            </div>
            <div className="space-y-2.5">
              <Skeleton className="h-[118px] rounded-[14px]" />
              {status === "Draft" || status === "Submitted" ? (
                <Skeleton className="h-[118px] rounded-[14px]" />
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
