"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  FilePenLine,
  LoaderCircle,
  Lock,
  Send,
  X,
} from "lucide-react";
import { Dialog } from "radix-ui";
import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  queryKeys,
  useWorkspace,
} from "@/components/workspace/workspace-provider";
import { ApiClientError, api, getErrorMessage } from "@/lib/api-client";
import type { RequestDTO } from "@/lib/domain";
import {
  DESCRIPTION_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  createRequestSchema,
  updateDraftSchema,
} from "@/lib/schemas";
import { clampText, cn } from "@/lib/utils";

interface FormState {
  title: string;
  description: string;
}

interface SaveVariables {
  submit: boolean;
}

interface SaveResult {
  request: RequestDTO;
  submitFailed: boolean;
}

export function RequestDialog() {
  const { requestDialog, closeRequestDialog } = useWorkspace();
  const editing = requestDialog?.mode === "edit" ? requestDialog.request : null;

  return (
    <Dialog.Root
      open={requestDialog !== null}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) closeRequestDialog();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-motion fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px]" />
        {requestDialog !== null ? (
          <RequestDialogContent
            key={editing ? `edit-${editing.id}` : "create"}
            editing={editing}
          />
        ) : null}
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function RequestDialogContent({ editing }: { editing: RequestDTO | null }) {
  const { closeRequestDialog, user, openRequest } = useWorkspace();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<FormState>(() => ({
    title: editing?.title ?? "",
    description: editing?.description ?? "",
  }));
  const [errors, setErrors] = useState<
    Partial<Record<keyof FormState, string>>
  >({});
  const [touched, setTouched] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  const titleId = useId();
  const descriptionId = useId();
  const titleErrorId = useId();
  const descriptionErrorId = useId();

  const save = useMutation<SaveResult, Error, SaveVariables>({
    mutationFn: async ({ submit }) => {
      const cacheKey = queryKeys.requests(user.id);
      let saved: RequestDTO;

      if (editing) {
        saved = await api.updateDraft(editing.id, {
          title: form.title.trim(),
          description: form.description.trim(),
        });
        queryClient.setQueryData<RequestDTO[]>(cacheKey, (old) =>
          old?.map((item) => (item.id === saved.id ? saved : item)),
        );
      } else {
        saved = await api.createRequest({
          title: form.title.trim(),
          description: form.description.trim(),
        });
        queryClient.setQueryData<RequestDTO[]>(cacheKey, (old) => [
          saved,
          ...(old ?? []),
        ]);
      }

      if (!submit) {
        return { request: saved, submitFailed: false };
      }

      try {
        const submitted = await api.transitionRequest(saved.id, {
          to: "Submitted",
        });
        queryClient.setQueryData<RequestDTO[]>(cacheKey, (old) =>
          old?.map((item) => (item.id === submitted.id ? submitted : item)),
        );
        return { request: submitted, submitFailed: false };
      } catch {
        return { request: saved, submitFailed: true };
      }
    },
    onSuccess: ({ request, submitFailed }, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.requests(user.id),
      });

      if (submitFailed) {
        toast.error(
          "Saved as a draft, but it could not be submitted. Open it to try again.",
          {
            action: { label: "Open", onClick: () => openRequest(request.id) },
          },
        );
      } else if (variables.submit) {
        toast.success(
          `"${clampText(request.title, 44)}" was submitted for review.`,
          {
            action: { label: "Open", onClick: () => openRequest(request.id) },
          },
        );
      } else if (editing) {
        toast.success("Draft updated.");
      } else {
        toast.success("Draft saved.", {
          action: { label: "Open", onClick: () => openRequest(request.id) },
        });
      }

      closeRequestDialog();
    },
    onError: (error) => {
      if (error instanceof ApiClientError) {
        const fieldErrors = error.fieldErrors();
        if (Object.keys(fieldErrors).length > 0) {
          setErrors({
            title: fieldErrors.title,
            description: fieldErrors.description,
          });
          setTouched(true);
        }
      }
      toast.error(getErrorMessage(error));
    },
  });

  const validate = (): boolean => {
    const schema = editing ? updateDraftSchema : createRequestSchema;
    const result = schema.safeParse({
      title: form.title,
      description: form.description,
    });

    if (result.success) {
      setErrors({});
      return true;
    }

    const next: Partial<Record<keyof FormState, string>> = {};
    for (const issue of result.error.issues) {
      const field = issue.path[0];
      if ((field === "title" || field === "description") && !next[field]) {
        next[field] = issue.message;
      }
    }
    setErrors(next);
    setTouched(true);
    return false;
  };

  const submit = (withSubmit: boolean) => {
    if (save.isPending) return;
    if (!validate()) return;
    save.mutate({ submit: withSubmit });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as
      | HTMLButtonElement
      | null;
    submit(submitter?.value === "submit");
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      submit(false);
    }
  };

  const titleLength = form.title.length;
  const descriptionLength = form.description.length;
  const titleNearLimit = titleLength > TITLE_MAX_LENGTH - 15;
  const descriptionNearLimit = descriptionLength > DESCRIPTION_MAX_LENGTH - 120;

  return (
    <Dialog.Content
      aria-describedby={descriptionId}
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        titleRef.current?.focus();
      }}
      onEscapeKeyDown={(event) => {
        if (save.isPending) event.preventDefault();
      }}
      onPointerDownOutside={(event) => {
        if (save.isPending) event.preventDefault();
      }}
      className="dialog-motion fixed top-1/2 left-1/2 z-[60] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] max-w-[580px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[24px] border border-line-strong bg-[#101214] shadow-[0_40px_120px_-24px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.03)_inset] focus:outline-none"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 right-0 size-64 rounded-full bg-accent/[0.07] blur-3xl"
      />

      <div className="relative flex items-start justify-between gap-4 px-6 pt-6 pb-5 sm:px-7 sm:pt-7">
        <div className="flex items-start gap-3.5">
          <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-[13px] border border-accent/25 bg-accent/10 text-accent">
            {editing ? (
              <FilePenLine
                aria-hidden
                className="size-[18px]"
                strokeWidth={1.8}
              />
            ) : (
              <Send aria-hidden className="size-[18px]" strokeWidth={1.8} />
            )}
          </span>
          <div>
            <p className="eyebrow !text-[10px]">
              {editing ? "Draft" : "New request"}
            </p>
            <Dialog.Title className="mt-1 font-serif text-[29px] leading-[1.08] tracking-[-0.01em] text-ink">
              {editing ? "Edit draft" : "Start a request"}
            </Dialog.Title>
          </div>
        </div>
        <Dialog.Close asChild>
          <button
            type="button"
            aria-label="Close dialog"
            disabled={save.isPending}
            className="-mr-1.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/[0.06] hover:text-ink disabled:opacity-40"
          >
            <X aria-hidden className="size-4" />
          </button>
        </Dialog.Close>
      </div>

      <Dialog.Description
        id={descriptionId}
        className="relative -mt-1 px-6 text-[13px] leading-relaxed text-muted sm:px-7"
      >
        {editing
          ? "Refine the details before this draft is submitted for review."
          : "Give the reviewer enough context to make a confident decision. You can save it as a draft and finish it later."}
      </Dialog.Description>

      <form
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
        noValidate
        className="relative mt-5 flex min-h-0 flex-1 flex-col"
      >
        <div className="scrollbar-subtle min-h-0 flex-1 space-y-5 overflow-y-auto px-6 pb-5 sm:px-7">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label
                htmlFor={titleId}
                className="text-[12.5px] font-medium text-ink-soft"
              >
                Title
              </label>
              <span
                className={cn(
                  "font-mono text-[10.5px] tabular-nums",
                  titleNearLimit ? "text-status-submitted" : "text-faint",
                )}
              >
                {titleLength}/{TITLE_MAX_LENGTH}
              </span>
            </div>
            <input
              ref={titleRef}
              id={titleId}
              name="title"
              type="text"
              value={form.title}
              onChange={(event) => {
                const value = event.target.value;
                setForm((current) => ({ ...current, title: value }));
                if (touched && errors.title) {
                  setErrors((current) => ({ ...current, title: undefined }));
                }
              }}
              maxLength={TITLE_MAX_LENGTH + 20}
              placeholder="What are you asking for?"
              autoComplete="off"
              aria-invalid={errors.title ? "true" : undefined}
              aria-describedby={errors.title ? titleErrorId : undefined}
              className="field-input mt-2 h-12 px-3.5 text-[15.5px] font-medium tracking-[-0.005em]"
            />
            {errors.title ? (
              <p
                id={titleErrorId}
                role="alert"
                className="mt-2 text-[12px] text-[#f5a093]"
              >
                {errors.title}
              </p>
            ) : null}
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label
                htmlFor={descriptionId}
                className="text-[12.5px] font-medium text-ink-soft"
              >
                Description
              </label>
              <span
                className={cn(
                  "font-mono text-[10.5px] tabular-nums",
                  descriptionNearLimit ? "text-status-submitted" : "text-faint",
                )}
              >
                {descriptionLength}/{DESCRIPTION_MAX_LENGTH}
              </span>
            </div>
            <textarea
              id={descriptionId}
              name="description"
              value={form.description}
              onChange={(event) => {
                const value = event.target.value;
                setForm((current) => ({ ...current, description: value }));
                if (touched && errors.description) {
                  setErrors((current) => ({
                    ...current,
                    description: undefined,
                  }));
                }
              }}
              rows={7}
              placeholder="Explain the request, the outcome you need, and any constraints or deadlines."
              aria-invalid={errors.description ? "true" : undefined}
              aria-describedby={
                errors.description ? descriptionErrorId : undefined
              }
              className="field-input scrollbar-subtle mt-2 min-h-[168px] resize-y px-3.5 py-3 text-[14px] leading-relaxed"
            />
            {errors.description ? (
              <p
                id={descriptionErrorId}
                role="alert"
                className="mt-2 text-[12px] text-[#f5a093]"
              >
                {errors.description}
              </p>
            ) : (
              <p className="mt-2 text-[11.5px] text-faint">
                Clear titles and specific descriptions are reviewed faster.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-line bg-[#0d0f11] px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-faint">
            <Lock aria-hidden className="size-3 shrink-0" strokeWidth={1.8} />
            {editing
              ? "Only you can edit this draft."
              : "Private to you until submitted."}
          </span>
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="md"
              onClick={closeRequestDialog}
              disabled={save.isPending}
              className="px-3.5"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              name="intent"
              value="draft"
              variant="secondary"
              size="md"
              disabled={save.isPending}
              className="px-3.5"
            >
              {save.isPending && save.variables?.submit === false ? (
                <LoaderCircle aria-hidden className="animate-spin-slow" />
              ) : null}
              {editing ? "Save changes" : "Save draft"}
            </Button>
            <Button
              type="submit"
              name="intent"
              value="submit"
              variant="primary"
              size="md"
              disabled={save.isPending}
              className="px-4"
            >
              {save.isPending && save.variables?.submit ? (
                <LoaderCircle aria-hidden className="animate-spin-slow" />
              ) : (
                <ArrowRight aria-hidden />
              )}
              Save and submit
            </Button>
          </div>
        </div>
      </form>
    </Dialog.Content>
  );
}
