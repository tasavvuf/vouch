"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { api, getErrorMessage, type SessionInfo } from "@/lib/api-client";
import type {
  RequestDTO,
  TransitionInput,
  TransitionTarget,
  User,
} from "@/lib/domain";
import { DEFAULT_USER_ID } from "@/lib/seed";
import { clampText } from "@/lib/utils";

export const queryKeys = {
  session: ["session"] as const,
  users: ["users"] as const,
  requests: (userId: string) => ["requests", userId] as const,
  allRequests: ["requests"] as const,
};

export interface TransitionVariables extends TransitionInput {
  request: RequestDTO;
}

type RequestDialogState =
  | { mode: "create" }
  | { mode: "edit"; request: RequestDTO }
  | null;

interface WorkspaceContextValue {
  session: SessionInfo;
  user: User;
  users: User[];
  usersPending: boolean;

  requests: RequestDTO[];
  requestsPending: boolean;
  requestsError: unknown;
  requestsFetching: boolean;
  refetchRequests: () => void;

  selectedRequestId: string | null;
  selectedRequest: RequestDTO | null;
  openRequest: (id: string) => void;
  closeRequest: () => void;

  requestDialog: RequestDialogState;
  openCreateDialog: () => void;
  openEditDialog: (request: RequestDTO) => void;
  closeRequestDialog: () => void;

  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;

  transition: UseMutationResult<
    RequestDTO,
    Error,
    TransitionVariables,
    { previous: RequestDTO[] | undefined; userId: string }
  >;
  switchIdentity: UseMutationResult<SessionInfo, Error, string, unknown>;
  switchingUserId: string | null;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider.");
  }
  return context;
}

function buildOptimisticRequest(
  request: RequestDTO,
  to: TransitionTarget,
  note: string | undefined,
  user: User,
  now: string,
): RequestDTO {
  return {
    ...request,
    status: to,
    updatedAt: now,
    ...(to === "Submitted" ? { submittedAt: now } : {}),
    ...(to === "Approved" || to === "Rejected"
      ? {
          reviewedAt: now,
          reviewedBy: user.id,
          reviewer: user,
          reviewNote: note?.trim() || null,
        }
      : {}),
  };
}

function transitionSuccessMessage(
  title: string,
  to: TransitionTarget,
): string {
  const shortTitle = clampText(title, 44);
  switch (to) {
    case "Submitted":
      return `"${shortTitle}" is now with a reviewer.`;
    case "Approved":
      return `Approved "${shortTitle}".`;
    case "Rejected":
      return `Rejected "${shortTitle}".`;
    case "Cancelled":
      return `Cancelled "${shortTitle}".`;
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [requestDialog, setRequestDialog] = useState<RequestDialogState>(null);
  const [commandOpen, setCommandOpen] = useState(false);

  const sessionQuery = useQuery({
    queryKey: queryKeys.session,
    queryFn: async (): Promise<SessionInfo> => {
      const current = await api.getSession();
      if (current.user) {
        return { user: current.user, storage: current.storage };
      }
      // First visit: no cookie yet. Start a demo session as the default creator.
      return api.switchSession(DEFAULT_USER_ID);
    },
    retry: false,
    staleTime: Infinity,
  });

  const session = sessionQuery.data;

  const usersQuery = useQuery({
    queryKey: queryKeys.users,
    queryFn: api.getUsers,
    enabled: Boolean(session),
    staleTime: Infinity,
  });

  const requestsQuery = useQuery({
    queryKey: queryKeys.requests(session?.user.id ?? "anonymous"),
    queryFn: () => api.getRequests(),
    enabled: Boolean(session),
  });

  const selectedRequestId = searchParams.get("request");
  const setSelectedRequestId = useCallback(
    (id: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (id) {
        params.set("request", id);
      } else {
        params.delete("request");
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router, searchParams],
  );

  const requests = useMemo(
    () => requestsQuery.data ?? [],
    [requestsQuery.data],
  );
  const selectedRequest = useMemo(
    () =>
      selectedRequestId
        ? (requests.find((request) => request.id === selectedRequestId) ?? null)
        : null,
    [requests, selectedRequestId],
  );

  // If a deep link points to a request this identity cannot see, clear it.
  useEffect(() => {
    if (!selectedRequestId || !requestsQuery.isSuccess) return;
    if (!requests.some((request) => request.id === selectedRequestId)) {
      toast.error("That request is not available for this identity.");
      setSelectedRequestId(null);
    }
  }, [
    requests,
    requestsQuery.isSuccess,
    selectedRequestId,
    setSelectedRequestId,
  ]);

  const switchIdentity = useMutation({
    mutationFn: (userId: string) => api.switchSession(userId),
    onSuccess: (data) => {
      const previousUserId = session?.user.id;
      queryClient.setQueryData(queryKeys.session, data);
      // Never let another identity's requests linger in the cache.
      queryClient.removeQueries({ queryKey: queryKeys.allRequests });
      setRequestDialog(null);
      setCommandOpen(false);
      if (previousUserId !== data.user.id) {
        setSelectedRequestId(null);
        toast.success(
          `Now viewing as ${data.user.name} · ${data.user.role}`,
        );
      }
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const transition = useMutation<
    RequestDTO,
    Error,
    TransitionVariables,
    { previous: RequestDTO[] | undefined; userId: string }
  >({
    mutationFn: ({ request, to, note }) =>
      api.transitionRequest(request.id, {
        to,
        ...(note !== undefined ? { note } : {}),
      }),
    onMutate: async ({ request, to, note }) => {
      const userId = session?.user.id ?? "anonymous";
      const key = queryKeys.requests(userId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<RequestDTO[]>(key);

      if (session) {
        const now = new Date().toISOString();
        queryClient.setQueryData<RequestDTO[]>(key, (old) =>
          old?.map((item) =>
            item.id === request.id
              ? buildOptimisticRequest(item, to, note, session.user, now)
              : item,
          ),
        );
      }

      return { previous, userId };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          queryKeys.requests(context.userId),
          context.previous,
        );
      }
      toast.error(getErrorMessage(error));
    },
    onSuccess: (updated, variables, context) => {
      const key = queryKeys.requests(context.userId);
      queryClient.setQueryData<RequestDTO[]>(key, (old) =>
        old?.map((item) => (item.id === updated.id ? updated : item)),
      );
      toast.success(
        transitionSuccessMessage(updated.title, variables.to),
      );
    },
    onSettled: (_data, _error, _variables, context) => {
      if (!context) return;
      const currentUserId = queryClient.getQueryData<SessionInfo>(
        queryKeys.session,
      )?.user.id;
      if (currentUserId === context.userId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.requests(context.userId),
        });
      }
    },
  });

  const openRequest = useCallback(
    (id: string) => setSelectedRequestId(id),
    [setSelectedRequestId],
  );
  const closeRequest = useCallback(
    () => setSelectedRequestId(null),
    [setSelectedRequestId],
  );

  const openCreateDialog = useCallback(() => {
    if (!session) return;
    if (session.user.role !== "Creator") {
      toast.error("Only a Creator can create requests.");
      return;
    }
    setRequestDialog({ mode: "create" });
  }, [session]);

  const openEditDialog = useCallback(
    (request: RequestDTO) => {
      if (!session) return;
      if (
        session.user.role !== "Creator" ||
        request.createdBy !== session.user.id ||
        request.status !== "Draft"
      ) {
        toast.error("Only your own drafts can be edited.");
        return;
      }
      setSelectedRequestId(null);
      setRequestDialog({ mode: "edit", request });
    },
    [session, setSelectedRequestId],
  );

  const closeRequestDialog = useCallback(() => setRequestDialog(null), []);

  if (sessionQuery.isPending) {
    return <WorkspaceSplash />;
  }

  if (sessionQuery.isError || !session) {
    return (
      <WorkspaceError
        message={getErrorMessage(sessionQuery.error)}
        onRetry={() => {
          void sessionQuery.refetch();
        }}
      />
    );
  }

  const value: WorkspaceContextValue = {
    session,
    user: session.user,
    users: usersQuery.data ?? [session.user],
    usersPending: usersQuery.isPending,
    requests,
    requestsPending: requestsQuery.isPending,
    requestsError: requestsQuery.error,
    requestsFetching: requestsQuery.isFetching,
    refetchRequests: () => {
      void requestsQuery.refetch();
    },
    selectedRequestId,
    selectedRequest,
    openRequest,
    closeRequest,
    requestDialog,
    openCreateDialog,
    openEditDialog,
    closeRequestDialog,
    commandOpen,
    setCommandOpen,
    transition,
    switchIdentity,
    switchingUserId: switchIdentity.isPending
      ? (switchIdentity.variables ?? null)
      : null,
  };

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function WorkspaceSplash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex size-8 items-center justify-center rounded-[10px] bg-accent text-accent-ink">
          <svg viewBox="0 0 24 24" fill="none" className="size-[19px]">
            <path
              d="M5.5 6.5 12 17l6.5-10.5"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="font-serif text-[30px] leading-none text-ink">
          Vouch
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span className="size-1.5 rounded-full bg-accent pulse-dot" />
        <span className="eyebrow !text-faint">Opening workspace</span>
      </div>
    </div>
  );
}

function WorkspaceError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="surface-card w-full max-w-md p-8 text-center">
        <p className="eyebrow">Connection issue</p>
        <h1 className="mt-3 font-serif text-3xl text-ink">
          Vouch could not open the workspace.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex h-10 items-center justify-center rounded-full bg-accent px-5 text-[13.5px] font-medium text-accent-ink transition-colors hover:bg-[#e2fa80]"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
