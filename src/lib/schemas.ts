import { z } from "zod";

import { REQUEST_STATUSES, TRANSITION_TARGETS } from "@/lib/domain";

export const TITLE_MAX_LENGTH = 120;
export const DESCRIPTION_MAX_LENGTH = 2000;
export const NOTE_MAX_LENGTH = 500;

const titleField = z
  .string({ error: "Title is required." })
  .trim()
  .min(1, "Title is required.")
  .max(
    TITLE_MAX_LENGTH,
    `Title must be ${TITLE_MAX_LENGTH} characters or fewer.`,
  );

const descriptionField = z
  .string({ error: "Description is required." })
  .trim()
  .min(1, "Description is required.")
  .max(
    DESCRIPTION_MAX_LENGTH,
    `Description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`,
  );

const noteField = z
  .string({ error: "Note must be text." })
  .trim()
  .max(NOTE_MAX_LENGTH, `Note must be ${NOTE_MAX_LENGTH} characters or fewer.`)
  .optional();

/**
 * `.strict()` is deliberate: clients cannot smuggle `status`, `createdBy`,
 * `reviewedBy`, or timestamps into create or update payloads.
 */
export const createRequestSchema = z
  .object({
    title: titleField,
    description: descriptionField,
  })
  .strict();

export const updateDraftSchema = z
  .object({
    title: titleField.optional(),
    description: descriptionField.optional(),
  })
  .strict()
  .refine((value) => value.title !== undefined || value.description !== undefined, {
    message: "Provide a title or description to update.",
  });

export const transitionRequestSchema = z
  .object({
    to: z.enum(TRANSITION_TARGETS, {
      error: `Target status must be one of: ${TRANSITION_TARGETS.join(", ")}.`,
    }),
    note: noteField,
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.note !== undefined &&
      value.to !== "Approved" &&
      value.to !== "Rejected"
    ) {
      context.addIssue({
        code: "custom",
        path: ["note"],
        message: "A note is only accepted when approving or rejecting a request.",
      });
    }
  });

export const listRequestsQuerySchema = z
  .object({
    status: z.enum(REQUEST_STATUSES).optional(),
    q: z
      .string()
      .trim()
      .max(120, "Search query must be 120 characters or fewer.")
      .optional(),
  })
  .strict();

export const switchSessionSchema = z
  .object({
    userId: z
      .string({ error: "A user id is required." })
      .trim()
      .min(1, "A user id is required.")
      .max(64, "User id is too long."),
  })
  .strict();

export const requestIdSchema = z
  .string()
  .trim()
  .min(1, "Request id is required.")
  .max(80, "Request id is too long.")
  .regex(/^[A-Za-z0-9_-]+$/, "Request id contains invalid characters.");

export type CreateRequestPayload = z.infer<typeof createRequestSchema>;
export type UpdateDraftPayload = z.infer<typeof updateDraftSchema>;
export type TransitionRequestPayload = z.infer<typeof transitionRequestSchema>;
export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;
